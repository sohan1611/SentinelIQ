"""Round-trip savings, the recent list, and company metadata repair (audit #28, #33)."""
import uuid
from datetime import datetime
from unittest.mock import AsyncMock, MagicMock

from sqlalchemy.dialects import postgresql

from app import database
from app.api.queries import latest_with_flags, latest_with_flags_query
from app.api.v1.routes import company as company_routes
from app.api.v1.routes.analysis import get_recent_analyses
from app.api.v1.routes.watchlist import get_watchlist
from app.models.analysis_result import AnalysisResult
from app.models.company import Company
from app.models.watchlist import WatchlistItem
from app.services import cache


def _database(rows):
    result = MagicMock()
    result.all.return_value = rows
    result.first.return_value = rows[0] if rows else None
    result.scalars.return_value.first.return_value = rows[0] if rows else None
    return MagicMock(execute=AsyncMock(return_value=result), commit=AsyncMock())


def _sql(db):
    return str(db.execute.await_args.args[0].compile(dialect=postgresql.dialect()))


async def _session_for(method):
    generator = database.get_db(MagicMock(method=method))
    session = await generator.__anext__()
    bind = session.bind.sync_engine
    await generator.aclose()
    return bind


async def test_reads_use_autocommit_on_the_same_pool_and_writes_do_not():
    assert database.engine.sync_engine.dialect._on_connect_isolation_level == "AUTOCOMMIT"
    for method in ("GET", "HEAD"):
        bind = await _session_for(method)
        assert "isolation_level" not in bind.get_execution_options()  # the AUTOCOMMIT default
    for method in ("POST", "PATCH", "DELETE"):
        bind = await _session_for(method)
        assert bind.get_execution_options()["isolation_level"] == "READ COMMITTED"
        assert bind.pool is database.engine.sync_engine.pool


async def test_latest_with_flags_is_one_query():
    company = Company(id=uuid.uuid4(), ticker="KO")
    analysis = AnalysisResult(id=uuid.uuid4())
    db = _database([(company, analysis, [{"flag_type": "revenue"}], None)])

    found_company, found, flags, report_id = await latest_with_flags(db, "KO")

    assert (found_company, found, flags[0].flag_type, report_id) == (company, analysis, "revenue", None)
    assert db.execute.await_count == 1
    sql = str(latest_with_flags_query("KO").compile(dialect=postgresql.dialect()))
    assert "json_agg" in sql and "LEFT OUTER JOIN analysis_results" in sql


async def test_recent_lists_the_users_own_distinct_companies():
    company = Company(id=uuid.uuid4(), ticker="AAPL", name="Apple Inc.")
    analysis = AnalysisResult(id=uuid.uuid4(), run_at=datetime(2026, 12, 1), integrity_score=70.0)
    db = _database([(company, analysis)])
    user = MagicMock(id=uuid.uuid4())

    items = await get_recent_analyses(db=db, current_user=user)

    assert [i.model_dump() for i in items] == [{
        "ticker": "AAPL", "name": "Apple Inc.", "run_at": analysis.run_at, "integrity_score": 70.0,
        "verdict": "Limited Data", "limited": True,
    }]
    sql = _sql(db)
    assert "DISTINCT ON (analysis_runs.company_id)" in sql
    assert "analysis_runs.user_id =" in sql and "LIMIT" in sql


async def test_watchlist_is_one_query_with_the_verdict():
    company = Company(id=uuid.uuid4(), ticker="AAPL", name="Apple Inc.")
    item = WatchlistItem(id=uuid.uuid4(), added_at=datetime(2026, 1, 1))
    analysis = AnalysisResult(id=uuid.uuid4(), run_at=datetime(2026, 12, 1), integrity_score=70.0)
    db = _database([(item, company, analysis), (item, company, None)])

    first, second = await get_watchlist(db=db, current_user=MagicMock(id=uuid.uuid4()))

    assert db.execute.await_count == 1
    assert (first["latest_score"], first["latest_verdict"], first["latest_limited"], first["latest_run_at"]) == (
        70.0, "Limited Data", True, analysis.run_at,
    )
    assert (second["latest_verdict"], second["latest_limited"], second["latest_run_at"]) == (None, False, None)


async def test_blank_company_metadata_is_filled_once_and_good_values_kept(monkeypatch):
    monkeypatch.setattr(cache, "_cache", type(cache._cache)())
    search = AsyncMock(return_value=[
        {"ticker": "MSFT.TO", "name": "Wrong listing", "exchange": "TOR"},
        {"ticker": "MSFT", "name": "Microsoft Corporation", "exchange": "NASDAQ", "sector": "Technology"},
    ])
    monkeypatch.setattr(company_routes, "search_tickers", search)
    row = Company(id=uuid.uuid4(), ticker="MSFT", name="MSFT", exchange=None, sector="Software")
    db = _database([row])

    result = await company_routes.get_company("msft", db=db, current_user=MagicMock())
    await company_routes.get_company("msft", db=db, current_user=MagicMock())

    assert (result.name, result.exchange, result.sector) == ("Microsoft Corporation", "NASDAQ", "Software")
    db.commit.assert_awaited_once()
    search.assert_awaited_once_with("MSFT")


async def test_metadata_lookup_failure_is_ignored(monkeypatch):
    monkeypatch.setattr(cache, "_cache", type(cache._cache)())
    monkeypatch.setattr(company_routes, "search_tickers", AsyncMock(side_effect=RuntimeError("down")))
    row = Company(id=uuid.uuid4(), ticker="ZZ", name="ZZ")

    result = await company_routes.get_company("zz", db=_database([row]), current_user=MagicMock())

    assert result.name == "ZZ"

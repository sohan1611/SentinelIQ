import uuid
from datetime import datetime
from unittest.mock import AsyncMock, MagicMock

import pytest
from sqlalchemy.dialects import postgresql

from app.api.v1.routes import company as routes
from app.models.company import Company
from app.schemas.company import CompanyResponse, CompanySearchResult
from app.services.exchanges import normalize_exchange


def _company(ticker="AAPL", exchange="NMS"):
    return Company(id=uuid.uuid4(), ticker=ticker, name=ticker, exchange=exchange, created_at=datetime(2026, 1, 1))


def _database(companies):
    result = MagicMock()
    result.scalars.return_value.all.return_value = companies
    result.scalars.return_value.first.return_value = next(iter(companies), None)
    return MagicMock(execute=AsyncMock(return_value=result), commit=AsyncMock(), refresh=AsyncMock())


async def test_company_search_prioritizes_db_then_deduplicates_and_limits_yahoo_results(monkeypatch):
    apple = _company()
    db = _database([apple])
    yahoo = AsyncMock(return_value=[
        {"ticker": "aapl", "name": "Alternate Apple", "exchange": "NMS"},
        {"ticker": "APP", "name": "App Corp", "exchange": "NYQ"},
        {"ticker": "APP", "name": "Duplicate", "exchange": "NYQ"},
        *[{"ticker": f"APP{i}", "name": f"App Company {i}", "exchange": "ASE"} for i in range(10)],
    ])
    monkeypatch.setattr(routes, "search_tickers", yahoo)

    results = await routes.search_companies("  apple  ", db=db, current_user=MagicMock())

    assert [row.ticker for row in results] == ["AAPL", "APP", *[f"APP{i}" for i in range(8)]]
    assert results[0].id == apple.id and results[0].in_database is True
    assert results[0].exchange == "NASDAQ"
    assert results[1].model_dump() == {
        "id": None, "ticker": "APP", "name": "App Corp", "sector": None, "exchange": "NYSE",
        "last_analyzed": None, "in_database": False,
    }
    assert results[-1].exchange == "NYSE American"
    yahoo.assert_awaited_once_with("apple", limit=10)
    db.add.assert_not_called()
    db.commit.assert_not_awaited()


async def test_company_search_keeps_db_results_on_yahoo_failure(monkeypatch):
    apple = _company()
    monkeypatch.setattr(routes, "search_tickers", AsyncMock(side_effect=RuntimeError("unavailable")))

    results = await routes.search_companies("apple", db=_database([apple]), current_user=MagicMock())

    assert [row.id for row in results] == [apple.id]


@pytest.mark.parametrize(("query", "count"), [(" A ", 0), ("apple", 10)])
async def test_company_search_skips_yahoo_for_short_query_or_full_db_results(monkeypatch, query, count):
    db = _database([_company(f"A{i}") for i in range(count)])
    yahoo = AsyncMock()
    monkeypatch.setattr(routes, "search_tickers", yahoo)

    assert len(await routes.search_companies(query, db=db, current_user=MagicMock())) == count

    yahoo.assert_not_awaited()


async def test_company_search_escapes_literal_like_metacharacters(monkeypatch):
    db = _database([])
    monkeypatch.setattr(routes, "search_tickers", AsyncMock(return_value=[]))

    await routes.search_companies(r"ab\%_", db=db, current_user=MagicMock())

    stmt = db.execute.await_args.args[0]
    predicate = stmt.whereclause.compile(dialect=postgresql.dialect())
    assert list(predicate.params.values()) == [r"%ab\\\%\_%", r"%ab\\\%\_%"]
    assert all(clause.modifiers["escape"] == "\\" for clause in stmt.whereclause.clauses)


@pytest.mark.parametrize(("codes", "name"), [
    (("NMS", "NGM", "NCM", "NAS", "NASDAQ"), "NASDAQ"),
    (("NYQ", "NYSE"), "NYSE"),
    (("ASE", "AMEX"), "NYSE American"),
    (("PCX",), "NYSE Arca"),
    (("BTS",), "Cboe BZX"),
    (("OQB", "PNK", "OTC", "OQX"), "OTC"),
    (("LSE",), "LSE"),
    ((None,), None),
])
def test_exchange_mapping_applies_to_both_schemas(codes, name):
    for code in codes:
        company = _company(exchange=code)
        assert normalize_exchange(code) == name
        assert CompanyResponse.model_validate(company).exchange == name
        assert CompanySearchResult.model_validate(company).exchange == name


async def test_company_creation_stores_display_exchange(monkeypatch):
    db = _database([])
    monkeypatch.setattr(routes, "fetch_company_info", AsyncMock(return_value={"longName": "Apple", "exchange": "NMS"}))

    company = await routes.get_company("aapl", db=db, current_user=MagicMock())

    assert company.ticker == "AAPL"
    assert company.exchange == "NASDAQ"
    db.add.assert_called_once_with(company)
    db.commit.assert_awaited_once()

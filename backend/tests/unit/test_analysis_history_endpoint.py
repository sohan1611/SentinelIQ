"""GET /analysis/company/{ticker}/history (Phase 11 Step 1,
OPUS_ARCHITECTURAL_REVIEW.md Sec.8 item 1): returns up to
ANALYSIS_HISTORY_LIMIT completed AnalysisResult rows for a company, oldest
first, as lightweight AnalysisHistoryItem objects (no module_details) for
the overview page's Integrity Score trend chart.
"""

import uuid
from datetime import datetime, timedelta, timezone
from unittest.mock import AsyncMock, MagicMock

import pytest
from fastapi import HTTPException

from app.api.v1.routes.analysis import get_analysis_history, ANALYSIS_HISTORY_LIMIT
from app.models.company import Company
from app.models.analysis_result import AnalysisResult
from app.models.user import User


def _database(*rows):
    result = MagicMock()
    result.all.return_value = list(rows)
    db = AsyncMock()
    db.execute = AsyncMock(return_value=result)
    return db


@pytest.fixture
def company():
    return Company(id=uuid.uuid4(), name="Acme Corp", ticker="ACME", sector="Tech", exchange="NASDAQ")


@pytest.fixture
def current_user():
    return User(id=uuid.uuid4(), email="test@example.com", hashed_pw="x")


async def test_history_returns_chronological_order(company, current_user):
    now = datetime.now(timezone.utc)
    # DB query is newest-first; the route must reverse this.
    rows = [
        AnalysisResult(id=uuid.uuid4(), company_id=company.id, run_at=now,
                        status="complete", integrity_score=80.0),
        AnalysisResult(id=uuid.uuid4(), company_id=company.id, run_at=now - timedelta(days=30),
                        status="complete", integrity_score=70.0),
    ]
    db = _database(*[(company.id, row) for row in rows])

    result = await get_analysis_history("ACME", db=db, current_user=current_user)

    assert [r.integrity_score for r in result] == [70.0, 80.0]
    # No module scores recorded: the coverage decision travels with each point.
    assert [(r.limited, r.verdict) for r in result] == [(True, "Limited Data")] * 2
    assert db.execute.await_count == 1


async def test_history_lowercase_ticker_is_normalized(company, current_user):
    db = _database((company.id, None))

    await get_analysis_history("acme", db=db, current_user=current_user)

    assert "ACME" in db.execute.await_args.args[0].compile().params.values()


async def test_history_404_when_company_missing(current_user):
    with pytest.raises(HTTPException) as exc_info:
        await get_analysis_history("ZZZZ", db=_database(), current_user=current_user)

    assert exc_info.value.status_code == 404


async def test_history_empty_list_when_no_completed_analyses(company, current_user):
    result = await get_analysis_history("ACME", db=_database((company.id, None)), current_user=current_user)

    assert result == []


async def test_history_limit_constant_is_reasonable():
    # Free tier allows 5 analyses/month (CLAUDE.md decision #14); 24 covers
    # roughly 2 years at max free-tier usage without unbounded growth.
    assert ANALYSIS_HISTORY_LIMIT == 24

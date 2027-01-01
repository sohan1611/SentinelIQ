"""Free-tier metering rewrite (ADR-007 / Decision #1 / defect C-4): AnalysisRun is the
user-scoped audit/metering log, counted by user_id + calendar month. Regression guard
against the old broken AnalysisResult<->WatchlistItem join (C-4), which both
under- and over-counted usage.
"""

import uuid
from datetime import datetime, timedelta, timezone
from unittest.mock import AsyncMock, MagicMock

import pytest
from fastapi import HTTPException

from app.api.v1.routes import analysis
from app.api.v1.routes.analysis import (
    _free_tier_usage_query,
    ANALYSIS_CACHE_TTL,
    FREE_TIER_MONTHLY_LIMIT,
)
from app.models.user import User
from app.schemas.analysis import AnalysisRunRequest


def test_free_tier_monthly_limit_matches_claude_md():
    # CLAUDE.md decision #14 / Error Handling rule 5: 5 analyses per calendar month.
    assert FREE_TIER_MONTHLY_LIMIT == 5


def test_analysis_cache_ttl_matches_claude_md():
    # CLAUDE.md caching strategy: "company:{ticker}:analysis" -> 6 hours.
    assert ANALYSIS_CACHE_TTL == timedelta(hours=6)


def test_free_tier_usage_query_counts_analysis_runs_by_user_and_month():
    user_id = uuid.uuid4()
    since = datetime(2026, 6, 1)
    sql = str(_free_tier_usage_query(user_id, since))

    assert "analysis_runs" in sql
    assert "analysis_runs.user_id" in sql
    assert "analysis_runs.run_at" in sql

    # C-4 regression guard: the old query joined AnalysisResult -> WatchlistItem,
    # which both under- and over-counted usage. Neither table should appear here.
    assert "watchlist" not in sql
    assert "analysis_results" not in sql


def test_free_tier_usage_query_excludes_uncounted_cache_hit_runs():
    # ADR-013 / Ruling A: a cache-hit re-open still logs an AnalysisRun (audit
    # trail, ADR-007) with counted=false, and must not consume the free-tier
    # quota -- only counted=true (fresh-computation) rows are counted.
    user_id = uuid.uuid4()
    since = datetime(2026, 6, 1)
    sql = str(_free_tier_usage_query(user_id, since))

    assert "analysis_runs.counted" in sql


@pytest.fixture
def quota_db(monkeypatch):
    class FrozenDatetime(datetime):
        @classmethod
        def now(cls, tz=None):
            return cls(2026, 12, 31, 23, 50, tzinfo=tz)

    monkeypatch.setattr(analysis, "datetime", FrozenDatetime)
    return AsyncMock()


@pytest.mark.parametrize(("tier", "count", "used", "limit", "remaining"), [
    ("free", None, 0, 5, 5),
    ("free", 3, 3, 5, 2),
    ("free", 7, 7, 5, 0),
    ("paid", 7, 7, None, None),
])
async def test_analysis_usage_returns_counts_and_january_utc_reset(quota_db, tier, count, used, limit, remaining):
    user = User(id=uuid.uuid4(), tier=tier)
    quota_db.execute.return_value = MagicMock(scalar=MagicMock(return_value=count))

    result = await analysis.get_analysis_usage(db=quota_db, current_user=user)

    assert result.model_dump() == {
        "used": used, "limit": limit, "remaining": remaining,
        "resets_at": datetime(2027, 1, 1, tzinfo=timezone.utc), "tier": tier,
    }
    assert result.model_dump(mode="json")["resets_at"] == "2027-01-01T00:00:00Z"
    query = quota_db.execute.await_args.args[0].compile()
    assert "analysis_runs.counted IS true" in str(query)
    assert list(query.params.values()) == [user.id, datetime(2026, 12, 1)]


def test_quota_resets_at_start_of_next_month_in_leap_year():
    start, reset = analysis._quota_month_bounds(datetime(2028, 2, 29, 23, tzinfo=timezone.utc))

    assert start == datetime(2028, 2, 1)
    assert reset == datetime(2028, 3, 1, tzinfo=timezone.utc)


async def test_limit_reached_names_the_reset_date(quota_db):
    quota_db.execute.return_value = MagicMock(scalar=MagicMock(return_value=5))
    user = User(id=uuid.uuid4(), tier="free")

    with pytest.raises(HTTPException) as exc_info:
        await analysis.run_analysis(
            request=AnalysisRunRequest(ticker="AAPL"), http_request=MagicMock(),
            background_tasks=MagicMock(), db=quota_db, current_user=user,
        )

    assert exc_info.value.status_code == 403
    assert exc_info.value.detail == {"error": {
        "code": "LIMIT_REACHED",
        "message": "You've used all 5 free analyses for this month. Your quota resets on Jan 1 (UTC).",
    }}

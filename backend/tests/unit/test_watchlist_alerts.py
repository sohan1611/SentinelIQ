"""Phase 47 / E-4 Step 1, Phase 48 / A-1 Step 1: _generate_watchlist_alerts --
the detector half of watchlist monitoring. Runs at the end of every
completed analysis and alerts every user watching the company IF the new
assessment crosses a risk band relative to the company's previous completed
analysis, with usable coverage and the same formula version on both runs.

Phase 48 (A-1): the function now opens its own fresh session internally
rather than accepting one via a StageContext, so tests monkeypatch
AsyncSessionLocal -- same pattern as test_analysis_pipeline.py's
patch_session fixture -- instead of constructing a StageContext.
"""

import logging
import uuid

import pytest

import app.tasks.analysis_worker as analysis_worker
from app.core.scoring.assessment import WEIGHTED_MODULES
from app.models.analysis_result import AnalysisResult
from app.models.watchlist_alert import WatchlistAlert
from app.tasks.analysis_worker import _generate_watchlist_alerts

LOG = logging.getLogger("test_watchlist_alerts")


class FakeScalars:
    def __init__(self, items):
        self._items = items

    def first(self):
        return self._items[0] if self._items else None

    def all(self):
        return list(self._items)


class FakeResult:
    def __init__(self, items):
        self._items = items

    def scalars(self):
        return FakeScalars(self._items)


class FakeSession:
    """`current_analysis` backs the initial session.get() lookup. Each entry
    in `call_results` is the item-list for one .execute() call, consumed in
    order -- _generate_watchlist_alerts issues at most 2 (previous-analysis
    lookup, then watcher-id lookup), in that order."""

    def __init__(self, current_analysis, *call_results):
        self._current_analysis = current_analysis
        self._call_results = list(call_results)
        self._call_index = 0
        self.added = []
        self.committed = False

    async def get(self, model, id_):
        return self._current_analysis

    async def execute(self, stmt):
        items = self._call_results[self._call_index] if self._call_index < len(self._call_results) else []
        self._call_index += 1
        return FakeResult(items)

    def add(self, obj):
        self.added.append(obj)

    async def commit(self):
        self.committed = True


class FakeSessionCtx:
    def __init__(self, session):
        self._session = session

    async def __aenter__(self):
        return self._session

    async def __aexit__(self, exc_type, exc, tb):
        return False


def _analysis(score, company_id, *, limited=False, formula_version=2):
    scores = dict.fromkeys((*WEIGHTED_MODULES, "narrative"), score)
    if limited:
        scores.update(financial=None, cashflow=None, earnings=None)
    if formula_version == 2:
        module_details = {
            "formula_version": 2,
            "inputs": {
                name: {"status": "measured", "item_count": 3, "score": value}
                if value is not None else {"status": "unavailable"}
                for name, value in scores.items()
            },
        }
    else:
        module_details = {"governance": {"low_confidence": False}}
    return AnalysisResult(
        id=uuid.uuid4(), company_id=company_id, integrity_score=score, status="complete",
        module_details=module_details, **{f"{name}_score": value for name, value in scores.items()},
    )


def _patch_session(monkeypatch, session):
    monkeypatch.setattr(analysis_worker, "AsyncSessionLocal", lambda: FakeSessionCtx(session))


async def test_band_crossing_creates_one_alert_per_watcher(monkeypatch):
    watcher_a, watcher_b = uuid.uuid4(), uuid.uuid4()
    company_id = uuid.uuid4()
    current = _analysis(55.0, company_id)
    # 85.0 -> "strong", 55.0 -> "moderate": a real band crossing.
    session = FakeSession(current, [_analysis(85.0, company_id)], [watcher_a, watcher_b])
    _patch_session(monkeypatch, session)

    await _generate_watchlist_alerts(current.id, company_id, LOG)

    assert len(session.added) == 2
    assert all(isinstance(a, WatchlistAlert) for a in session.added)
    assert {a.user_id for a in session.added} == {watcher_a, watcher_b}
    for alert in session.added:
        assert alert.previous_score == 85.0
        assert alert.new_score == 55.0
        assert alert.previous_risk == "strong"
        assert alert.new_risk == "moderate"
        assert alert.company_id == company_id
        assert alert.analysis_id == current.id
    assert session.committed is True


async def test_same_band_creates_no_alert(monkeypatch):
    company_id = uuid.uuid4()
    # Both are assessed as "low" after rounding to one decimal place.
    current = _analysis(80.04, company_id)
    session = FakeSession(current, [_analysis(79.9, company_id)], [uuid.uuid4()])
    _patch_session(monkeypatch, session)

    await _generate_watchlist_alerts(current.id, company_id, LOG)

    assert session.added == []
    assert session.committed is False


@pytest.mark.parametrize("limited", ["new", "previous"])
async def test_limited_assessment_creates_no_alert(monkeypatch, limited):
    company_id = uuid.uuid4()
    current = _analysis(55.0, company_id, limited=limited == "new")
    previous = _analysis(85.0, company_id, limited=limited == "previous")
    session = FakeSession(current, [previous], [uuid.uuid4()])
    _patch_session(monkeypatch, session)

    await _generate_watchlist_alerts(current.id, company_id, LOG)

    assert session.added == []
    assert session.committed is False


async def test_formula_version_change_creates_no_alert(monkeypatch):
    company_id = uuid.uuid4()
    current = _analysis(55.0, company_id)
    previous = _analysis(85.0, company_id, formula_version=1)
    session = FakeSession(current, [previous], [uuid.uuid4()])
    _patch_session(monkeypatch, session)

    await _generate_watchlist_alerts(current.id, company_id, LOG)

    assert session.added == []
    assert session.committed is False


async def test_no_previous_analysis_creates_no_alert(monkeypatch):
    analysis_id, company_id = uuid.uuid4(), uuid.uuid4()
    current = AnalysisResult(id=analysis_id, company_id=company_id, integrity_score=55.0, status="complete")
    session = FakeSession(current, [], [uuid.uuid4()])  # first call: no prior row
    _patch_session(monkeypatch, session)

    await _generate_watchlist_alerts(analysis_id, company_id, LOG)

    assert session.added == []
    assert session.committed is False


async def test_missing_previous_score_is_skipped_not_crashed(monkeypatch):
    analysis_id, company_id = uuid.uuid4(), uuid.uuid4()
    current = AnalysisResult(id=analysis_id, company_id=company_id, integrity_score=55.0, status="complete")
    session = FakeSession(current, [_analysis(None, company_id)], [uuid.uuid4()])
    _patch_session(monkeypatch, session)

    await _generate_watchlist_alerts(analysis_id, company_id, LOG)  # must not raise

    assert session.added == []
    assert session.committed is False


async def test_missing_current_analysis_is_skipped_not_crashed(monkeypatch):
    # New edge case introduced by Phase 48 (A-1): the function now fetches
    # its own AnalysisResult rather than trusting an already-validated
    # object handed to it, so a not-found row must degrade gracefully too.
    analysis_id, company_id = uuid.uuid4(), uuid.uuid4()
    session = FakeSession(None, [_analysis(85.0, company_id)], [uuid.uuid4()])
    _patch_session(monkeypatch, session)

    await _generate_watchlist_alerts(analysis_id, company_id, LOG)  # must not raise

    assert session.added == []
    assert session.committed is False


async def test_missing_current_score_is_skipped_not_crashed(monkeypatch):
    analysis_id, company_id = uuid.uuid4(), uuid.uuid4()
    current = AnalysisResult(id=analysis_id, company_id=company_id, integrity_score=None, status="complete")
    session = FakeSession(current, [_analysis(85.0, company_id)], [uuid.uuid4()])
    _patch_session(monkeypatch, session)

    await _generate_watchlist_alerts(analysis_id, company_id, LOG)  # must not raise

    assert session.added == []
    assert session.committed is False


async def test_no_watchers_creates_no_alert_and_no_commit(monkeypatch):
    company_id = uuid.uuid4()
    current = _analysis(55.0, company_id)
    # Band crosses, but nobody is watching this company.
    session = FakeSession(current, [_analysis(85.0, company_id)], [])
    _patch_session(monkeypatch, session)

    await _generate_watchlist_alerts(current.id, company_id, LOG)

    assert session.added == []
    assert session.committed is False

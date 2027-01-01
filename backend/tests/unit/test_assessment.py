"""The one coverage decision (audit #3, #9, #10, #11, #24)."""
import uuid
from datetime import datetime

import pytest

from app.core.scoring.assessment import assess
from app.models.analysis_result import AnalysisResult
from app.schemas.analysis import AnalysisResultResponse

WEIGHTED = ("financial", "cashflow", "governance", "earnings", "news")


def _row(integrity, module_details=None, **scores):
    return AnalysisResult(
        id=uuid.uuid4(), company_id=uuid.uuid4(), run_at=datetime(2026, 8, 4), status="complete",
        integrity_score=integrity, module_details=module_details,
        **{f"{k}_score": v for k, v in scores.items()},
    )


def _new(integrity, scores, **extra):
    inputs = {
        name: {"status": "measured" if scores.get(name) is not None else "unavailable",
               "item_count": 3, "latest_date": "2026-07-30", "score": scores.get(name)}
        for name in (*WEIGHTED, "narrative")
    }
    inputs.update(extra.pop("inputs", {}))
    return _row(integrity, {"formula_version": 2, "inputs": inputs, **extra}, **scores)


@pytest.mark.parametrize(("score", "band"), [
    (20, "Severe Risk"), (20.1, "High Risk"), (40, "High Risk"), (40.1, "Moderate Risk"),
    (60, "Moderate Risk"), (60.1, "Low Risk"), (80, "Low Risk"), (80.1, "Strong Integrity"),
    (79.96, "Low Risk"), (80.04, "Low Risk"),  # bands apply to the one-decimal score
])
def test_band_edges(score, band):
    result = assess(_new(score, dict.fromkeys(WEIGHTED, score), confidence="high"))

    assert (result.verdict, result.limited, result.confidence) == (band, False, "high")


def test_full_coverage_weights_sum_to_one():
    result = assess(_new(70.0, dict.fromkeys(WEIGHTED, 70.0), confidence="high"))

    assert (result.measured_count, result.populated_count) == (5, 5)
    assert sum(m.effective_weight for m in result.modules) == pytest.approx(1.0)
    assert [m.id for m in result.modules] == [*WEIGHTED, "narrative"]
    assert result.latest_source_date == "2026-07-30"
    assert result.modules[4].detail == "3 headlines, newest 30 Jul 2026."


def test_no_headlines_differs_from_a_true_neutral_50():
    full = dict.fromkeys(WEIGHTED, 70.0)
    neutral = assess(_new(67.8, {**full, "news": 50.0})).modules[4]
    missing = assess(_new(70.0, {**full, "news": None})).modules[4]

    assert (neutral.status, neutral.included) == ("measured", True)
    assert neutral.effective_weight == pytest.approx(0.1111)
    assert (missing.status, missing.included, missing.effective_weight) == ("unavailable", False, 0.0)
    assert missing.detail == "No usable headlines. Left out of the score."


def test_failed_governance_is_excluded_and_weights_rescale():
    result = assess(_new(70.0, {**dict.fromkeys(WEIGHTED, 70.0), "governance": None}))

    governance = result.modules[2]
    assert (governance.status, governance.included) == ("unavailable", False)
    assert sum(m.effective_weight for m in result.modules) == pytest.approx(1.0)
    assert result.confidence == "medium" and not result.limited


def test_absent_financials_are_limited():
    result = assess(_new(80.0, {"governance": 100.0, "news": 50.0, "narrative": 60.0}))

    assert (result.limited, result.verdict, result.risk_level) == (True, "Limited Data", None)
    assert result.reason == "Only 2 of 5 checks had usable input."
    assert result.financials_assessed is False
    assert result.confidence == "low"


def test_no_score_is_limited():
    result = assess(_new(None, {}))

    assert (result.limited, result.reason) == (True, "No score could be computed.")


def test_component_warnings_include_sub_scores():
    result = assess(_new(
        78.0, {"financial": 52.5, "cashflow": 100.0, "governance": 100.0, "earnings": 30.0, "news": 70.0},
        inputs={"revenue": {"status": "measured", "score": 5.0}, "debt": {"status": "measured", "score": 100.0}},
    ))

    assert [(w.label, w.score) for w in result.component_warnings] == [
        ("Earnings Quality", 30.0), ("Revenue Quality", 5.0),
    ]


def test_legacy_old_apple_run_is_not_limited_but_never_high_confidence():
    details = {
        "confidence": "high",
        "revenue": {"divergences": [{"period": "2025", "divergence": 0.0}], "recv_ratios": []},
        "cashflow": {"accrual_ratios": [{"period": "2025", "accrual_ratio": 0.0}]},
        "earnings": {"margins": [{"period": "2025", "gross_margin": 0.4}], "net_incomes": []},
        "governance": {"low_confidence": False},
    }
    result = assess(_row(
        94.4, details, financial=100.0, cashflow=100.0, governance=100.0, earnings=100.0, news=50.0, narrative=100.0,
    ))

    assert result.formula_version == 1
    assert (result.limited, result.verdict, result.confidence) == (False, "Strong Integrity", "medium")
    assert result.modules[4].status == "not_recorded"  # 50 alone is not a failure
    assert (result.measured_count, result.populated_count) == (4, 5)


def test_legacy_fallbacks_are_marked_only_with_recorded_evidence():
    empty = {"divergences": [], "recv_ratios": []}
    details = {
        "revenue": empty, "debt": {"debt_metrics": []}, "cashflow": {"accrual_ratios": []},
        "earnings": {"margins": [], "net_incomes": []}, "governance": {"low_confidence": True},
        "narrative": {"source": "none", "statements_used": 0},
    }
    result = assess(_row(
        50.0, details, financial=50.0, cashflow=50.0, governance=50.0, earnings=50.0, news=50.0, narrative=50.0,
    ))

    statuses = {m.id: m.status for m in result.modules}
    assert statuses.pop("news") == "not_recorded"
    assert set(statuses.values()) == {"substituted"}
    # They were part of the stored score, so they keep their weight.
    assert all(m.included for m in result.modules[:5])
    assert result.limited


def test_legacy_row_without_details_is_not_recorded():
    result = assess(_row(50.0, None, financial=50.0, cashflow=50.0, governance=50.0, news=50.0))

    assert {m.status for m in result.modules[:3]} == {"not_recorded"}
    assert not result.limited and result.confidence == "low"


def test_response_exposes_assessment_and_survives_malformed_details():
    row = _row(70.0, {"revenue": "broken", "scores": {"financial": None}, "narrative": []}, financial=70.0)

    dumped = AnalysisResultResponse.model_validate(row).model_dump()

    assert dumped["assessment"]["verdict"] == "Limited Data"
    assert dumped["module_details"]["revenue"] == {"divergences": [], "recv_ratios": []}
    row.module_details = "not a dict"
    assert AnalysisResultResponse.model_validate(row).module_details is None

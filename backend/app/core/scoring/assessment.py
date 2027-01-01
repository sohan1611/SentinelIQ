"""The one coverage decision (audit #3, #9, #10): how much of a saved result was
really measured, and which verdict may be shown. Pure; works on an ORM row or a
response object."""
from datetime import date
from typing import Any, List, Literal, Optional

from pydantic import BaseModel

from app.core.scoring.fraud_scorer import BASE_WEIGHTS, FraudScorer

InputStatus = Literal["measured", "substituted", "unavailable", "not_recorded"]

WEIGHTED_MODULES = ("financial", "cashflow", "governance", "earnings", "news")
FINANCIAL_MODULES = ("financial", "cashflow", "earnings")
MODULE_LABELS = {
    "financial": "Financial Quality",
    "cashflow": "Cash Flow Integrity",
    "governance": "Governance Risk",
    "earnings": "Earnings Quality",
    "news": "News Sentiment",
}
SUB_SCORE_LABELS = {"revenue": "Revenue Quality", "debt": "Debt Stress"}
BAND_LABELS = {
    "severe": "Severe Risk",
    "high": "High Risk",
    "moderate": "Moderate Risk",
    "low": "Low Risk",
    "strong": "Strong Integrity",
}
LIMITED_VERDICT = "Limited Data"

_DETAIL_SERIES = {
    "financial": (("revenue", "divergences"), ("revenue", "recv_ratios"), ("debt", "debt_metrics")),
    "cashflow": (("cashflow", "accrual_ratios"),),
    "earnings": (("earnings", "margins"), ("earnings", "net_incomes")),
}
_NOT_RECORDED = "Input count was not recorded for this run."


class AssessmentModule(BaseModel):
    id: Literal["financial", "cashflow", "governance", "earnings", "news", "narrative"]
    label: str
    score: Optional[float] = None
    status: InputStatus
    included: bool
    base_weight: float
    effective_weight: float
    detail: str
    item_count: Optional[int] = None
    latest_source_date: Optional[str] = None


class ComponentWarning(BaseModel):
    label: str
    score: float


class Assessment(BaseModel):
    formula_version: Literal[1, 2]
    limited: bool
    verdict: str
    risk_level: Optional[Literal["severe", "high", "moderate", "low", "strong"]] = None
    confidence: Literal["low", "medium", "high"]
    measured_count: int
    populated_count: int
    total_count: int = 5
    financials_assessed: bool
    reason: Optional[str] = None
    modules: List[AssessmentModule]
    component_warnings: List[ComponentWarning]
    latest_source_date: Optional[str] = None


def _dict(value: Any) -> dict:
    return value if isinstance(value, dict) else {}


def details_dict(module_details: Any) -> dict:
    """The stored module_details as a plain dict, keeping only what was recorded."""
    if isinstance(module_details, BaseModel):
        return module_details.model_dump(exclude_unset=True)
    return _dict(module_details)


def iso_date(value: Any) -> Optional[date]:
    try:
        return date.fromisoformat(value[:10]) if isinstance(value, str) else None
    except ValueError:
        return None


def format_date(value: date) -> str:
    return f"{value.day} {value:%b %Y}"


def _series(details: dict, module_id: str) -> list[list]:
    found = []
    for section, key in _DETAIL_SERIES[module_id]:
        points = _dict(details.get(section)).get(key)
        found.append(points if isinstance(points, list) else [])
    return found


def _legacy_status(module_id: str, score: float, details: dict) -> str:
    """Older runs stored no input status. Only recorded evidence of a fallback
    marks a score substituted; the number 50 alone never does."""
    if module_id in _DETAIL_SERIES:
        if score != 50 or any(_series(details, module_id)):
            return "measured"
        recorded = any(section in details for section, _ in _DETAIL_SERIES[module_id])
        return "substituted" if recorded else "not_recorded"
    if module_id == "governance":
        if "governance" not in details:
            return "not_recorded"
        return "substituted" if _dict(details["governance"]).get("low_confidence") else "measured"
    if module_id == "narrative":
        if "narrative" not in details:
            return "not_recorded"
        narrative = _dict(details["narrative"])
        used = narrative.get("statements_used")
        if narrative.get("source") == "none" or (score == 50 and isinstance(used, int) and used < 2):
            return "substituted"
        return "measured"
    return "not_recorded"  # news inputs were never stored


def _inputs(module_id: str, status: str, formula: int, details: dict) -> tuple[Optional[int], Optional[str], str]:
    """Returns (item_count, latest_source_date, sentence)."""
    if status == "substituted":
        return None, None, "No usable input. A neutral 50 was included in this older score."
    if status == "unavailable":
        if module_id == "news":
            text = "No usable headlines."
        elif module_id == "governance":
            text = "The news check had no usable text or did not complete."
        elif module_id == "narrative":
            return None, None, "Not enough statements to compare."
        elif details.get("financial_data_status"):
            text = "Financial data was not returned at the time of this run."
        else:
            text = "No comparable financial years."
        return None, None, f"{text} Left out of the score."
    if status == "not_recorded":
        return None, None, _NOT_RECORDED

    record = _dict(_dict(details.get("inputs")).get(module_id)) if formula == 2 else {}
    count = record.get("item_count") if isinstance(record.get("item_count"), int) else None
    latest = iso_date(record.get("latest_date"))
    latest_text = latest.isoformat() if latest else None

    if module_id in _DETAIL_SERIES:
        series = _series(details, module_id)
        if count is None:
            count = max((len(points) for points in series), default=0) or None
        if count is None:
            return None, latest_text, _NOT_RECORDED
        years = [str(p.get("period", ""))[:4] for points in series for p in points if isinstance(p, dict)]
        unit = "fiscal year" if module_id == "cashflow" else "year-on-year comparison"
        text = f"{count} {unit}{'' if count == 1 else 's'}"
        text += f", latest year {max(years)}." if years else "."
        if module_id == "financial" and formula == 2:
            parts = [
                name for name in ("revenue", "debt")
                if _dict(_dict(details.get("inputs")).get(name)).get("status") == "measured"
            ]
            if len(parts) == 1:
                text += f" Only {parts[0]} could be compared."
        return count, latest_text, text

    if count is None:
        return None, latest_text, _NOT_RECORDED
    unit = "statement" if module_id == "narrative" else "headline"
    text = f"{count} {unit}{'' if count == 1 else 's'}"
    text += f", newest {format_date(latest)}." if latest else ", no dates recorded."
    return count, latest_text, text


def _sub_scores(details: dict, formula: int) -> list[ComponentWarning]:
    found = []
    for name, label in SUB_SCORE_LABELS.items():
        if formula == 2:
            record = _dict(_dict(details.get("inputs")).get(name))
            score = record.get("score") if record.get("status") == "measured" else None
        else:
            series = "divergences" if name == "revenue" else "debt_metrics"
            score = _dict(details.get("scores")).get(name) if _dict(details.get(name)).get(series) else None
        if isinstance(score, (int, float)):
            found.append(ComponentWarning(label=label, score=score))
    return found


def assess(analysis: Any) -> Assessment:
    details = details_dict(getattr(analysis, "module_details", None))
    formula = 2 if details.get("formula_version") == 2 else 1
    headline = analysis.integrity_score

    scores = {m: getattr(analysis, f"{m}_score") for m in (*WEIGHTED_MODULES, "narrative")}
    total_weight = sum(BASE_WEIGHTS[m] for m in WEIGHTED_MODULES if scores[m] is not None)
    source = _dict(details.get("narrative")).get("source", "news_headlines")

    modules = []
    for module_id, score in scores.items():
        if score is None:
            status = "unavailable"
        elif formula == 2:
            status = _dict(_dict(details.get("inputs")).get(module_id)).get("status")
            if status not in ("measured", "substituted", "not_recorded"):
                status = "measured"
        else:
            status = _legacy_status(module_id, score, details)
        count, latest, sentence = _inputs(module_id, status, formula, details)
        base = BASE_WEIGHTS.get(module_id, 0.0)
        included = base > 0 and score is not None
        if module_id == "narrative":
            label = f"{'Filing' if source == 'edgar_mdna' else 'Headline'} Narrative (experimental)"
        else:
            label = MODULE_LABELS[module_id]
        modules.append(AssessmentModule(
            id=module_id, label=label, score=score, status=status, included=included,
            base_weight=base, effective_weight=base / total_weight if included else 0.0,
            detail=sentence, item_count=count, latest_source_date=latest,
        ))

    weighted = modules[:len(WEIGHTED_MODULES)]
    measured = [m for m in weighted if m.status == "measured"]
    usable = [m for m in weighted if m.score is not None and m.status in ("measured", "not_recorded")]
    financials_assessed = any(m.id in FINANCIAL_MODULES for m in usable)

    reason = None
    if headline is None:
        reason = "No score could be computed."
    elif len(usable) <= 2:
        reason = f"Only {len(usable)} of 5 checks had usable input."
    elif not financials_assessed:
        reason = "No financial statement check had usable input."
    limited = reason is not None

    risk_level = None if limited else FraudScorer().classify_risk(round(headline, 1))
    if len(measured) <= 2:
        confidence = "low"
    elif len(measured) == len(WEIGHTED_MODULES) and details.get("confidence") == "high":
        confidence = "high"
    else:
        confidence = "medium"

    warnings = []
    if headline is not None and round(headline, 1) > 60:
        components = [ComponentWarning(label=m.label, score=m.score) for m in measured]
        components += _sub_scores(details, formula)
        warnings = [c for c in components if round(c.score, 1) <= 40]

    dates = [m.latest_source_date for m in modules if m.latest_source_date]
    return Assessment(
        formula_version=formula,
        limited=limited,
        verdict=LIMITED_VERDICT if limited else BAND_LABELS[risk_level],
        risk_level=risk_level,
        confidence=confidence,
        measured_count=len(measured),
        populated_count=sum(m.score is not None for m in weighted),
        financials_assessed=financials_assessed,
        reason=reason,
        modules=modules,
        component_warnings=warnings,
        latest_source_date=max(dates) if dates else None,
    )

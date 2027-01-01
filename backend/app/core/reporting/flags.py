"""Presents a stored red flag: readable label, how it was verified, and the
structured evidence recorded for it. Old rows are reworded here, never rewritten."""
import re
from datetime import datetime
from typing import Any
from uuid import uuid4

from app.core.forensics.restatement_detector import _CONCEPT_LABELS
from app.core.governance.governance_scorer import parse_event_date
from app.core.scoring.assessment import details_dict
from app.schemas.analysis import FilingChange, NewsSource, RedFlagResponse

FLAG_LABELS = {
    "restatement": "Amended filing",
    "filing_difference": "Reported difference",
    "governance": "Governance news",
    "revenue": "Revenue",
    "cash_flow": "Cash flow",
    "earnings": "Earnings",
    "narrative": "Narrative",
}
FILING_TYPES = ("restatement", "filing_difference")
_UNAMENDED_MARKER = "no formal amendment on record"
_RAW_NAME = re.compile(
    r"^(%s)\b" % "|".join(sorted(map(re.escape, _CONCEPT_LABELS), key=len, reverse=True)), re.IGNORECASE
)


def safe_url(url: Any) -> str | None:
    if isinstance(url, str) and url.lower().startswith(("http://", "https://")):
        return url
    return None


def _entries(details: dict, section: str, key: str) -> list[dict]:
    value = details.get(section)
    found = value.get(key) if isinstance(value, dict) else None
    return [e for e in found if isinstance(e, dict)] if isinstance(found, list) else []


def _filing_change(description: str, details: dict) -> FilingChange | None:
    for change in _entries(details, "restatement_check", "changes"):
        if change.get("description") == description:
            try:
                return FilingChange.model_validate(change)
            except ValueError:
                return None
    return None


def _news_source(description: str, details: dict, run_at: datetime | None) -> NewsSource | None:
    for entry in _entries(details, "governance", "flags"):
        quote = entry.get("source_quote")
        if quote and entry.get("description") == description:
            first_observed = entry.get("first_observed") or (run_at.date().isoformat() if run_at else "not recorded")
            try:
                return NewsSource(
                    quote=quote,
                    publisher=entry.get("publisher"),
                    url=safe_url(entry.get("url")),
                    published_at=entry.get("published_at"),
                    event_date=parse_event_date(entry.get("event_date") or entry.get("period")),
                    first_observed=first_observed,
                    ai_summary=entry.get("ai_summary"),
                )
            except ValueError:
                return None
    return None


def present_flag(flag: Any, module_details: Any, run_at: datetime | None = None) -> RedFlagResponse:
    details = details_dict(module_details)
    flag_type = flag.flag_type
    description = flag.description or ""
    period = flag.period
    filing_change = news_source = None
    verification = "computed"
    label = FLAG_LABELS.get(flag_type, str(flag_type).replace("_", " ").capitalize())

    if flag_type in FILING_TYPES:
        verification = "filing"
        filing_change = _filing_change(description, details)
        if _UNAMENDED_MARKER in description:
            flag_type, label = "filing_difference", FLAG_LABELS["filing_difference"]
        description = _RAW_NAME.sub(lambda m: _CONCEPT_LABELS[m.group(1).lower()], description)
    elif flag_type == "governance":
        verification = "unverified"
        news_source = _news_source(description, details, run_at)
        period = parse_event_date(period)
    elif flag_type == "cash_flow" and description.startswith("Debt"):
        label = "Debt"

    return RedFlagResponse(
        id=flag.id or uuid4(), flag_type=flag_type, severity=flag.severity, description=description,
        period=period, event_date=flag.event_date, label=label, verification=verification,
        filing_change=filing_change, news_source=news_source,
    )

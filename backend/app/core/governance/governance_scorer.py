import re
import logging
from datetime import datetime, timezone
from pathlib import Path
from typing import Optional

from pydantic import BaseModel, field_validator

from app.core.ai.gemini_client import generate_json_with_provenance
from app.core.ai.prompt_utils import escape_for_format

logger = logging.getLogger(__name__)

# Below this many characters, news_text is shorter than a single typical
# headline — not enough for Gemini to meaningfully evaluate any of the six
# governance event types. Treated as "no signal" (neutral 50, low confidence)
# without spending a Gemini call. See CLAUDE.md Phase 9 amendment.
MIN_NEWS_TEXT_LENGTH = 40

# A grounded quote must be specific enough to actually support an event, not
# just a generic phrase ("the company", "on Monday") that happens to appear
# in any news blob. Below this length, a substring match is too weak to
# treat as real grounding (Phase 39 / C-1 hardening).
MIN_QUOTE_LENGTH = 25

_VALID_SEVERITIES = {"moderate", "high", "severe"}
_SEVERITY_DEDUCTIONS = {"moderate": 15, "high": 25, "severe": 35}


def _normalize(text: str) -> str:
    """Lowercase, collapse whitespace, strip common punctuation for fuzzy grounding match."""
    text = text.lower()
    text = re.sub(r"[''\".,;:!?()\[\]{}\-]", " ", text)
    return re.sub(r"\s+", " ", text).strip()


def _is_grounded(quote: Optional[str], source_text: str) -> bool:
    """Return True if quote appears verbatim or (normalized) in source_text.

    Verbatim check first; normalized fallback handles minor punctuation/case
    differences without accepting fabricated quotes (Phase 14).
    """
    if not quote or not quote.strip():
        return False
    if len(quote.strip()) < MIN_QUOTE_LENGTH:
        return False
    if quote in source_text:
        return True
    return _normalize(quote) in _normalize(source_text)


_EVENT_DATE_FORMATS = (
    ("%Y-%m-%d", "%Y-%m-%d"), ("%Y-%m", "%Y-%m"), ("%Y", "%Y"),
    ("%B %d, %Y", "%Y-%m-%d"), ("%b %d, %Y", "%Y-%m-%d"),
    ("%d %B %Y", "%Y-%m-%d"), ("%d %b %Y", "%Y-%m-%d"),
    ("%B %Y", "%Y-%m"), ("%b %Y", "%Y-%m"),
)


def parse_event_date(value: Optional[str]) -> Optional[str]:
    """A real date, month or year, normalised; None for "Not specified" and the like."""
    text = str(value or "").strip()
    for source_format, output_format in _EVENT_DATE_FORMATS:
        try:
            parsed = datetime.strptime(text, source_format)
        except ValueError:
            continue
        if 1900 <= parsed.year <= datetime.now(timezone.utc).year:
            return parsed.strftime(output_format)
    return None


class GovernanceEvent(BaseModel):
    """Validated shape for a single governance event returned by Gemini (M-5, Phase 14).

    Unknown severities are normalized to "moderate" with a warning rather than
    silently skipped — a parseable-but-malformed response should still produce
    a deduction rather than a falsely clean score.
    """

    severity: str
    description: str
    source_quote: Optional[str] = None
    event_type: Optional[str] = None
    event_date_approx: Optional[str] = None

    @field_validator("severity", mode="before")
    @classmethod
    def normalize_severity(cls, v) -> str:
        val = str(v).lower().strip()
        if val in _VALID_SEVERITIES:
            return val
        logger.warning(f"GovernanceScorer: unknown severity {v!r}, defaulting to 'moderate'")
        return "moderate"

    @field_validator("description", mode="before")
    @classmethod
    def ensure_description(cls, v) -> str:
        if not v or not str(v).strip():
            return "Governance event detected"
        return str(v)


class GovernanceScorer:
    async def analyze(self, company_name: str, news_text: str) -> tuple[float | None, list[dict], dict]:
        if len(news_text.strip()) < MIN_NEWS_TEXT_LENGTH:
            return None, [], {
                "model_id": None,
                "prompt": None,
                "raw_response": None,
                "low_confidence": True,
            }

        prompt_path = Path(__file__).parent.parent / "ai" / "prompts" / "governance_prompt.txt"
        with open(prompt_path, "r", encoding="utf-8") as f:
            prompt_template = f.read()

        prompt = prompt_template.format(
            company_name=escape_for_format(company_name),
            news_text=escape_for_format(news_text),
        )

        events, provenance = await generate_json_with_provenance(prompt)
        provenance_record = {
            "model_id": provenance["model_id"],
            "prompt": provenance["prompt"],
            "raw_response": provenance["raw_response"],
            "low_confidence": False,
        }

        if not isinstance(events, list):
            provenance_record["low_confidence"] = True
            return None, [], provenance_record

        score = 100.0
        flags = []

        for raw_event in events:
            if not isinstance(raw_event, dict):
                logger.warning(f"GovernanceScorer: skipping non-dict event: {raw_event!r}")
                continue
            try:
                event = GovernanceEvent.model_validate(raw_event)
            except Exception as e:
                logger.warning(f"GovernanceScorer: invalid event schema, skipping: {e}")
                continue

            if not _is_grounded(event.source_quote, news_text):
                logger.warning(
                    "GovernanceScorer: dropping ungrounded event type=%r "
                    "(source_quote not found in news_text)",
                    event.event_type,
                )
                continue

            score -= _SEVERITY_DEDUCTIONS[event.severity]
            flags.append({
                "flag_type": "governance",
                "severity": event.severity,
                # The published claim IS the grounded text, not the model's free-form
                # gloss of it -- only source_quote passed the grounding check above,
                # so it's the only text safe to publish as the accusation about a
                # named company (Phase 39 / C-1). event.description is kept as
                # secondary, clearly-separated context, never the primary claim.
                "description": event.source_quote,
                "ai_summary": event.description,
                "period": parse_event_date(event.event_date_approx),
                "event_date": parse_event_date(event.event_date_approx),
                "source_quote": event.source_quote,
            })

        score = max(0.0, min(100.0, score))
        return score, flags, provenance_record

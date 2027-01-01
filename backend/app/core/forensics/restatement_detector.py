"""Restatement Detector (Phase 35).

Compares every value SEC EDGAR has on record for the same (concept, period)
against each other, looking for a figure that changed between filings. Does
NOT fit BaseForensicModule -- that interface analyzes one List[FinancialData]
time series; this compares multiple filed values for the same period against
each other. Flag-only per the 2026-06-21 owner decision (MASTER_IMPLEMENTATION_
PLAN.md Phase 35) -- no score, no fraud_scorer.py weight, just RedFlagData.

The five-year window is relative to the most recent period in the input.
Screening focuses on current reporting, where decade-old amendments, often
from adopting new accounting standards, would drown out the signal.

Two tiers, because magnitude alone cannot separate fraud-relevant restatements
from benign reclassifications (confirmed against real data during scoping --
MSFT's likely 2017 tax-adjustment and JPM's likely cash-flow reclassification
are both large, neither is a known fraud case):

  Tier 1 (high confidence): the revising filing is a formal SEC amendment
  (form_type ending "/A" -- 10-K/A, 10-Q/A). This is SEC's own mechanism for
  "I am correcting a previously filed report," a real regulatory action.
  Flagged at 0.5% divergence or more, with severity scaling with size.

  Tier 2 (lower confidence): no amendment filing, but the first-ever-filed
  value and the most-recent-filed value diverge by more than
  TIER2_DIVERGENCE_THRESHOLD. Only fires when Tier 1 didn't already explain
  the period (avoids a redundant second flag for the same underlying event).

Deduplication is structural, not a separate step: each (concept, period_start,
period_end) group produces at most one flag, regardless of how many later
filings echo an already-corrected value forward as a comparative figure.
"""
from calendar import monthrange
from datetime import date

from app.core.forensics.base import RedFlagData
from app.models.edgar_fact import EdgarFinancialFact
from app.services.sec_edgar import filing_url

RESTATEMENT_LOOKBACK_YEARS = 5
TIER1_MIN_DIVERGENCE = 0.005

# Below this, divergence is noise (rounding, presentation) per real data
# reviewed during Phase 35 scoping -- TSLA's revenue figures showed
# 0.001-0.01% drift that's clearly just rounding-to-the-nearest-million in
# later comparative tables, not a restatement.
TIER2_DIVERGENCE_THRESHOLD = 0.10

_CONCEPT_LABELS = {
    "revenue": "Revenue",
    "net_income": "Net income",
    "total_assets": "Total assets",
    "operating_cf": "Operating cash flow",
    "operating_cash_flow": "Operating cash flow",
    "accounts_recv": "Accounts receivable",
    "accounts_receivable": "Accounts receivable",
    "total_debt": "Total debt",
    "total_debt_approx": "Total debt",
}


_ESTIMATE_NOTE = "Estimate: long-term debt lines added together. It is not one reported figure."


def _filing_change(concept: str, period_end: str, original, later, cik, *, formal: bool) -> dict:
    def side(fact):
        return {
            "value": fact.value,
            "form": fact.form_type,
            "filed": fact.filed_date,
            "url": filing_url(cik, fact.accession_number),
        }

    estimated = concept == "total_debt_approx"
    return {
        "metric": _concept_label(concept),
        "period_end": period_end,
        "currency": "USD",
        "estimated": estimated,
        "note": _ESTIMATE_NOTE if estimated else None,
        "change_pct": (
            round((later.value - original.value) / abs(original.value) * 100, 1) if original.value else None
        ),
        "original": side(original),
        "later": side(later),
        "formal_amendment": formal,
    }


def detect_restatements(facts: list[EdgarFinancialFact], cik: str | None = None) -> list[RedFlagData]:
    if not facts:
        return []
    latest = date.fromisoformat(max(f.period_end for f in facts))
    cutoff_year = latest.year - RESTATEMENT_LOOKBACK_YEARS
    cutoff = latest.replace(year=cutoff_year, day=min(latest.day, monthrange(cutoff_year, latest.month)[1])).isoformat()
    groups: dict[tuple[str, str | None, str], list[EdgarFinancialFact]] = {}
    for f in facts:
        if f.period_end < cutoff:
            continue
        key = (f.concept, f.period_start, f.period_end)
        groups.setdefault(key, []).append(f)

    flags = []
    for (concept, _, period_end), rows in groups.items():
        if len({r.value for r in rows}) < 2:
            continue  # value never changed across filings -- nothing to detect

        ordered = sorted(rows, key=lambda r: (r.filed_date, r.accession_number))

        flag, has_amendment = _find_tier1_amendment(ordered, concept, period_end, cik)
        if not has_amendment:
            flag = _check_tier2_drift(ordered, concept, period_end, cik)
        if flag is not None:
            flags.append(flag)

    return flags


def _find_tier1_amendment(
    ordered: list[EdgarFinancialFact], concept: str, period_end: str, cik: str | None,
) -> tuple[RedFlagData | None, bool]:
    has_amendment = False
    for prev, curr in zip(ordered, ordered[1:]):
        if curr.value != prev.value and curr.form_type.endswith("/A"):
            has_amendment = True
            pct = _relative_divergence(prev.value, curr.value)
            if pct < TIER1_MIN_DIVERGENCE:
                continue
            return RedFlagData(
                flag_type="restatement",
                severity=_tier1_severity(pct),
                description=(
                    f"{_concept_label(concept)} for the period ending {_format_date(period_end)} was amended: "
                    f"{_format_filing(prev)}; {_format_filing(curr)} "
                    f"({pct:.1%} change)."
                ),
                period=period_end,
                change=_filing_change(concept, period_end, prev, curr, cik, formal=True),
            ), True
    return None, has_amendment


def _check_tier2_drift(
    ordered: list[EdgarFinancialFact], concept: str, period_end: str, cik: str | None,
) -> RedFlagData | None:
    first, last = ordered[0], ordered[-1]
    if first.value == last.value:
        return None
    pct = _relative_divergence(first.value, last.value)
    if pct < TIER2_DIVERGENCE_THRESHOLD:
        return None
    return RedFlagData(
        flag_type="filing_difference",
        severity="high" if pct >= 0.30 else "moderate",
        description=(
            f"{_concept_label(concept)} for the period ending {_format_date(period_end)} was reported differently "
            f"in a later filing, with no formal amendment on record: "
            f"{_format_filing(first)}, {_format_filing(last)} ({pct:.1%} change). "
            f"May reflect a routine reclassification rather than a restatement -- treat "
            f"with more caution than a formally amended filing."
        ),
        period=period_end,
        change=_filing_change(concept, period_end, first, last, cik, formal=False),
    )


def _concept_label(concept: str) -> str:
    return _CONCEPT_LABELS.get(concept, concept.replace("_", " ").capitalize())


def _format_date(value: str) -> str:
    parsed = date.fromisoformat(value)
    return f"{parsed:%b} {parsed.day}, {parsed.year}"


def _format_money(value: float) -> str:
    sign = "-" if value < 0 else ""
    amount = abs(value)
    for scale, suffix, decimals in ((1e9, "B", 2), (1e6, "M", 1), (1e3, "K", 1)):
        if amount >= scale:
            return f"{sign}${amount / scale:.{decimals}f}{suffix}"
    return f"{sign}${amount:.0f}"


def _format_filing(fact: EdgarFinancialFact) -> str:
    return f"{fact.form_type} (filed {_format_date(fact.filed_date)}) reported {_format_money(fact.value)}"


def _relative_divergence(a: float, b: float) -> float:
    if a == 0:
        return float("inf") if b != 0 else 0.0
    return abs(b - a) / abs(a)


def _tier1_severity(pct: float) -> str:
    if pct >= 0.30:
        return "severe"
    if pct >= 0.05:
        return "high"
    return "moderate"

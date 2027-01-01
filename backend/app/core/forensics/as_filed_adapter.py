"""Adapts raw SEC EDGAR concept histories (as fetched by sec_edgar.py) into
FinancialData-shaped period rows using the AS-ORIGINALLY-FILED value for
each (concept, period) -- the earliest filed_date on record -- rather than
the latest/restated value. This is what lets the existing forensic modules
run on point-in-time data instead of yfinance's restated figures
(Phase 42 / C-2 / STRAT-1).

Restricted to annual filings (10-K / 10-K/A) and to real fiscal years. A 10-K
also carries quarterly figures and comparative balance-sheet dates; those are
not years and must not be counted or compared as if they were.
"""
from datetime import date

from app.core.forensics.forensics_runner import ForensicsRunner
from app.core.scoring.fraud_scorer import BASE_WEIGHTS
from app.models.financial_data import FinancialData

# histories' raw entry keys (sec_edgar.py: extract_concept_history) are
# {start, end, val, accn, form, filed} -- NOT the same names as the
# persisted EdgarFinancialFact columns.
CONCEPT_TO_FIELD = {
    "revenue": "revenue",
    "net_income": "net_income",
    "operating_cf": "operating_cf",
    "total_assets": "total_assets",
    "accounts_recv": "accounts_recv",
    "total_debt_approx": "total_debt",
}
# Measured over a span of time (the rest are balances on one date).
FLOW_CONCEPTS = ("revenue", "net_income", "operating_cf")
# 52/53-week and calendar fiscal years.
MIN_YEAR_DAYS, MAX_YEAR_DAYS = 350, 380


def _is_annual_filing(form: str) -> bool:
    return form.startswith("10-K")


def _is_full_year(entry: dict) -> bool:
    if not entry.get("start"):
        return False
    days = (date.fromisoformat(entry["end"]) - date.fromisoformat(entry["start"])).days
    return MIN_YEAR_DAYS <= days <= MAX_YEAR_DAYS


def annual_entries(histories: dict[str, list[dict]]) -> dict[tuple[str, str], dict]:
    """The as-originally-filed entry for each (concept, fiscal year end)."""
    annual = {
        concept: [e for e in entries if _is_annual_filing(e["form"])]
        for concept, entries in histories.items()
        if concept in CONCEPT_TO_FIELD
    }
    year_ends = {
        e["end"] for concept in FLOW_CONCEPTS for e in annual.get(concept, []) if _is_full_year(e)
    }
    earliest: dict[tuple[str, str], dict] = {}
    for concept, entries in annual.items():
        for e in entries:
            if e["end"] not in year_ends or (concept in FLOW_CONCEPTS and not _is_full_year(e)):
                continue
            key = (concept, e["end"])
            current = earliest.get(key)
            if current is None or e["filed"] < current["filed"]:
                earliest[key] = e
    return earliest


def build_as_filed_periods(histories: dict[str, list[dict]]) -> list[dict]:
    """Returns one dict per fiscal year, each shaped like FinancialData's
    fields. A field with no EDGAR coverage for that year stays None -- never
    backfilled to 0 (this codebase's "absence is not neutral" rule).
    gross_margin and free_cf are always None: EDGAR's currently-fetched
    concepts don't include cost-of-revenue, so gross margin can't be computed.
    """
    earliest = annual_entries(histories)
    rows = []
    for period_end in sorted({end for (_, end) in earliest}):
        row = {
            "period": period_end,
            "period_type": "annual",
            "free_cf": None,
            "gross_margin": None,
        }
        for concept, field in CONCEPT_TO_FIELD.items():
            entry = earliest.get((concept, period_end))
            row[field] = entry["val"] if entry else None
        rows.append(row)
    return rows


def usable_scores(results: dict) -> dict[str, float]:
    """Module scores from a forensics run, omitting anything with no input."""
    scores = {name: results[name].score for name in ("cashflow", "earnings", "debt") if results[name].usable}
    parts = [results[name].score for name in ("revenue", "debt") if results[name].usable]
    if parts:
        scores["financial"] = sum(parts) / len(parts)
    return scores


def like_for_like(current: list[FinancialData], as_filed: list[dict]) -> tuple[dict | None, str]:
    """The same checks, weights and fiscal years on both sides (audit #14).

    yfinance periods are labelled by year only, so years are matched on the
    year of the period end. A figure missing on either side is removed from
    both. Gross margin is not in the SEC data, so earnings is left out.
    """
    if not current:
        return None, "Not computed. Current financial data was not available for this run."
    current_by_year = {str(row.period)[:4]: row for row in current}
    filed_by_year = {row["period"][:4]: row for row in sorted(as_filed, key=lambda r: r["period"])}
    years = sorted(set(current_by_year) & set(filed_by_year))
    if len(years) < 2:
        return None, "Not computed. Fewer than two fiscal years appear in both sources."

    sides: tuple[list, list] = ([], [])
    for year in years:
        values: tuple[dict, dict] = ({}, {})
        for field in CONCEPT_TO_FIELD.values():
            filed_value = filed_by_year[year].get(field)
            current_value = getattr(current_by_year[year], field)
            if filed_value is not None and current_value is not None:
                values[0][field], values[1][field] = filed_value, current_value
        for side, fields in zip(sides, values):
            side.append(FinancialData(period=year, period_type="annual", **fields))

    results = [ForensicsRunner().run_forensics(side) for side in sides]
    parts = [n for n in ("revenue", "debt") if all(r[n].usable for r in results)]
    modules = (["financial"] if parts else []) + (["cashflow"] if all(r["cashflow"].usable for r in results) else [])
    if not modules:
        return None, "Not computed. No check could be run on the shared fiscal years."

    totals = []
    for result in results:
        scores = {"cashflow": result["cashflow"].score}
        if parts:
            scores["financial"] = sum(result[n].score for n in parts) / len(parts)
        weight = sum(BASE_WEIGHTS[m] for m in modules)
        totals.append(round(sum(BASE_WEIGHTS[m] * scores[m] for m in modules) / weight, 1))

    return {
        "as_filed": totals[0],
        "current": totals[1],
        "modules": modules,
        "as_filed_periods": [filed_by_year[y]["period"] for y in years],
        "current_periods": years,
    }, (
        f"Same checks and same fiscal years ({', '.join(years)}) on both sides. "
        "Earnings Quality is left out because the SEC data used here has no gross margin."
    )

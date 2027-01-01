"""The report, composed by code from stored analysis fields (audit #1-#8).

Every sentence comes from a recorded value. External text (names, headlines,
quotes) is escaped, and only http(s) links are written.
"""
import re
from typing import Any

from app.core.reporting.flags import present_flag, safe_url
from app.core.scoring.assessment import Assessment, details_dict, format_date, iso_date
from app.schemas.analysis import RedFlagResponse

_MARKDOWN_SPECIAL = re.compile(r"([\\`*_\[\]<>#|~&])")
_STATUS_TEXT = {
    "measured": "Measured",
    "substituted": "Substituted with 50",
    "unavailable": "Not available",
    "not_recorded": "Inputs not recorded",
}


def _esc(value: Any) -> str:
    return _MARKDOWN_SPECIAL.sub(r"\\\1", " ".join(str(value).split()))


def _link(text: str, url: Any) -> str:
    url = safe_url(url)
    if not url:
        return ""
    for raw, encoded in ((" ", "%20"), ("(", "%28"), (")", "%29"), ("<", "%3C"), (">", "%3E")):
        url = url.replace(raw, encoded)
    return f"[{text}]({url})"


def _date(value: Any) -> str:
    parsed = iso_date(value)
    if parsed:
        return format_date(parsed)
    return _esc(value) if value else "not recorded"


def _num(value: Any) -> str:
    return f"{value:.1f}" if isinstance(value, (int, float)) else "Not available"


def _count(number: int, word: str) -> str:
    return f"{number:,} {word}{'' if number == 1 else 's'}"


def _dict(value: Any) -> dict:
    return value if isinstance(value, dict) else {}


def _points(details: dict, section: str, key: str) -> list[dict]:
    value = _dict(details.get(section)).get(key)
    return [p for p in value if isinstance(p, dict)] if isinstance(value, list) else []


def _latest(details: dict, section: str, key: str, field: str) -> tuple[str, float] | None:
    points = [p for p in _points(details, section, key) if isinstance(p.get(field), (int, float))]
    if not points:
        return None
    point = max(points, key=lambda p: str(p.get("period")))
    return _esc(point.get("period")), point[field]


def _flag_lines(flag: RedFlagResponse) -> list[str]:
    severity = _esc(flag.severity)
    if flag.filing_change:
        change = flag.filing_change
        lines = [
            f"- **{flag.label}** ({severity}): {_esc(change.metric)}, period ending {_date(change.period_end)}."
        ]
        for name, side in (("Original value", change.original), ("Later value", change.later)):
            link = _link("Open filing", side.url) or "Filing link not available."
            lines.append(
                f"  - {name}: {change.currency} {side.value:,.0f} "
                f"({_esc(side.form)}, filed {_date(side.filed)}). {link}"
            )
        if change.change_pct is not None:
            lines.append(f"  - Change: {change.change_pct:+.1f}%.")
        lines.append(
            "  - The later filing is a formal amendment."
            if change.formal_amendment else
            "  - No formal amendment is on record. This may be a routine reclassification."
        )
        if change.note:
            lines.append(f"  - {_esc(change.note)}")
        return lines

    if flag.verification == "unverified":
        source = flag.news_source
        head = f"- **{flag.label}** ({severity}, unverified): \"{_esc(source.quote if source else flag.description)}\""
        if not source:
            return [head, "  - No publisher, link or date was recorded for this item."]
        published = f"published {_date(source.published_at)}" if source.published_at else "publication date not recorded"
        link = _link("Open source", source.url) or "Source link not recorded."
        event = _date(source.event_date) if source.event_date else "not stated"
        return [
            head,
            f"  - Publisher: {_esc(source.publisher) if source.publisher else 'not recorded'}, {published}. {link}",
            f"  - Event date: {event}. First seen by SentinelIQ: {_date(source.first_observed)}.",
        ]

    description = flag.description.split(" May reflect a routine")[0]
    period = f" Period: {_date(flag.period)}." if flag.period else " Period not recorded."
    end = "" if description.endswith(".") else "."
    return [f"- **{flag.label}** ({severity}): {_esc(description)}{end}{period}"]


def _financial_checks(details: dict, assessment: Assessment, as_of: str) -> list[str]:
    modules = {m.id: m for m in assessment.modules}
    lines = []
    shown = [
        modules[i] for i in ("financial", "cashflow", "earnings")
        if modules[i].score is not None and modules[i].status in ("measured", "not_recorded")
    ]
    for module in shown:
        lines.append(f"- {module.label}: {_num(module.score)} out of 100.")

    ids = {m.id for m in shown}
    if "financial" in ids:
        if point := _latest(details, "revenue", "divergences", "divergence"):
            lines.append(f"- Revenue growth minus operating cash flow growth, {point[0]}: {point[1] * 100:+.1f} points.")
        if point := _latest(details, "debt", "debt_metrics", "debt_to_revenue"):
            lines.append(f"- Debt to revenue, {point[0]}: {point[1]:.2f}.")
    if "cashflow" in ids:
        if point := _latest(details, "cashflow", "accrual_ratios", "accrual_ratio"):
            lines.append(f"- Accrual ratio, {point[0]}: {point[1]:.3f}.")
    if "earnings" in ids:
        if point := _latest(details, "earnings", "margins", "gross_margin"):
            lines.append(f"- Gross margin, {point[0]}: {point[1] * 100:.1f}%.")
        for step in _points(details, "earnings", "steps"):
            if step.get("deduction"):
                lines.append(
                    f"- Earnings deduction, {_esc(step.get('period'))}: {step['deduction']} points. "
                    f"{_esc(step.get('reason', ''))}"
                )
        earnings = _dict(details.get("earnings"))
        if earnings.get("variability_deduction"):
            lines.append(
                f"- Earnings deduction for uneven net income growth: {earnings['variability_deduction']} points."
            )

    if not shown:
        lines.append("Financial reporting quality could not be assessed.")
        if details.get("financial_data_status"):
            lines.append(f"At the time of this run ({as_of}), the financial data provider did not return data.")

    as_filed = _dict(details.get("as_filed"))
    filed_scores = _dict(as_filed.get("scores"))
    if not shown and filed_scores:
        names = (("financial", "Revenue and debt"), ("cashflow", "Cash flow"), ("debt", "Debt"))
        # Older runs could store a neutral 50 for missing data, so leave those out.
        values = [
            f"{label} {_num(filed_scores[key])}" for key, label in names
            if isinstance(filed_scores.get(key), (int, float))
            and (assessment.formula_version == 2 or filed_scores[key] != 50)
        ]
        if values:
            lines.append(
                f"Secondary results from originally filed SEC figures: {', '.join(values)}. "
                "They do not enter the headline score."
            )

    aggregate = _dict(as_filed.get("aggregate"))
    if aggregate:
        years = ", ".join(_esc(y) for y in aggregate.get("current_periods", []))
        lines.append(
            f"- Same checks on the same fiscal years ({years}): originally filed figures "
            f"{_num(aggregate.get('as_filed'))}, current figures {_num(aggregate.get('current'))}."
        )

    check = _dict(details.get("restatement_check"))
    if check.get("coverage"):
        filings = check.get("unique_filings")
        source = f" from {_count(filings, 'filing')}" if filings is not None else ""
        lines.append(f"- SEC filing data: {_count(check.get('facts_checked', 0), 'reported value')}{source} compared.")
    elif "coverage" in check:
        lines.append(f"At the time of this run ({as_of}), SEC filing data was not available.")
    return lines


def _governance_news(details: dict, assessment: Assessment, flag_count: int, as_of: str) -> list[str]:
    module = next(m for m in assessment.modules if m.id == "governance")
    if module.status == "unavailable":
        return [f"At the time of this run ({as_of}), the governance news check had no usable text or did not complete."]
    if module.status == "substituted":
        return [
            f"At the time of this run ({as_of}), the governance news check did not complete. "
            "This older score included a neutral 50."
        ]
    if module.item_count is None:
        scanned = "The number of headlines scanned was not recorded."
    else:
        newest = f" (newest {_date(module.latest_source_date)})" if module.latest_source_date else ""
        scanned = f"SentinelIQ scanned {_count(module.item_count, 'headline')}{newest}."
    raised = (
        f"It raised {_count(flag_count, 'governance item')}, listed above as unverified."
        if flag_count else
        "It raised no governance items. This only describes the headlines monitored."
    )
    return [f"{scanned} {raised}"]


def _narrative(details: dict, assessment: Assessment, as_of: str) -> list[str]:
    module = next(m for m in assessment.modules if m.id == "narrative")
    narrative = _dict(details.get("narrative"))
    filings = narrative.get("source", "news_headlines") == "edgar_mdna"
    lines = [f"## {module.label.replace(' (experimental)', '').capitalize()} (experimental)", ""]
    if module.score is None or module.status == "substituted":
        lines.append(f"At the time of this run ({as_of}), there were not enough statements to compare.")
        return lines
    lines.append(f"Score {_num(module.score)} out of 100. It does not count toward the Corporate Integrity Score.")
    documents = []
    for snapshot in _points(details, "narrative", "snapshots"):
        period = iso_date(snapshot.get("period"))
        when = format_date(period) if period else None
        if filings:
            source = _esc(snapshot.get("source") or "SEC filing MD&A")
            documents.append(f"- {source}, period ending {when or 'not recorded'}.")
        else:
            documents.append(f"- News headline, {f'dated {when}' if when else 'undated'}.")
    if documents:
        lines += ["", "Compared:", "", *documents]
    else:
        lines.append("The compared documents were not recorded.")
    shifts = _points(details, "narrative", "tone_shifts")
    if shifts:
        lines += ["", *[f"- {_esc(s.get('description', ''))}." for s in shifts]]
    return lines


def _news_sentiment(assessment: Assessment, as_of: str) -> list[str]:
    module = next(m for m in assessment.modules if m.id == "news")
    if module.status == "unavailable":
        return [f"At the time of this run ({as_of}), no usable headlines were found. News sentiment was left out."]
    if module.status == "substituted":
        return [f"At the time of this run ({as_of}), no usable input was found. A neutral 50 was included."]
    detail = f" {module.detail}" if module.detail else ""
    return [
        f"Score {_num(module.score)} out of 100, where 50 is neutral. "
        f"It carries {module.effective_weight * 100:.1f}% of this score.{detail}"
    ]


def _conclusion(analysis: Any, assessment: Assessment, flags: list[RedFlagResponse], as_of: str) -> list[str]:
    evidence = [f"- {assessment.measured_count} of 5 checks have recorded, measured input."]
    evidence.append(
        f"- {_count(len(flags), 'flag')} raised." if flags else "- No flags were raised by the checks that ran."
    )
    for warning in assessment.component_warnings:
        evidence.append(f"- {warning.label} is weak at {_num(warning.score)}, although the overall score is higher.")

    uncertainty = []
    missing = [m.label for m in assessment.modules[:5] if m.status in ("unavailable", "substituted")]
    if missing:
        uncertainty.append(f"- No usable input for: {', '.join(missing)}.")
    unrecorded = [m.label for m in assessment.modules[:5] if m.status == "not_recorded"]
    if unrecorded:
        uncertainty.append(f"- Inputs were not recorded for: {', '.join(unrecorded)}.")
    if any(f.verification == "unverified" for f in flags):
        uncertainty.append("- News items are unverified.")
    uncertainty.append("- The narrative comparison is experimental and carries no weight.")
    uncertainty.append(f"- The data reflects what was available on {as_of}.")

    steps = []
    if not assessment.financials_assessed:
        steps.append("- Read the audited annual statements for revenue, cash flow and debt.")
    if any(f.verification == "filing" for f in flags):
        steps.append("- Compare the original and later filings for each difference.")
    if any(f.verification == "computed" for f in flags):
        steps.append("- Check each financial flag against the notes in the annual report.")
    if any(f.verification == "unverified" for f in flags):
        steps.append("- Check each news item against its original source.")
    steps.append("- Run a new analysis for current data.")
    return [
        f"Confidence: {assessment.confidence}.", "",
        "### Evidence", "", *evidence, "",
        "### Uncertainty", "", *uncertainty, "",
        "### Next investigation steps", "", *steps,
    ]


def compose_report(company: Any, analysis: Any, flags: list, assessment: Assessment) -> str:
    details = details_dict(analysis.module_details)
    as_of = format_date(analysis.run_at) if analysis.run_at else "an unrecorded date"
    flags = [present_flag(f, details, analysis.run_at) for f in flags]
    name = _esc(company.name or company.ticker)
    ticker = _esc(company.ticker)
    title = ticker if name == ticker else f"{name} ({ticker})"

    lines: list[str] = []

    def section(heading: str, body: list[str]) -> None:
        lines.extend([heading, "", *body, ""])

    if assessment.limited:
        warning = [f"**Limited Data.** {assessment.reason} The normal risk band is withheld."]
        if not assessment.financials_assessed:
            warning += ["", "Financial reporting quality could not be assessed."]
        section("## Coverage warning", warning)

    if analysis.integrity_score is None:
        summary = [f"As of {as_of}, no Corporate Integrity Score could be computed for {title}."]
    else:
        summary = [
            f"As of {as_of}, the Corporate Integrity Score for {title} is "
            f"{_num(analysis.integrity_score)} out of 100. Higher scores mean fewer warning signs."
        ]
    summary += [
        "",
        f"Verdict: **{assessment.verdict}**. Confidence: {assessment.confidence}. "
        f"{assessment.populated_count} of 5 checks have a score; {assessment.measured_count} of 5 were measured.",
    ]
    if assessment.formula_version == 1:
        summary += ["", "This run used an older method that could include a neutral 50 where data was missing."]
    for warning_item in assessment.component_warnings:
        summary += ["", f"**Weak component:** {warning_item.label} is {_num(warning_item.score)} out of 100."]
    section("## Summary", summary)

    table = ["| Check | Result | Status | Effective weight | Detail |", "| --- | --- | --- | --- | --- |"]
    for module in assessment.modules:
        table.append(
            f"| {module.label} | {_num(module.score)} | {_STATUS_TEXT[module.status]} | "
            f"{module.effective_weight * 100:.1f}% | {_esc(module.detail)} |"
        )
    section("## What was measured", table)

    flag_lines = [line for flag in flags for line in _flag_lines(flag)]
    section("## Flags and evidence", flag_lines or [
        "No flags were raised by the checks that ran. This does not show that there are no problems."
    ])
    section("## Financial checks", _financial_checks(details, assessment, as_of))
    governance_count = sum(1 for f in flags if f.flag_type == "governance")
    section("## Governance news", _governance_news(details, assessment, governance_count, as_of))
    lines.extend([*_narrative(details, assessment, as_of), ""])
    section("## News sentiment", _news_sentiment(assessment, as_of))
    section("## Conclusion", _conclusion(analysis, assessment, flags, as_of))
    return "\n".join(lines).rstrip() + "\n"

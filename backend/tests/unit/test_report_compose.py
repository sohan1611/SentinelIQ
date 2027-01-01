"""The composed report (audit #1-#8, #17-#21): every sentence from stored fields."""
import re
import uuid
from datetime import datetime
from unittest.mock import AsyncMock, MagicMock

from app.api.v1.routes.report import get_report
from app.core.reporting.compose import compose_report
from app.core.reporting.flags import present_flag
from app.core.scoring.assessment import assess
from app.models.analysis_result import AnalysisResult
from app.models.company import Company
from app.models.red_flag import RedFlag


def _company(name="The Coca-Cola Company", ticker="KO"):
    return Company(id=uuid.uuid4(), name=name, ticker=ticker)


def _analysis(integrity, module_details, **scores):
    return AnalysisResult(
        id=uuid.uuid4(), company_id=uuid.uuid4(), run_at=datetime(2026, 8, 4), status="complete",
        integrity_score=integrity, module_details=module_details,
        **{f"{k}_score": v for k, v in scores.items()},
    )


def _flag(flag_type, description, severity="high", period=None):
    return RedFlag(id=uuid.uuid4(), flag_type=flag_type, severity=severity, description=description, period=period)


def _report(analysis, flags=(), company=None):
    return compose_report(company or _company(), analysis, list(flags), assess(analysis))


def _ko():
    return _analysis(
        79.9,
        {
            "financial_data_status": "unavailable",
            "governance": {"low_confidence": False},
            "narrative": {
                "source": "edgar_mdna", "statements_used": 3,
                "snapshots": [
                    {"period": "2025-12-31", "source": "SEC 10-K MD&A"},
                    {"period": "2026-04-03", "source": "SEC 10-Q MD&A"},
                ],
            },
            "restatement_check": {"coverage": True, "facts_checked": 908},
            "as_filed": {"coverage": True, "scores": {"financial": 53.0, "cashflow": 98.0, "debt": 60.0}},
        },
        governance=100.0, news=50.0, narrative=60.0,
    )


def test_limited_report_leads_with_coverage_and_claims_nothing_unmeasured():
    report = _report(_ko())

    assert report.startswith("## Coverage warning\n")
    assert "Limited Data" in report and "Low Risk" not in report
    assert "Financial reporting quality could not be assessed." in report
    for word in ("sound", "board", "compensation", "control", "recent", "strong risk"):
        assert word not in report.lower(), word
    assert not re.search(r"\b(buy|sell|hold|positioning|maintain)\b", report, re.IGNORECASE)
    assert report.count("## Conclusion") == 1
    assert "As of 4 Aug 2026" in report
    assert "At the time of this run (4 Aug 2026), the financial data provider did not return data." in report
    assert "Revenue and debt 53.0, Cash flow 98.0, Debt 60.0" in report  # audit #13


def test_narrative_and_news_are_never_swapped_and_filings_are_not_called_news():
    report = _report(_ko())

    narrative = report.split("## Filing narrative (experimental)")[1].split("## News sentiment")[0]
    news = report.split("## News sentiment")[1].split("## Conclusion")[0]
    assert "Score 60.0" in narrative and "period ending 3 Apr 2026" in narrative
    assert "news" not in narrative.lower() and "headline" not in narrative.lower()
    assert "Score 50.0" in news and "Score 60.0" not in news


def test_headline_narrative_is_labelled_as_headlines():
    analysis = _analysis(
        70.0,
        {"narrative": {"source": "news_headlines", "snapshots": [{"period": "item-01", "source": "News"}]}},
        narrative=60.0,
    )

    assert "## Headline narrative (experimental)" in _report(analysis)
    assert "News headline, undated." in _report(analysis)


def test_clean_governance_scan_only_describes_coverage():
    analysis = _analysis(
        100.0,
        {"formula_version": 2, "inputs": {"governance": {"status": "measured", "item_count": 12,
                                                         "latest_date": "2026-07-30"}}},
        governance=100.0,
    )

    assert (
        "SentinelIQ scanned 12 headlines (newest 30 Jul 2026). It raised no governance items. "
        "This only describes the headlines monitored."
    ) in _report(analysis)


def test_filing_difference_is_never_called_a_restatement():
    old = _flag(
        "restatement",
        "net_income for the period ending Sep 24, 2016 was reported differently in a later filing, with no formal "
        "amendment on record: 10-K reported $1.00B, 8-K reported $1.20B (20.0% change). May reflect a routine "
        "reclassification rather than a restatement -- treat with more caution than a formally amended filing.",
        period="2016-09-24",
    )
    new = _flag("filing_difference", "Total debt differs", period="2012-09-29")
    change = {
        "description": "Total debt differs", "metric": "Total debt", "period_end": "2012-09-29",
        "currency": "USD", "estimated": True, "note": "Estimate: long-term debt lines added together.",
        "change_pct": 20.0, "formal_amendment": False,
        "original": {"value": 1000000000.0, "form": "10-K", "filed": "2012-10-31",
                     "url": "https://www.sec.gov/Archives/edgar/data/320193/x/y-index.htm"},
        "later": {"value": 1200000000.0, "form": "8-K", "filed": "2013-01-01", "url": None},
    }
    analysis = _analysis(70.0, {"restatement_check": {"coverage": True, "changes": [change]}}, news=70.0)

    report = _report(analysis, [old, new])

    assert "restat" not in report.lower()
    assert report.count("**Reported difference**") == 2
    assert "Net income for the period" in report
    assert "USD 1,000,000,000" in report and "USD 1,200,000,000" in report
    assert "[Open filing](https://www.sec.gov/Archives/edgar/data/320193/x/y-index.htm)" in report
    presented = present_flag(old, analysis.module_details)
    assert (presented.flag_type, presented.label, presented.verification) == (
        "filing_difference", "Reported difference", "filing",
    )
    assert presented.description.startswith("Net income ")
    assert present_flag(new, analysis.module_details).filing_change.estimated is True


def test_old_governance_flag_has_no_invented_source_or_date():
    quote = "Microsoft faces a new SEC inquiry over its accounting"
    analysis = _analysis(65.0, {"governance": {"flags": [
        {"description": quote, "source_quote": quote, "period": "Not specified"},
    ]}}, governance=75.0)
    flag = _flag("governance", quote, period="Not specified")

    presented = present_flag(flag, analysis.module_details, analysis.run_at)
    report = _report(analysis, [flag])

    assert presented.period is None
    assert presented.news_source.model_dump() == {
        "quote": quote, "publisher": None, "url": None, "published_at": None, "event_date": None,
        "first_observed": "2026-08-04", "ai_summary": None,
    }
    assert "unverified" in report
    assert "publication date not recorded" in report and "Event date: not stated." in report


def test_hostile_external_text_is_escaped_and_only_http_links_are_written():
    quote = "<script>alert(1)</script> [click](javascript:alert(1)) | **bold** <img src=x>"
    analysis = _analysis(70.0, {"governance": {"flags": [{
        "description": quote, "source_quote": quote, "url": "javascript:alert(2)", "publisher": "<b>Wire</b>",
    }]}}, governance=65.0)

    report = _report(
        analysis, [_flag("governance", quote)],
        company=_company("Evil <iframe>\n## Conclusion [x](data:text/html,hi)", "EVL"),
    )

    unescaped = re.sub(r"\\.", "", report)
    for fragment in ("<script", "<img", "<iframe", "<b>", "](javascript", "](data", "**bold**"):
        assert fragment not in unescaped, fragment
    assert report.count("\n## Conclusion\n") == 1
    assert "javascript:alert(2)" not in report


async def test_report_route_composes_and_never_serves_stored_text():
    company, analysis = _company(), _ko()
    report_id = uuid.uuid4()
    result = MagicMock()
    result.first.return_value = (company, analysis, None, report_id)
    db = AsyncMock()
    db.execute = AsyncMock(return_value=result)

    response = await get_report("ko", db=db, current_user=MagicMock())

    assert db.execute.await_count == 1
    assert (response.id, response.analysis_id, response.generated_at) == (report_id, analysis.id, analysis.run_at)
    assert response.content == compose_report(company, analysis, [], assess(analysis))

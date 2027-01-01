"""Unusable inputs are reported as unusable, never as a neutral 50 (audit #9, #15, #17, #18)."""
import calendar
from collections import OrderedDict
from datetime import datetime, timedelta, timezone
from types import SimpleNamespace
from unittest.mock import AsyncMock

import pytest

from app.core.forensics.earnings_quality import EarningsQualityModule
from app.core.forensics.forensics_runner import ForensicsRunner
from app.core.forensics.as_filed_adapter import usable_scores
from app.core.forensics.restatement_detector import detect_restatements
from app.core.governance import governance_scorer
from app.core.governance.governance_scorer import GovernanceScorer, parse_event_date
from app.services import cache, news_aggregator


@pytest.fixture(autouse=True)
def empty_cache(monkeypatch):
    monkeypatch.setattr(cache, "_cache", OrderedDict())


def _entry(title, days_ago):
    published = datetime.now(timezone.utc) - timedelta(days=days_ago)
    return SimpleNamespace(
        title=title, link="https://news.example/story", source={"title": "Example Wire"},
        published_parsed=published.utctimetuple(),
    )


async def test_extra_feed_is_kept_dated_and_company_specific(monkeypatch):
    urls = []

    def parse(url):
        urls.append(url)
        if "news.google" in url:
            return SimpleNamespace(entries=[_entry("Acme record profit", 3)])
        return SimpleNamespace(entries=[_entry("Acme beats estimates", 1), _entry("Old Acme news", 45)])

    monkeypatch.setattr(news_aggregator.feedparser, "parse", parse)

    result = await news_aggregator.fetch_news_sentiment("Acme", "ACME")

    assert result.count == 2  # the Yahoo item survives, the 45-day-old one does not
    assert result.latest_date == (datetime.now(timezone.utc) - timedelta(days=1)).date().isoformat()
    assert result.score > 50
    assert not any("reuters" in url for url in urls)
    assert await news_aggregator.fetch_news_sentiment("Acme", "ACME") == result  # cached with its metadata
    item = (await news_aggregator.fetch_news_items("Acme", "ACME"))[0]
    assert (item["publisher"], item["url"]) == ("Example Wire", "https://news.example/story")


async def test_no_headlines_is_no_score(monkeypatch):
    monkeypatch.setattr(news_aggregator.feedparser, "parse", lambda url: SimpleNamespace(entries=[]))

    result = await news_aggregator.fetch_news_sentiment("Acme", "ACME")

    assert (result.score, result.count, result.latest_date) == (None, 0, None)


@pytest.mark.parametrize(("news", "events"), [("too short", []), ("x" * 100, None), ("x" * 100, {"a": 1})])
async def test_failed_or_thin_governance_has_no_score(monkeypatch, news, events):
    provenance = {"model_id": "m", "prompt": "p", "raw_response": None}
    monkeypatch.setattr(
        governance_scorer, "generate_json_with_provenance", AsyncMock(return_value=(events, provenance)),
    )

    score, flags, record = await GovernanceScorer().analyze("Acme", news)

    assert (score, flags, record["low_confidence"]) == (None, [], True)


@pytest.mark.parametrize(("value", "expected"), [
    ("2024-01-15", "2024-01-15"), ("August 2026", "2026-08"), ("2025", "2025"), ("Aug 4, 2026", "2026-08-04"),
    ("Not specified", None), ("last week", None), (None, None), ("2999", None),
])
def test_event_date_must_be_real(value, expected):
    assert parse_event_date(value) == expected


def test_nothing_comparable_is_unusable(make_financial_data):
    results = ForensicsRunner().run_forensics([make_financial_data("2025")])

    assert not any(results[name].usable for name in ("revenue", "cashflow", "earnings", "debt") if name != "cashflow")
    assert set(usable_scores(results)) == {"cashflow"}


def test_financial_uses_the_one_usable_part(make_financial_data):
    rows = [make_financial_data(year, operating_cf=None) for year in ("2024", "2025")]
    rows[1].operating_cf = 100.0  # debt can be compared, revenue cannot

    scores = usable_scores(ForensicsRunner().run_forensics(rows))

    assert scores["financial"] == scores["debt"]


def test_earnings_deductions_reproduce_the_score(make_financial_data):
    rows = [
        make_financial_data("2022", gross_margin=0.30, net_income=100.0),
        make_financial_data("2023", gross_margin=0.45, net_income=400.0),
        make_financial_data("2024", gross_margin=0.44, net_income=110.0),
        make_financial_data("2025", gross_margin=0.20, net_income=115.0),
    ]

    result = EarningsQualityModule().analyze(rows)

    steps = result.details["steps"]
    assert [s["period"] for s in steps] == ["2023", "2024", "2025"]
    assert steps[0]["margin_delta"] == pytest.approx(0.15)
    assert steps[0]["net_income_growth"] == pytest.approx(3.0)
    assert result.details["variability_deduction"] == 25
    assert result.score == 100 - sum(s["deduction"] for s in steps) - 25


def test_filing_changes_are_structured_with_sec_links(make_edgar_fact):
    facts = [
        make_edgar_fact("total_debt_approx", "2024-12-31", 100.0, form="10-K",
                        filed="2025-02-01", accn="0000320193-25-000001"),
        make_edgar_fact("total_debt_approx", "2024-12-31", 140.0, form="8-K",
                        filed="2025-06-01", accn="0000320193-25-000002"),
    ]

    flag = detect_restatements(facts, "0000320193")[0]

    assert flag.flag_type == "filing_difference"
    assert flag.change["original"]["url"] == (
        "https://www.sec.gov/Archives/edgar/data/320193/000032019325000001/0000320193-25-000001-index.htm"
    )
    assert (flag.change["change_pct"], flag.change["estimated"], flag.change["formal_amendment"]) == (40.0, True, False)
    assert detect_restatements(facts)[0].change["later"]["url"] is None

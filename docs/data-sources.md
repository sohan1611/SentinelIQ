# Data Sources

This document describes the inputs to SentinelIQ's Corporate Integrity Score and
the separately displayed forensic and narrative signals.

---

## 1. Financial statement data — yfinance

**Source:** [`yfinance`](https://github.com/ranaroussi/yfinance) (`backend/app/services/yahoo_finance.py`),
which scrapes Yahoo Finance's published financial statements.

**What is fetched (annual periods only, `period_type: "annual"`):**

| Field | yfinance source |
|---|---|
| `revenue` | `Total Revenue` / `Operating Revenue` (income statement) |
| `net_income` | `Net Income` / `Net Income Common Stockholders` |
| `operating_cf` | `Operating Cash Flow` / `Total Cash From Operating Activities` |
| `free_cf` | `Free Cash Flow` |
| `total_debt` | `Total Debt` (balance sheet) |
| `total_assets` | `Total Assets` |
| `accounts_recv` | `Accounts Receivable` / `Net Receivables` |
| `gross_margin` | `Gross Profit / Total Revenue` (derived) |

Statements are cached for 12 hours (`company:{ticker}:financials`). Company metadata
(name, sector, exchange) is cached for 24 hours.

### Yahoo Finance's current view

The headline financial scores use the figures Yahoo Finance publishes today,
which may incorporate revisions to earlier periods. Those revisions can change
historical revenue, accrual, and cash-flow patterns. The EDGAR checks below provide
a separate view of what was originally filed.

---

## 2. As-filed verification with SEC EDGAR

The public XBRL company-facts API at `data.sec.gov` supplies histories for selected
US GAAP concepts reported in USD, with each fact's period, filing date, and accession
number. The app sends `SEC_EDGAR_USER_AGENT` with its SEC requests.
[Deployment configuration](deployment.md)

- **Parallel as-filed score.** `as_filed_adapter.py` uses the earliest-filed 10-K
  or 10-K/A values per annual period. Gross margin and free cash flow are unavailable
  in this adapter. The resulting scores, deltas,
  coverage, and period count are stored in `module_details.as_filed`. The headline
  Integrity Score still uses the Yahoo Finance view.
- **Restatement flags.** `restatement_detector.py` groups facts by concept, period
  start, and period end. It considers period ends within five calendar years of
  the latest period end in the data, including the cutoff date.
  - A changed value in a formal amendment (form ending `/A`) flags at **0.5% or more**
    relative to the prior filed value. Severity is moderate below 5%, high from 5%
    to below 30%, and severe from 30%.
  - If the group has no value-changing formal amendment, the earliest and latest
    filed values flag at **10% or more** divergence. Severity is moderate below
    30% and high from 30%. Routine reclassifications can produce this signal.
  - Divergence is `abs(new - prior) / abs(prior)`, with a change from zero treated
    as infinite. Each group produces at most one flag. The description includes the
    metric, period, filing dates, amounts, and percentage change.

Restatement flags carry no score weight. Companies without usable EDGAR XBRL facts
have no comparable as-filed financial evidence. Coverage depends on the filing tags
and fields available for each ticker.

---

## 3. News data — Google News RSS (+ supplementary feeds)

**Source:** [`feedparser`](https://github.com/kurtmckee/feedparser) over public RSS feeds
(`backend/app/services/news_aggregator.py`). No paid news API is used.

| Function | Feeds | Purpose | Cache TTL |
|---|---|---|---|
| `fetch_news_text` | Google News RSS (up to 10 items, queried by company name or ticker) | Headlines sent to the governance prompt | 2 hours for the shared feed |
| `fetch_news_sentiment` | Google News, Yahoo Finance RSS, Reuters Business News | Up to 20 headlines scored with finance-tuned VADER → `news_score` | 2 hours |
| `fetch_news_statements` | Google News RSS | Up to two headlines requested by the narrative fallback | 2 hours |

When news sentiment has no usable headlines, it returns `50.0`.
Governance evaluates reported events from news coverage.

### Narrative input from SEC filings

The analysis worker tries the three most recent SEC 10-K/10-Q filings for
Management's Discussion and Analysis (MD&A). It truncates each usable excerpt to
4,000 characters before sending it to Gemini. Extraction is heuristic and can
return partial excerpts or miss sections.

If EDGAR fails or provides fewer than two usable excerpts, the worker tries Google
News headlines. This covers gaps such as 20-F filers and non-XBRL filers without
usable 10-K/10-Q excerpts. With fewer than two inputs after fallback, narrative
returns `50.0` without calling Gemini. The recorded source is `edgar_mdna`,
`news_headlines`, or `none`. Narrative remains experimental and carries zero weight
in the Integrity Score.

---

## 4. AI analysis — Google Gemini 2.5 Flash

`backend/app/core/ai/gemini_client.py` uses Gemini 2.5 Flash for governance
event extraction, narrative tone analysis, and report generation. Governance and
narrative use `temperature=0` and keep prompts and response metadata in
`module_details.{governance,narrative}.provenance`. Governance skips Gemini when
the trimmed headline text is shorter than 40 characters and returns `50.0` with
`low_confidence`.

Each Gemini attempt has a 30-second timeout. The app's daily budget guard
(`GEMINI_DAILY_BUDGET = 200`) uses a PostgreSQL counter per UTC date. Each allowed
generation can retry on provider rate-limit errors. Once the budget is exhausted,
new generations skip the provider and use the caller's fallback.

---

## 5. What SentinelIQ does NOT use

- **Earnings call or investor-day transcripts**
- **Any paid or real-time financial data provider**
- **Insider trading / Form 4 data**
- **Social media or analyst-estimate data**
- **Alternative data** (satellite imagery, credit card data, web traffic)

---

## 6. Summary

| Data | Source | Point-in-time? | Used for |
|---|---|---|---|
| Financial statements | yfinance (Yahoo Finance) | **No — restated/current view** | Revenue, cash flow, earnings, debt forensics (headline score) |
| As-filed verification | SEC EDGAR XBRL (`data.sec.gov`) | **Yes — where covered** | Restatement flags + parallel as-filed score (not blended into headline score) |
| Management discussion | SEC EDGAR 10-K/10-Q MD&A | Yes, by reporting period | Experimental narrative consistency |
| News headlines | Google News / Yahoo Finance / Reuters RSS | Publication date when supplied | News sentiment, governance events, narrative fallback |
| AI extraction/scoring | Google Gemini 2.5 Flash, `temperature=0` | N/A | Governance events, narrative contradictions |

SentinelIQ presents its output as a screening signal for further research.

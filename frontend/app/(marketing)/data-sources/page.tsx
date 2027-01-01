import type { Metadata } from "next"
import Link from "next/link"

export const metadata: Metadata = {
  title: "Data Sources — SentinelIQ",
  description: "Where SentinelIQ's data comes from, what it means, and what it cannot tell you.",
}

export default function DataSourcesPage() {
  return (
    <div className="w-full bg-canvas min-h-screen">
      <div className="max-w-[720px] mx-auto px-5 md:px-6 py-16 md:py-24">

        <div className="font-sans text-[10px] uppercase tracking-[0.1em] text-text-muted mb-4">
          METHODOLOGY
        </div>
        <h1 className="font-sans text-[28px] md:text-[36px] font-semibold text-text-primary leading-[1.2] mb-3">
          Data Sources
        </h1>
        <p className="font-sans text-[13px] text-text-muted mb-4">
          Where every input to the Corporate Integrity Score comes from, and what that
          implies for the signals it produces. We state limitations plainly — the score
          is only as honest as the data beneath it.
        </p>
        <p className="font-sans text-[13px] text-text-muted mb-12">
          For how the score is calculated from these inputs, see{" "}
          <Link href="/methodology" className="text-[#1C3558] hover:underline">
            Scoring Methodology
          </Link>.
        </p>

        <div className="flex flex-col gap-10 font-sans text-[14px] text-text-primary leading-[1.7]">

          {/* 1 */}
          <section>
            <div className="font-sans text-[10px] uppercase tracking-[0.08em] text-text-secondary mb-3">
              1. FINANCIAL STATEMENTS — YAHOO FINANCE (VIA YFINANCE)
            </div>
            <p className="text-text-secondary mb-4">
              Annual financial statement data is fetched from Yahoo Finance using the
              open-source yfinance library. Fields collected: revenue, net income,
              operating cash flow, free cash flow, total debt, total assets, accounts
              receivable, and gross margin. Data is cached for 12 hours.
            </p>

            <div className="bg-[#FDF2DC] border border-[#C47A14] rounded-[6px] px-4 py-3 mb-4">
              <p className="font-sans text-[13px] font-medium text-[#C47A14] mb-1">
                Critical limitation: restated, not as-filed
              </p>
              <p className="font-sans text-[13px] text-text-secondary">
                Yahoo Finance serves the <em>current, restated</em> view of a company&apos;s
                financial history — not the figures as originally filed with the SEC.
                When a company restates a prior period, Yahoo&apos;s historical series updates
                retroactively. The headline Integrity Score is computed from this restated
                view. (Where SEC EDGAR coverage exists, a separate as-filed score is also
                computed — see the next section.)
              </p>
            </div>

            <p className="text-text-secondary">
              When a company revises prior financial figures, the newer numbers can change
              the revenue, accrual, and cash flow patterns visible in Yahoo Finance data.
              The headline score uses <em>the statements available today</em>.
            </p>
          </section>

          <div className="w-full h-[1px] bg-border" />

          {/* 2 */}
          <section>
            <div className="font-sans text-[10px] uppercase tracking-[0.08em] text-text-secondary mb-3">
              2. AS-FILED VERIFICATION — SEC EDGAR (FREE, KEYLESS)
            </div>
            <p className="text-text-secondary mb-4">
              For companies with usable U.S. SEC XBRL coverage, SentinelIQ reads historical
              filings for selected financial facts through SEC EDGAR&apos;s public API.
              It flags qualifying changes to previously reported figures and computes
              <em>as-filed</em> forensic scores from the earliest filed values for each period.
              A formal amendment is labelled &quot;Amended filing&quot;. A later filing that differs
              without one is labelled &quot;Reported difference&quot; and may be a reclassification.
            </p>

            <div className="bg-[#FDF2DC] border border-[#C47A14] rounded-[6px] px-4 py-3">
              <p className="font-sans text-[13px] font-medium text-[#C47A14] mb-1">
                Separate as-filed coverage
              </p>
              <p className="font-sans text-[13px] text-text-secondary">
                A combined as-filed comparison is shown only when both sides can use the same
                modules, the same weights and the same fiscal years. EDGAR has no gross margin,
                so Earnings Quality is not in it. Governance and news are not in it either. When
                a like-for-like figure can&apos;t be computed, the reason is shown instead. It does
                not change the headline Integrity Score.
              </p>
            </div>
          </section>

          <div className="w-full h-[1px] bg-border" />

          {/* 3 */}
          <section>
            <div className="font-sans text-[10px] uppercase tracking-[0.08em] text-text-secondary mb-3">
              3. NEWS DATA — RSS FEEDS (GOOGLE NEWS, YAHOO FINANCE, REUTERS)
            </div>
            <p className="text-text-secondary mb-4">
              News data is fetched from public RSS feeds using the open-source feedparser
              library — no paid news API. Three distinct pipelines use news for different
              purposes:
            </p>
            <div className="border border-border rounded-[6px] overflow-hidden mb-4">
              <table className="w-full font-sans text-[13px]">
                <thead>
                  <tr className="border-b border-border">
                    <th className="px-4 py-3 text-left font-medium text-text-secondary text-[11px] uppercase tracking-[0.06em]">Purpose</th>
                    <th className="px-4 py-3 text-left font-medium text-text-secondary text-[11px] uppercase tracking-[0.06em]">Cache</th>
                  </tr>
                </thead>
                <tbody>
                  {[
                    ["Governance event extraction (fed to Gemini)", "2 hours"],
                    ["News Sentiment scoring (VADER)", "2 hours"],
                    ["Narrative Consistency (headline fallback)", "2 hours"],
                  ].map(([purpose, cache], i) => (
                    <tr key={i} className="border-b border-border last:border-0">
                      <td className="px-4 py-3 text-text-secondary">{purpose}</td>
                      <td className="px-4 py-3 font-mono text-[12px] text-text-secondary">{cache}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>

            <div className="bg-[#FDF2DC] border border-[#C47A14] rounded-[6px] px-4 py-3">
              <p className="font-sans text-[13px] font-medium text-[#C47A14] mb-1">
                SEC filings for narrative consistency
              </p>
              <p className="font-sans text-[13px] text-text-secondary">
                Narrative Consistency reads management&apos;s own discussion from up to three recent
                SEC 10-K and 10-Q filings. It falls back to news headlines when there are
                fewer than two usable MD&A excerpts. Governance scoring uses news headlines.
                Narrative Consistency remains experimental and carries zero weight in the
                Integrity Score while it is validated.
              </p>
            </div>
          </section>

          <div className="w-full h-[1px] bg-border" />

          {/* 4 */}
          <section>
            <div className="font-sans text-[10px] uppercase tracking-[0.08em] text-text-secondary mb-3">
              4. AI ANALYSIS — GOOGLE GEMINI 2.5 FLASH
            </div>
            <p className="text-text-secondary mb-4">
              Two modules — Governance Risk and Narrative Consistency — use Google Gemini
              2.5 Flash at temperature=0. Prompts and response metadata are recorded
              with the analysis for auditability.
            </p>
            <p className="text-text-secondary mb-4">
              For governance events specifically: every event Gemini extracts must include a
              verbatim source quote from the input news text. Events that fail this grounding
              check are dropped before scoring — this prevents fabricated governance findings
              from becoming persisted risk labels on real companies.
            </p>
            <p className="text-text-secondary">
              Each provider attempt has a 30-second timeout. SentinelIQ tracks its daily
              budget of 200 generations in the database. When the budget is exhausted,
              the affected check is left out of the score. Reports are assembled by code from saved
              results. AI is only used to read headlines and filing text.
            </p>
          </section>

          <div className="w-full h-[1px] bg-border" />

          {/* 5 */}
          <section>
            <div className="font-sans text-[10px] uppercase tracking-[0.08em] text-text-secondary mb-3">
              5. WHAT SENTINELIQ DOES NOT USE
            </div>
            <p className="text-text-secondary mb-4">
              To set expectations explicitly, the following are not part of the current pipeline:
            </p>
            <ul className="flex flex-col gap-2 text-text-secondary">
              {[
                "Earnings call or investor-day transcripts",
                "Any paid or real-time financial data provider",
                "Insider trading / Form 4 data",
                "Social media or analyst-estimate data",
                "Alternative data (satellite imagery, credit card data, web traffic)",
              ].map((item) => (
                <li key={item} className="flex items-start gap-2">
                  <span className="text-text-secondary mt-[2px]">—</span>
                  <span>{item}</span>
                </li>
              ))}
            </ul>
          </section>

          <div className="w-full h-[1px] bg-border" />

          {/* 6 — summary table */}
          <section>
            <div className="font-sans text-[10px] uppercase tracking-[0.08em] text-text-secondary mb-3">
              6. SUMMARY
            </div>
            <div className="border border-border rounded-[6px] overflow-hidden">
              <table className="w-full font-sans text-[13px]">
                <thead>
                  <tr className="border-b border-border">
                    <th className="px-4 py-3 text-left font-medium text-text-secondary text-[11px] uppercase tracking-[0.06em]">Data</th>
                    <th className="px-4 py-3 text-left font-medium text-text-secondary text-[11px] uppercase tracking-[0.06em]">Source</th>
                    <th className="px-4 py-3 text-left font-medium text-text-secondary text-[11px] uppercase tracking-[0.06em]">Point-in-time?</th>
                  </tr>
                </thead>
                <tbody>
                  {[
                    ["Financial statements", "yfinance (Yahoo Finance)", "No — restated"],
                    ["As-filed verification", "SEC EDGAR XBRL (data.sec.gov)", "Yes — where covered"],
                    ["News headlines", "Google News / Yahoo Finance / Reuters RSS", "Yes (publish date)"],
                    ["AI extraction", "Google Gemini 2.5 Flash", "N/A"],
                  ].map(([data, source, pit], i) => (
                    <tr key={i} className="border-b border-border last:border-0">
                      <td className="px-4 py-3 text-text-primary">{data}</td>
                      <td className="px-4 py-3 text-text-secondary">{source}</td>
                      <td className={`px-4 py-3 font-mono text-[12px] ${pit.startsWith("No") ? "text-[#C47A14]" : "text-text-secondary"}`}>{pit}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </section>

        </div>
      </div>
    </div>
  )
}

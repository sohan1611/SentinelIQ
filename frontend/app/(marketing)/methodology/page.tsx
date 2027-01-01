import type { Metadata } from "next"
import Link from "next/link"
import { DecisionTable } from "@/components/shared/DecisionTable"

export const metadata: Metadata = {
  title: "Scoring Methodology — SentinelIQ",
  description: "How SentinelIQ computes the Corporate Integrity Score — formulas, weights, and confidence tiers explained.",
}

export default function MethodologyPage() {
  return (
    <div className="w-full bg-canvas min-h-screen">
      <div className="max-w-[720px] mx-auto px-5 md:px-6 py-16 md:py-24">

        <div className="font-sans text-[10px] uppercase tracking-[0.1em] text-text-muted mb-4">
          METHODOLOGY
        </div>
        <h1 className="font-sans text-[28px] md:text-[36px] font-semibold text-text-primary leading-[1.2] mb-3">
          Scoring Methodology
        </h1>
        <p className="font-sans text-[13px] text-text-muted mb-4">
          How the Corporate Integrity Score is calculated — every formula, weight, and
          confidence tier. Formulas are taken directly from the live implementation.
        </p>
        <p className="font-sans text-[13px] text-text-muted mb-12">
          For where the underlying data comes from and its limitations, see{" "}
          <Link href="/data-sources" className="text-[#1C3558] hover:underline">
            Data Sources
          </Link>.
        </p>

        <div className="flex flex-col gap-10 font-sans text-[14px] text-text-primary leading-[1.7]">

          {/* 1 */}
          <section>
            <div className="font-sans text-[10px] uppercase tracking-[0.08em] text-text-secondary mb-3">
              1. THE BIG PICTURE
            </div>
            <p className="text-text-secondary mb-4">
              Each analysis produces six module scores (0–100, higher = healthier). Five are
              blended into the headline Corporate Integrity Score. One — Narrative Consistency
              — is computed and displayed but currently carries zero weight (see section 7).
            </p>
            <div className="border border-border rounded-[6px] overflow-hidden mb-4">
              <table className="w-full font-sans text-[13px]">
                <thead>
                  <tr className="border-b border-border">
                    <th className="px-4 py-3 text-left font-medium text-text-secondary text-[11px] uppercase tracking-[0.06em]">Module</th>
                    <th className="px-4 py-3 text-left font-medium text-text-secondary text-[11px] uppercase tracking-[0.06em]">In Integrity Score?</th>
                  </tr>
                </thead>
                <tbody>
                  {[
                    ["Financial Quality", "Yes"],
                    ["Cash Flow Integrity", "Yes"],
                    ["Governance Risk", "Yes"],
                    ["Earnings Quality", "Yes"],
                    ["News Sentiment", "Yes"],
                    ["Narrative Consistency (experimental)", "No"],
                  ].map(([module, included], i) => (
                    <tr key={i} className="border-b border-border last:border-0">
                      <td className="px-4 py-3 text-text-primary">{module}</td>
                      <td className={`px-4 py-3 font-medium ${included === "Yes" ? "text-[#1A6B3C]" : "text-text-secondary"}`}>{included}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            <p className="text-text-secondary">
              The Integrity Score maps to five risk bands.
              Strong Integrity above 80 · Low Risk above 60 through 80 · Moderate Risk above 40 through 60 · High Risk above 20 through 40 · Severe Risk from 0 through 20.
            </p>
          </section>

          <div className="w-full h-[1px] bg-border" />

          {/* 2 */}
          <section>
            <div className="font-sans text-[10px] uppercase tracking-[0.08em] text-text-secondary mb-3">
              2. WEIGHT VECTOR
            </div>
            <p className="text-text-secondary mb-4">
              The base weights of the five contributing modules sum to 100%.
            </p>
            <div className="border border-border rounded-[6px] overflow-hidden mb-4">
              <table className="w-full font-sans text-[13px]">
                <thead>
                  <tr className="border-b border-border">
                    <th className="px-4 py-3 text-left font-medium text-text-secondary text-[11px] uppercase tracking-[0.06em]">Module</th>
                    <th className="px-4 py-3 text-right font-medium text-text-secondary text-[11px] uppercase tracking-[0.06em]">Weight</th>
                  </tr>
                </thead>
                <tbody>
                  {[
                    ["Financial Quality", "33.3%"],
                    ["Cash Flow Integrity", "22.2%"],
                    ["Governance Risk", "16.7%"],
                    ["Earnings Quality", "16.7%"],
                    ["News Sentiment", "11.1%"],
                  ].map(([module, weight], i) => (
                    <tr key={i} className="border-b border-border last:border-0">
                      <td className="px-4 py-3 text-text-primary">{module}</td>
                      <td className="px-4 py-3 text-right font-mono text-text-primary">{weight}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </section>

          <div className="w-full h-[1px] bg-border" />

          {/* 3 */}
          <section>
            <div className="font-sans text-[10px] uppercase tracking-[0.08em] text-text-secondary mb-3">
              3. RENORMALIZATION — ABSENCE IS NOT NEUTRAL
            </div>
            <p className="text-text-secondary mb-4">
              If a module&apos;s pipeline stage fails to produce a real score (network failure,
              zero financial periods, AI timeout), that module is excluded from{" "}
              <em>both</em> the numerator and the denominator. The remaining modules&apos;
              weights are rescaled to sum to 1.0 among themselves — the score reflects only
              what was actually measured.
            </p>
            <p className="text-text-secondary">
              A real result of 50 counts like any other. New runs use formula 2, which never
              fills a gap with 50. Older runs used formula 1. Each run shows its formula version,
              what was included and the effective weights.
            </p>
            <div className="my-4">
              <DecisionTable />
            </div>
            <p className="text-text-secondary mb-4">
              <span className="font-medium text-text-primary">Limited Data.</span> A result is
              limited when there is no score, when 2 or fewer of the five modules were measured, or
              when none of Financial Quality, Cash Flow Integrity and Earnings Quality was measured.
              It then reads Limited Data above any number and gets no risk band.
            </p>
            <p className="text-text-secondary">
              <span className="font-medium text-text-primary">Rounding order.</span> Module scores
              are kept unrounded, combined using the effective weights, then rounded once to one
              decimal. The risk band is applied to that one-decimal score, so 80.0 is Low Risk and
              80.1 is Strong Integrity.
            </p>
          </section>

          <div className="w-full h-[1px] bg-border" />

          {/* 4 */}
          <section>
            <div className="font-sans text-[10px] uppercase tracking-[0.08em] text-text-secondary mb-3">
              4. CONFIDENCE TIER
            </div>
            <p className="text-text-secondary mb-4">
              Each analysis carries a confidence tier shown on the Overview tab. It is worked out from measured inputs only. Substituted, unavailable and unrecorded inputs do not count. Older runs did not store news inputs, so they reach Medium at most.
            </p>
            <div className="flex flex-col gap-2">
              {[
                ["High", "All 5 modules measured and at least 3 financial periods"],
                ["Medium", "3–4 modules measured, or all 5 measured with fewer than 3 financial periods"],
                ["Low", "2 or fewer modules measured"],
              ].map(([tier, desc]) => (
                <div key={tier} className="flex items-start gap-3">
                  <span className="font-mono text-[13px] text-[#1C3558] w-16 shrink-0">{tier}</span>
                  <span className="font-sans text-[13px] text-text-secondary">{desc}</span>
                </div>
              ))}
            </div>
          </section>

          <div className="w-full h-[1px] bg-border" />

          {/* 5 */}
          <section>
            <div className="font-sans text-[10px] uppercase tracking-[0.08em] text-text-secondary mb-3">
              5. FORENSIC MODULES (DETERMINISTIC)
            </div>
            <p className="text-text-secondary mb-6">
              Four modules apply deterministic formulas to Yahoo Finance statements for the
              headline score. Where SEC EDGAR XBRL coverage allows, the same modules compute
              parallel as-filed scores. In new runs, a financial module with no comparable
              years is left out.
            </p>

            <div className="flex flex-col gap-6">
              <div>
                <p className="font-medium text-text-primary mb-2">5a. Revenue Quality (blended into Financial Quality)</p>
                <p className="text-text-secondary text-[13px] mb-2">
                  Per consecutive period pair: <code className="font-mono bg-[#F0EDE8] px-1 rounded">divergence = revenue_growth − operating_CF_growth</code> and{" "}
                  <code className="font-mono bg-[#F0EDE8] px-1 rounded">recv_ratio = accounts_receivable / revenue</code>.
                  Starting from 100: −15 if divergence &gt; 0.15; −25 more if divergence &gt; 0.30;
                  −10 if recv_ratio increases by more than 0.10. Red flags at 2+ consecutive high divergences (HIGH)
                  or 3+ consecutive receivables increases (MODERATE).
                </p>
              </div>

              <div>
                <p className="font-medium text-text-primary mb-2">5b. Cash Flow Integrity</p>
                <p className="text-text-secondary text-[13px] mb-2">
                  Sloan Accrual Ratio per period:{" "}
                  <code className="font-mono bg-[#F0EDE8] px-1 rounded">(net_income − operating_CF) / total_assets</code>.
                  Score per period: ≥0.15 → 20, ≥0.10 → 45, ≥0.05 → 70, otherwise 100. Module score = average
                  across all valid periods. SEVERE flag when net income is positive but operating cash flow is
                  negative in the same period.
                </p>
              </div>

              <div>
                <p className="font-medium text-text-primary mb-2">5c. Earnings Quality</p>
                <p className="text-text-secondary text-[13px] mb-2">
                  Starting from 100: −20 if gross margin changes by more than 8 percentage points in any period.
                  If 2+ net income growth rates exist, compute coefficient of variation; −25 if CV &gt; 1.5
                  (highly erratic earnings). HIGH flag if earnings spike &gt;50% with revenue growth ≤10%.
                </p>
              </div>

              <div>
                <p className="font-medium text-text-primary mb-2">5d. Debt Stress (blended into Financial Quality)</p>
                <p className="text-text-secondary text-[13px]">
                  Starting from 100, deduct for each qualifying period: −20 if debt-to-revenue &gt; 1.0; −20 more if &gt; 2.0;
                  −15 if debt grows &gt;30% YoY; −20 if interest coverage (operating CF / (debt × 5%)) &lt; 2.0.
                  Financial Quality = (Revenue Quality + Debt Stress) / 2.
                </p>
              </div>
            </div>
          </section>

          <div className="w-full h-[1px] bg-border" />

          {/* 6 */}
          <section>
            <div className="font-sans text-[10px] uppercase tracking-[0.08em] text-text-secondary mb-3">
              6. AI ANALYSIS AND NEWS SENTIMENT
            </div>
            <p className="text-text-secondary mb-4">
              Governance and narrative use Gemini 2.5 Flash at temperature=0. The prompt
              and response metadata are recorded for auditability. Each provider attempt
              has a 30-second timeout. SentinelIQ tracks its daily budget of 200 generations
              in the database.
            </p>

            <div className="flex flex-col gap-4">
              <div>
                <p className="font-medium text-text-primary mb-2">6a. Governance Risk</p>
                <p className="text-text-secondary text-[13px] mb-2">
                  Gemini extracts governance events (leadership changes, auditor transitions,
                  regulatory actions) from recent news text. Every event must include a
                  verbatim <em>source quote</em> from the input text — events that fail this
                  grounding check are dropped before scoring to prevent fabricated findings.
                  Deductions: moderate event −15, high −25, severe −35. If news text is under 40
                  characters or the API call fails, new runs leave the module out. It scores 100
                  if the check succeeds and finds no events. That describes only the news
                  checked, not the company&apos;s controls. Events are not independently verified.
                </p>
              </div>

              <div>
                <p className="font-medium text-text-primary mb-2">6b. News Sentiment</p>
                <p className="text-text-secondary text-[13px]">
                  VADER scores up to 20 RSS headlines using a finance-specific lexicon. The average
                  sentiment is mapped from [−1, 1] to [0, 100]. With no usable headlines, new
                  runs leave the module out.
                </p>
              </div>
            </div>
          </section>

          <div className="w-full h-[1px] bg-border" />

          {/* 7 */}
          <section>
            <div className="font-sans text-[10px] uppercase tracking-[0.08em] text-text-secondary mb-3">
              FILING CHANGES AND REPORTS
            </div>
            <p className="text-text-secondary mb-4">
              <span className="font-medium text-text-primary">Amended filing</span> means a formal
              SEC amendment changed a figure by at least 0.5%.{" "}
              <span className="font-medium text-text-primary">Reported difference</span> means a later
              filing shows a figure at least 10% different with no formal amendment on record. That
              can be a routine reclassification.
            </p>
            <p className="text-text-secondary">
              Reports are assembled by code from the saved results of the latest complete analysis.
              AI is only used to read headlines and filing text.
            </p>
          </section>

          <div className="w-full h-[1px] bg-border" />

          <section>
            <div className="font-sans text-[10px] uppercase tracking-[0.08em] text-text-secondary mb-3">
              7. WHY NARRATIVE IS EXCLUDED
            </div>
            <p className="text-text-secondary">
              Narrative Consistency reads management&apos;s own language from the Management&apos;s
              Discussion and Analysis sections of SEC 10-K and 10-Q filings. When filing
              excerpts are insufficient, it falls back to news headlines. The Narrative
              tab displays this experimental signal, which carries zero weight in the
              Integrity Score while it is validated.
            </p>
          </section>

        </div>
      </div>
    </div>
  )
}

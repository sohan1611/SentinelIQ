import * as React from "react"
import { ModuleScoreBadge } from "@/components/modules/ScoreCard"
import { formatPercent, formatIntegrityScore } from "@/lib/utils/formatNumber"
import type { ModuleDetails } from "@/types/analysis"

export const EARNINGS_ANCHOR = "earnings-quality"

export function EarningsPanel({ earnings, score }: { earnings: ModuleDetails["earnings"]; score: number | null }) {
  const steps = earnings?.steps ?? []
  const margins = earnings?.margins ?? []

  return (
    <section id={EARNINGS_ANCHOR} aria-labelledby="earnings-heading" className="bg-surface border border-border rounded-card p-5 scroll-mt-4 print-card">
      <div className="flex flex-wrap items-center justify-between gap-2 mb-3">
        <h3 id="earnings-heading" className="font-sans text-2xs font-medium uppercase tracking-[0.08em] text-text-secondary">
          Earnings Quality
        </h3>
        <ModuleScoreBadge score={score} />
      </div>
      <p className="font-sans text-[12px] text-text-secondary mb-3">
        The score starts at 100. A gross margin change of more than 8 percentage points in a year takes off 20.
        Very uneven net income growth (coefficient of variation above 1.5) takes off 25. It cannot go below 0.
      </p>

      {steps.length === 0 && margins.length === 0 ? (
        <p className="font-sans text-[13px] text-text-primary">No margin history was recorded for this run.</p>
      ) : (
        <div className="overflow-x-auto" role="region" aria-label="Earnings quality by year" tabIndex={0}>
          <table className="w-full text-left border-collapse font-mono text-[12px] text-text-primary">
            <thead>
              <tr className="border-b border-border font-sans text-[11px] text-text-secondary">
                <th scope="col" className="py-1 pr-3 font-medium">Year</th>
                <th scope="col" className="py-1 pr-3 font-medium text-right">Gross margin</th>
                {steps.length > 0 && (
                  <>
                    <th scope="col" className="py-1 pr-3 font-medium text-right">Margin change</th>
                    <th scope="col" className="py-1 pr-3 font-medium text-right">Net income growth</th>
                    <th scope="col" className="py-1 pr-3 font-medium text-right">Revenue growth</th>
                    <th scope="col" className="py-1 pr-3 font-medium text-right">Deduction</th>
                    <th scope="col" className="py-1 font-medium">Reason</th>
                  </>
                )}
              </tr>
            </thead>
            <tbody>
              {steps.length > 0
                ? steps.map((s) => (
                    <tr key={s.period} className="border-b border-border">
                      <th scope="row" className="py-1 pr-3 font-normal">{s.period}</th>
                      <td className="py-1 pr-3 text-right">{formatPercent(s.gross_margin)}</td>
                      <td className="py-1 pr-3 text-right">{formatPercent(s.margin_delta)}</td>
                      <td className="py-1 pr-3 text-right">{formatPercent(s.net_income_growth)}</td>
                      <td className="py-1 pr-3 text-right">{formatPercent(s.revenue_growth)}</td>
                      <td className="py-1 pr-3 text-right">{s.deduction}</td>
                      <td className="py-1 font-sans text-[11px]">{s.reason ?? "—"}</td>
                    </tr>
                  ))
                : margins.map((m) => (
                    <tr key={m.period} className="border-b border-border">
                      <th scope="row" className="py-1 pr-3 font-normal">{m.period}</th>
                      <td className="py-1 pr-3 text-right">{formatPercent(m.gross_margin)}</td>
                    </tr>
                  ))}
            </tbody>
          </table>
        </div>
      )}

      {steps.length === 0 ? (
        <p className="font-sans text-[12px] text-text-secondary mt-2">
          The step-by-step calculation was not recorded for this run.
        </p>
      ) : (
        <p className="font-sans text-[12px] text-text-primary mt-2">
          Variability of net income growth:{" "}
          <span className="font-mono">{earnings?.variability == null ? "not recorded" : earnings.variability.toFixed(2)}</span>
          . Deduction for variability: <span className="font-mono">{earnings?.variability_deduction ?? "not recorded"}</span>.
          Total: <span className="font-mono">{formatIntegrityScore(score)}</span>.
        </p>
      )}
    </section>
  )
}

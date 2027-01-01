import * as React from "react"
import { formatIntegrityScore } from "@/lib/utils/formatNumber"
import type { AsFiledModuleDetails } from "@/types/analysis"

const NAMES: Record<string, string> = {
  financial: "Revenue quality",
  cashflow: "Cash flow",
  earnings: "Earnings quality",
  debt: "Debt",
}

const periods = (list: string[]) => list.join(", ") || "not recorded"

/**
 * SEC as-filed figures: secondary scores when the primary feed had no financials,
 * and the like-for-like comparison (same modules, weights and fiscal years).
 */
export function SecondaryChecks({ asFiled, primaryMissing }: { asFiled: AsFiledModuleDetails | undefined; primaryMissing: boolean }) {
  if (!asFiled) return null
  const scores = Object.entries(asFiled.scores ?? {})
  const hasSecondary = primaryMissing && asFiled.coverage && asFiled.period_count >= 2 && scores.length > 0
  const { aggregate, aggregate_note: note } = asFiled
  if (!hasSecondary && !aggregate && !note) return null

  return (
    <section className="bg-surface border border-border rounded-card p-5 print-card">
      <h2 className="font-sans text-[10px] font-medium uppercase tracking-[0.08em] text-text-secondary mb-3">
        SEC FILING CHECKS
      </h2>
      {hasSecondary && (
        <div className="mb-3">
          <p className="font-sans text-[13px] text-text-primary mb-2">
            The primary financial feed had no usable data. SEC filings still give these secondary scores.
          </p>
          <ul className="flex flex-wrap gap-x-5 gap-y-1 mb-2">
            {scores.map(([key, value]) => (
              <li key={key} className="font-sans text-[12px] text-text-secondary">
                {NAMES[key] ?? key}: <span className="font-mono text-text-primary">{formatIntegrityScore(value)}</span>
              </li>
            ))}
          </ul>
          <p className="font-sans text-[12px] text-text-secondary">
            They do not enter the headline score. They are a cross-check from figures as first filed.
          </p>
        </div>
      )}
      {aggregate ? (
        <div className="font-sans text-[12px] text-text-secondary">
          <p className="text-[13px] text-text-primary">
            Same modules, weights and fiscal years: as filed{" "}
            <span className="font-mono">{formatIntegrityScore(aggregate.as_filed)}</span>, current data{" "}
            <span className="font-mono">{formatIntegrityScore(aggregate.current)}</span>, difference{" "}
            <span className="font-mono">{formatIntegrityScore(aggregate.current - aggregate.as_filed)}</span>.
          </p>
          <p>Modules: {aggregate.modules.map((m) => NAMES[m] ?? m).join(", ")}.</p>
          <p>As-filed years: {periods(aggregate.as_filed_periods)}. Current years: {periods(aggregate.current_periods)}.</p>
          <p>This comparison is not the headline score.</p>
        </div>
      ) : (
        note && <p className="font-sans text-[12px] text-text-secondary">{note}</p>
      )}
    </section>
  )
}

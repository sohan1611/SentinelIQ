import * as React from "react"
import { STALE_AFTER_DAYS, REUSE_WINDOW_HOURS, type DisplayAssessment } from "@/lib/utils/assessment"
import { ageInDays, formatDay } from "@/lib/utils/formatDate"
import { formatIntegrityScore } from "@/lib/utils/formatNumber"

/** Prominent warning for weak components that the average hides. */
export function ComponentWarnings({ assessment }: { assessment: DisplayAssessment }) {
  if (assessment.component_warnings.length === 0) return null
  return (
    <div role="note" aria-label="Component warnings" className="w-full border border-risk-high border-l-[4px] bg-tint-high rounded-[6px] p-3 print-card">
      <div className="font-sans text-[12px] font-semibold text-risk-high mb-1">Weak component</div>
      <ul className="font-sans text-[12px] text-text-primary flex flex-col gap-0.5">
        {assessment.component_warnings.map((w) => (
          <li key={w.label}>
            {w.label} scores <span className="font-mono">{formatIntegrityScore(w.score)}</span>. The overall score hides this.
          </li>
        ))}
      </ul>
    </div>
  )
}

interface SavedResultNoticeProps {
  assessment: DisplayAssessment;
  runAt: string;
  financialDataStatus?: string | null;
  /** True when the reader has a monthly quota, so a rerun has a price. */
  showRerunCost?: boolean;
  now?: number;
}

/** When the result was saved, how old it is, and what failed during that run. */
export function SavedResultNotice({ assessment, runAt, financialDataStatus, showRerunCost = true, now }: SavedResultNoticeProps) {
  const age = ageInDays(runAt, now)
  const day = formatDay(runAt)
  return (
    <div className="w-full flex flex-col gap-1.5 font-sans text-[12px] text-text-secondary">
      <p>
        Saved result from {day}{age !== null && `, ${age} day${age === 1 ? "" : "s"} old`}.{" "}
        {assessment.latest_source_date
          ? `Newest source dated ${formatDay(assessment.latest_source_date)}.`
          : "Newest source date not recorded."}
      </p>
      {age !== null && age > STALE_AFTER_DAYS && (
        <p role="note" className="text-text-primary bg-tint-moderate border border-risk-moderate rounded-[6px] px-3 py-2 print-card">
          This result is more than {STALE_AFTER_DAYS} days old. It may not reflect the company today.
        </p>
      )}
      {financialDataStatus && (
        <p className="text-text-primary">
          Financial data was unavailable during the {day} run
          {financialDataStatus === "rate_limited" ? " because the provider limited requests" : ""}.
        </p>
      )}
      {showRerunCost && (
        <p className="print-hidden">
          A rerun uses 1 free analysis, unless a result under {REUSE_WINDOW_HOURS} hours old is reused.
        </p>
      )}
    </div>
  )
}

"use client"

import * as React from "react"
import Link from "next/link"
import { STATUS_TEXT, coverageText, type DisplayAssessment } from "@/lib/utils/assessment"
import { getScoreColor } from "@/lib/utils/scoreColor"
import { formatDay } from "@/lib/utils/formatDate"
import { formatIntegrityScore } from "@/lib/utils/formatNumber"
import type { AssessmentModule } from "@/types/analysis"

const trim = (value: number, decimals: number) => String(Number(value.toFixed(decimals)))

function inputSummary(m: AssessmentModule): string {
  const count = m.item_count === null ? "Item count not recorded" : `${m.item_count} item${m.item_count === 1 ? "" : "s"}`
  const newest = m.latest_source_date ? `newest ${formatDay(m.latest_source_date)}` : "newest date not recorded"
  return `${count}, ${newest}.`
}

/** The raw score x weight rows, so a reader can recover the displayed tenth. */
export function ScoreArithmetic({ assessment, score }: { assessment: DisplayAssessment; score: number | null }) {
  const [open, setOpen] = React.useState(false)
  const id = React.useId()
  const rows = assessment.modules.filter((m) => m.included && m.score !== null)
  const sum = rows.reduce((total, m) => total + (m.score as number) * m.effective_weight, 0)

  return (
    <div className="w-full">
      <button
        type="button"
        aria-expanded={open}
        aria-controls={id}
        onClick={() => setOpen((v) => !v)}
        className="font-sans text-[12px] font-medium text-navy underline underline-offset-2 min-h-[32px]"
      >
        How this score adds up
      </button>
      <div id={id} className={open ? "mt-2" : "hidden print:block print:mt-2"}>
        {!assessment.recorded || score === null || rows.length === 0 ? (
          <p className="font-sans text-[12px] text-text-secondary">
            {assessment.recorded ? "There is no score to add up." : "Weights were not recorded for this result."}
          </p>
        ) : (
          <>
            <table className="w-full text-left border-collapse font-mono text-[11px] text-text-primary">
              <thead>
                <tr className="border-b border-border font-sans text-text-secondary">
                  <th scope="col" className="py-1 pr-2 font-medium">Module</th>
                  <th scope="col" className="py-1 pr-2 font-medium text-right">Raw score</th>
                  <th scope="col" className="py-1 pr-2 font-medium text-right">Weight</th>
                  <th scope="col" className="py-1 font-medium text-right">Adds</th>
                </tr>
              </thead>
              <tbody>
                {rows.map((m) => (
                  <tr key={m.id} className="border-b border-border">
                    <th scope="row" className="py-1 pr-2 font-sans font-normal">{m.label}</th>
                    <td className="py-1 pr-2 text-right">{trim(m.score as number, 4)}</td>
                    <td className="py-1 pr-2 text-right">{trim(m.effective_weight * 100, 2)}%</td>
                    <td className="py-1 text-right">{trim((m.score as number) * m.effective_weight, 3)}</td>
                  </tr>
                ))}
                <tr>
                  <th scope="row" colSpan={3} className="py-1 pr-2 font-sans font-medium">Sum</th>
                  <td className="py-1 text-right">{trim(sum, 3)}</td>
                </tr>
              </tbody>
            </table>
            <p className="font-sans text-[11px] text-text-secondary mt-1">
              Formula version {assessment.formula_version}. Module scores are not rounded before weighting. The sum is
              rounded once, to one decimal. Saved score: {formatIntegrityScore(score)}.
            </p>
            {Math.abs(sum - score) > 0.0501 && (
              <p className="font-sans text-[11px] text-risk-high mt-1">
                These rows do not reproduce the saved score. The saved score is shown.
              </p>
            )}
          </>
        )}
      </div>
    </div>
  )
}

export function ModuleList({ assessment }: { assessment: DisplayAssessment }) {
  return (
    <div className="flex flex-col">
      <p className="font-sans text-[12px] text-text-primary mb-3">{coverageText(assessment)}</p>
      <ul className="flex flex-col gap-4 mb-3">
        {assessment.modules.map((m) => {
          const hasScore = m.score !== null
          const color = hasScore ? getScoreColor(m.score as number) : undefined
          return (
            <li key={m.id} data-testid={`module-${m.id}`} className="flex flex-col gap-1">
              <div className="flex justify-between items-start gap-2">
                <span className="font-sans text-[12px] text-text-primary">{m.label}</span>
                <span className="font-mono text-[13px] font-medium text-text-secondary" style={{ color }}>
                  {formatIntegrityScore(m.score)}
                </span>
              </div>
              <div
                role={hasScore ? "meter" : undefined}
                aria-label={hasScore ? m.label : undefined}
                aria-valuemin={hasScore ? 0 : undefined}
                aria-valuemax={hasScore ? 100 : undefined}
                aria-valuenow={m.score ?? undefined}
                className="w-full h-[6px] bg-[#E3DFD8] rounded-full overflow-hidden"
              >
                {hasScore && (
                  <div aria-hidden="true" className="h-full rounded-full" style={{ width: `${m.score}%`, backgroundColor: color }} />
                )}
              </div>
              <div className="font-sans text-[11px] text-text-secondary leading-[1.5]">
                {STATUS_TEXT[m.status]}
                {assessment.recorded && (
                  <> · Weight {trim(m.effective_weight * 100, 1)}%</>
                )}
                <br />
                {inputSummary(m)}
                <br />
                {m.detail}
              </div>
            </li>
          )
        })}
      </ul>
      <p className="font-sans text-[11px] text-text-secondary leading-[1.5] mb-2">
        See the{" "}
        <Link href="/methodology" className="text-navy underline underline-offset-2">scoring methodology</Link>
        {" "}for how each input is treated.
      </p>
    </div>
  )
}

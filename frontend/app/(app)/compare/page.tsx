"use client";

import Link from "next/link"
import { Suspense, useEffect, useState } from "react"
import { useSearchParams } from "next/navigation"
import { Badge } from "@/components/ui/Badge"
import { Skeleton } from "@/components/ui/Skeleton"
import { compareAnalyses } from "@/lib/api/analysis"
import { getScoreColor } from "@/lib/utils/scoreColor"
import { formatIntegrityScore } from "@/lib/utils/formatNumber"
import { formatDay } from "@/lib/utils/formatDate"
import { getAssessment, STATUS_TEXT } from "@/lib/utils/assessment"
import { RISK_COLORS } from "@/lib/constants/riskThresholds"
import { ROUTES } from "@/lib/constants/routes"
import { ApiError } from "@/types/api"
import type { CompareItem, ModuleId } from "@/types/analysis"

// Rows are keyed by stable module ID, the same list the company overview shows.
const SCORE_ROWS: { id: ModuleId; label: string }[] = [
  { id: "financial", label: "Financial Quality" },
  { id: "cashflow", label: "Cash Flow Integrity" },
  { id: "governance", label: "Governance Risk" },
  { id: "earnings", label: "Earnings Quality" },
  { id: "news", label: "News Sentiment" },
  { id: "narrative", label: "Narrative (experimental)" },
]

function CompareResults() {
  const params = useSearchParams()
  const tickers = (params.get("tickers") || "").split(",").map((t) => t.trim()).filter(Boolean)

  const [items, setItems] = useState<CompareItem[]>([])
  const [isLoading, setIsLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)

  useEffect(() => {
    if (tickers.length < 2) {
      setIsLoading(false)
      return
    }
    let cancelled = false
    setIsLoading(true)
    setError(null)
    compareAnalyses(tickers)
      .then((data) => {
        if (!cancelled) setItems(data)
      })
      .catch((err) => {
        if (!cancelled) setError(err instanceof ApiError ? err.message : "Couldn't load the comparison. Please try again.")
      })
      .finally(() => {
        if (!cancelled) setIsLoading(false)
      })
    return () => {
      cancelled = true
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [params.toString()])

  if (tickers.length < 2) {
    return (
      <div className="bg-[#FFFFFF] border border-[#E3DFD8] rounded-[8px] p-10 flex flex-col items-center justify-center text-center min-h-[200px]">
        <div className="font-sans text-[15px] text-text-secondary mb-2">Select at least 2 companies to compare.</div>
        <Link href={ROUTES.watchlist} className="font-sans text-[13px] text-[#1C3558] hover:underline">
          Go to Watchlist →
        </Link>
      </div>
    )
  }

  if (isLoading) {
    return (
      <div className="bg-[#FFFFFF] border border-[#E3DFD8] rounded-[8px] overflow-hidden">
        {[...Array(6)].map((_, i) => (
          <div key={i} className={`flex items-center px-4 h-[52px] ${i !== 5 ? "border-b border-[#E3DFD8]" : ""}`}>
            <Skeleton className="w-[20%] h-[16px] mr-4" />
            <Skeleton className="w-[20%] h-[16px] mr-4" />
            <Skeleton className="w-[20%] h-[16px] mr-4" />
            <Skeleton className="w-[20%] h-[16px]" />
          </div>
        ))}
      </div>
    )
  }

  if (error) {
    return (
      <div className="bg-[#FFFFFF] border border-[#E3DFD8] rounded-[8px] p-10 flex flex-col items-center justify-center text-center">
        <div className="font-sans text-[14px] text-[#B03028]">{error}</div>
      </div>
    )
  }

  return (
    <div
      role="region"
      aria-label="Company comparison table"
      tabIndex={0}
      className="w-full max-w-full overflow-x-auto bg-[#FFFFFF] border border-[#E3DFD8] rounded-[8px]"
    >
      <table className="w-full text-left border-collapse min-w-[600px]">
        <thead>
          <tr className="border-b border-[#E3DFD8]">
            <th className="py-3 px-4 text-[10px] font-sans font-medium uppercase tracking-[0.08em] text-text-secondary sticky left-0 bg-[#FFFFFF]"></th>
            {items.map((item) => (
              <th key={item.ticker} className="py-3 px-4 text-left min-w-[160px]">
                {item.found ? (
                  <Link href={ROUTES.company(item.ticker)} className="font-sans text-[14px] font-semibold text-[#1A1A18] hover:underline">
                    {item.company_name ?? item.ticker}
                  </Link>
                ) : (
                  <span className="font-sans text-[14px] font-semibold text-text-secondary">{item.ticker}</span>
                )}
                <div className="font-mono text-[11px] text-[#1C3558] mt-0.5">{item.ticker}</div>
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          <tr className="border-b border-[#E3DFD8] bg-[#F6F4EF]">
            <td className="py-3 px-4 font-sans text-[11px] font-medium uppercase tracking-[0.06em] text-text-secondary sticky left-0 bg-[#F6F4EF]">
              Integrity Score
            </td>
            {items.map((item) => {
              const score = item.analysis?.integrity_score ?? null
              const assessment = item.analysis ? getAssessment(item.analysis) : null
              return (
                <td key={item.ticker} className="py-3 px-4 align-top">
                  {!item.found ? (
                    <span className="font-sans text-[12px] text-text-secondary">Unknown ticker</span>
                  ) : !item.analysis || !assessment ? (
                    <Link href={ROUTES.company(item.ticker)} className="font-sans text-[12px] text-[#1C3558] hover:underline">
                      Not yet analyzed →
                    </Link>
                  ) : (
                    <div className="flex flex-col items-start gap-1">
                      {assessment.limited && (
                        <span className="font-sans text-[12px] font-semibold uppercase tracking-[0.06em] text-text-secondary">
                          Limited Data
                        </span>
                      )}
                      {score === null ? (
                        <span className="font-sans text-[12px] text-text-secondary">No score</span>
                      ) : (
                        <span
                          className="font-mono text-[18px] font-bold text-text-secondary"
                          style={{ color: !assessment.limited && assessment.risk_level ? RISK_COLORS[assessment.risk_level] : undefined }}
                        >
                          {formatIntegrityScore(score)}
                        </span>
                      )}
                      {!assessment.limited && assessment.risk_level && (
                        <Badge risk={assessment.risk_level}>{assessment.verdict}</Badge>
                      )}
                      {assessment.component_warnings.map((w) => (
                        <span key={w.label} className="font-sans text-[11px] text-risk-high">
                          Weak: {w.label} <span className="font-mono">{formatIntegrityScore(w.score)}</span>
                        </span>
                      ))}
                      <span className="font-sans text-[11px] text-text-secondary">Saved {formatDay(item.analysis.run_at)}</span>
                    </div>
                  )}
                </td>
              )
            })}
          </tr>

          {SCORE_ROWS.map((row) => (
            <tr key={row.id} className="border-b border-[#E3DFD8]">
              <td className="py-3 px-4 font-sans text-[12px] text-text-secondary sticky left-0 bg-[#FFFFFF]">{row.label}</td>
              {items.map((item) => {
                const entry = item.analysis ? getAssessment(item.analysis).modules.find((m) => m.id === row.id) : undefined
                const score = entry?.score ?? null
                return (
                  <td key={item.ticker} className="py-3 px-4 font-mono text-[14px]">
                    {score !== null ? (
                      <span style={{ color: getScoreColor(score) }}>{formatIntegrityScore(score)}</span>
                    ) : (
                      <span className="text-text-secondary">—</span>
                    )}
                    {entry && entry.status !== "measured" && (
                      <div className="font-sans text-[11px] text-text-secondary">{STATUS_TEXT[entry.status]}</div>
                    )}
                  </td>
                )
              })}
            </tr>
          ))}

          <tr className="border-b border-[#E3DFD8]">
            <td className="py-3 px-4 font-sans text-[12px] text-text-secondary sticky left-0 bg-[#FFFFFF]">Confidence</td>
            {items.map((item) => (
              <td key={item.ticker} className="py-3 px-4 font-sans text-[12px] uppercase tracking-[0.04em] text-[#1A1A18]">
                {item.analysis?.assessment?.confidence ?? "—"}
              </td>
            ))}
          </tr>

          <tr>
            <td className="py-3 px-4 font-sans text-[12px] text-text-secondary sticky left-0 bg-[#FFFFFF]">Red Flags</td>
            {items.map((item) => (
              <td key={item.ticker} className="py-3 px-4 font-mono text-[14px]">
                {item.analysis ? (
                  <span className={item.red_flag_count > 0 ? "text-[#B03028]" : "text-[#1A6B3C]"}>
                    {item.red_flag_count}
                  </span>
                ) : (
                  <span className="text-text-secondary">—</span>
                )}
              </td>
            ))}
          </tr>
        </tbody>
      </table>
    </div>
  )
}

export default function ComparePage() {
  return (
    <div className="w-full max-w-[1200px]">
      <div className="mb-6">
        <h1 className="font-sans text-[22px] font-semibold text-[#1A1A18] mb-1">Compare Companies</h1>
        <p className="font-sans text-[13px] text-text-secondary">
          Side-by-side Integrity Scores from each company&apos;s most recent completed analysis.
        </p>
      </div>
      <Suspense
        fallback={
          <div className="bg-[#FFFFFF] border border-[#E3DFD8] rounded-[8px] p-10 min-h-[200px]">
            <Skeleton className="w-full h-[160px]" />
          </div>
        }
      >
        <CompareResults />
      </Suspense>
    </div>
  )
}

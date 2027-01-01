"use client"

import * as React from "react"
import { formatDay } from "@/lib/utils/formatDate"
import { formatCompactNumber } from "@/lib/utils/formatNumber"
import { safeUrl } from "@/lib/utils/safeUrl"
import type { FilingChange, NewsSource } from "@/types/analysis"

const recorded = (date: string | null) => (date ? formatDay(date) : "not recorded")

export function SourceLink({ url, children }: { url: string | null; children: React.ReactNode }) {
  const href = safeUrl(url)
  if (!href) return null
  return (
    <a href={href} target="_blank" rel="noopener noreferrer" className="evidence-link text-navy underline underline-offset-2 [overflow-wrap:anywhere]">
      {children}
    </a>
  )
}

export function FilingChangeDetail({ change }: { change: FilingChange }) {
  const [exact, setExact] = React.useState(false)
  const columns = [
    { title: "Original", value: change.original },
    { title: "Later", value: change.later },
  ]
  return (
    <div className="flex flex-col gap-2 font-sans text-[12px] text-text-secondary">
      <p className="text-text-primary">
        {change.metric}, period ending {recorded(change.period_end)}.{" "}
        {change.formal_amendment ? "A formal amendment was filed." : "No formal amendment is on record."}
        {change.change_pct !== null && ` Change: ${change.change_pct > 0 ? "+" : ""}${change.change_pct.toFixed(1)}%.`}
      </p>
      <div className="grid grid-cols-2 gap-3 max-w-[420px]">
        {columns.map(({ title, value }) => (
          <div key={title} className="flex flex-col gap-0.5">
            <span className="text-[11px] uppercase tracking-[0.06em]">{title}</span>
            <span className="font-mono text-[14px] text-text-primary">
              {change.currency} {formatCompactNumber(value.value)}
            </span>
            <span className={`font-mono text-[11px] ${exact ? "" : "hidden print:inline"}`}>
              {change.currency} {value.value.toLocaleString("en-US")}
            </span>
            <span>{value.form}, filed {recorded(value.filed)}</span>
            <SourceLink url={value.url}>
              Open {title.toLowerCase()} filing<span className="sr-only">: {change.metric}, {value.form}</span>
            </SourceLink>
          </div>
        ))}
      </div>
      <button
        type="button"
        aria-pressed={exact}
        onClick={() => setExact((v) => !v)}
        className="self-start text-navy underline underline-offset-2"
      >
        Show exact amounts<span className="sr-only">: {change.metric}, {change.period_end}</span>
      </button>
      {change.estimated && <p>This figure is an estimate.</p>}
      {change.note && <p>{change.note}</p>}
    </div>
  )
}

export function NewsSourceDetail({ source }: { source: NewsSource }) {
  return (
    <div className="flex flex-col gap-1 font-sans text-[12px] text-text-secondary">
      {source.quote ? (
        <blockquote className="pl-3 border-l-2 border-border text-text-primary">&quot;{source.quote}&quot;</blockquote>
      ) : (
        <p>No quote was recorded.</p>
      )}
      <p>
        Publisher: {source.publisher ?? "not recorded"}.{" "}
        {safeUrl(source.url) ? <SourceLink url={source.url}>Open source article</SourceLink> : "Source link not recorded."}
      </p>
      <p>
        Event date: {recorded(source.event_date)}. Published: {recorded(source.published_at)}. First observed:{" "}
        {recorded(source.first_observed)}.
      </p>
      {source.ai_summary && <p>AI summary (unverified): {source.ai_summary}</p>}
    </div>
  )
}

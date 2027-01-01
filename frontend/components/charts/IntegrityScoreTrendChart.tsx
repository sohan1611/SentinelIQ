"use client"

import * as React from "react"
import {
  Chart as ChartJS,
  LineElement,
  PointElement,
  LinearScale,
  CategoryScale,
  Tooltip,
  Legend,
} from "chart.js"
import { Line } from "react-chartjs-2"
import { ChartFrame } from "@/components/ui/ChartFrame"
import { Skeleton } from "@/components/ui/Skeleton"
import { colors } from "@/lib/theme/tokens"
import { baseChartOptions, createEndLabelPlugin } from "@/lib/theme/chartOptions"
import { formatIntegrityScore } from "@/lib/utils/formatNumber"
import { formatTimestamp, parseAsUtc } from "@/lib/utils/formatDate"
import type { AnalysisHistoryItem } from "@/types/analysis"

ChartJS.register(LineElement, PointElement, LinearScale, CategoryScale, Tooltip, Legend)

export interface IntegrityScoreTrendChartProps {
  history: AnalysisHistoryItem[];
  isLoading?: boolean;
  actions?: React.ReactNode;
}

const TITLE = "Integrity Score Over Time"
const SUBTITLE = "Corporate Integrity Score across past analyses"

const shortId = (id: string) => id.slice(0, 8).toUpperCase()
const coverage = (h: AnalysisHistoryItem) => h.verdict ?? "Coverage not recorded"

function HistoryTable({ history }: { history: AnalysisHistoryItem[] }) {
  if (history.length === 0) return null
  const rows = [...history].sort((a, b) => parseAsUtc(b.run_at).getTime() - parseAsUtc(a.run_at).getTime())
  return (
    <div className="mt-3 overflow-x-auto bg-surface border border-border rounded-card p-4 print-card" role="region" aria-label="Analysis history" tabIndex={0}>
      <table className="w-full text-left border-collapse font-mono text-[12px] text-text-primary">
        <caption className="text-left font-sans text-[10px] font-medium uppercase tracking-[0.08em] text-text-secondary mb-2">
          Saved runs
        </caption>
        <thead>
          <tr className="border-b border-border font-sans text-[11px] text-text-secondary">
            <th scope="col" className="py-1 pr-3 font-medium">Run time</th>
            <th scope="col" className="py-1 pr-3 font-medium">Run ID</th>
            <th scope="col" className="py-1 pr-3 font-medium">Coverage</th>
            <th scope="col" className="py-1 font-medium text-right">Score</th>
          </tr>
        </thead>
        <tbody>
          {rows.map((h) => (
            <tr key={h.id} className="border-b border-border">
              <td className="py-1 pr-3">{formatTimestamp(h.run_at)}</td>
              <td className="py-1 pr-3">{shortId(h.id)}</td>
              <td className="py-1 pr-3 font-sans">{coverage(h)}</td>
              <td className="py-1 text-right">{formatIntegrityScore(h.integrity_score)}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  )
}

export function IntegrityScoreTrendChart({ history, isLoading, actions }: IntegrityScoreTrendChartProps) {
  if (isLoading) {
    return (
      <ChartFrame title={TITLE} subtitle={SUBTITLE} actions={actions}>
        <Skeleton className="w-full h-full" />
      </ChartFrame>
    )
  }

  if (history.length < 2) {
    return (
      <>
      <ChartFrame title={TITLE} subtitle={SUBTITLE} actions={actions}>
        <div className="flex items-center justify-center h-full font-sans text-sm text-text-muted text-center px-6">
          Run more analyses over time to see how this company&apos;s Integrity Score has changed.
        </div>
      </ChartFrame>
      <HistoryTable history={history} />
      </>
    )
  }

  const chartData = {
    labels: history.map((h) => `${formatTimestamp(h.run_at)} · ${shortId(h.id)} · ${coverage(h)}`),
    datasets: [
      {
        label: "Integrity Score",
        data: history.map((h) => h.integrity_score),
        borderColor: colors.navy,
        backgroundColor: colors.navy,
        tension: 0,
        spanGaps: true,
      },
    ],
  }

  const formatValue = (v: number) => formatIntegrityScore(v)
  const options = baseChartOptions<"line">(
    formatValue,
    (ctx) => `Integrity Score: ${formatIntegrityScore(ctx.parsed.y)}`
  )
  // The full label identifies the run in the tooltip; the axis has room for the time only.
  Object.assign(options.scales!.x!.ticks!, {
    callback: (_: unknown, index: number) => {
      const [day, time] = formatTimestamp(history[index]?.run_at).split(", ")
      return [day, time ?? ""]
    },
  })
  options.scales!.y!.min = 0
  options.scales!.y!.max = 100

  return (
    <>
    <ChartFrame
      title={TITLE}
      subtitle={SUBTITLE}
      actions={actions}
      accessibleTable={{
        labels: chartData.labels,
        series: [{ label: chartData.datasets[0].label, values: chartData.datasets[0].data, formatValue }],
      }}
    >
      <Line data={chartData} options={options} plugins={[createEndLabelPlugin(formatIntegrityScore)]} />
    </ChartFrame>
    <HistoryTable history={history} />
    </>
  )
}

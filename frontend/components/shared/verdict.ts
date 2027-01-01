import type { RiskLevel } from "@/components/ui/Badge"
import { RISK_COLORS, RISK_THRESHOLDS } from "@/lib/constants/riskThresholds"
import type { WatchlistItem } from "@/types/watchlist"

export function formatTenth(score: number | null | undefined): string {
  return score === null || score === undefined ? "—" : score.toFixed(1)
}

// Badge style for a verdict label sent by the backend. Never derived from the number.
export function verdictLevel(verdict: string | null | undefined): RiskLevel {
  return RISK_THRESHOLDS.find((t) => t.label === verdict)?.level ?? "analyzing"
}

export function verdictColor(verdict: string | null | undefined): string {
  return RISK_COLORS[verdictLevel(verdict)]
}

export function watchVerdict(item: WatchlistItem): string {
  if (item.latest_limited) return "Limited Data"
  if (item.latest_verdict) return item.latest_verdict
  return item.latest_score === null ? "Not analyzed" : "See report"
}

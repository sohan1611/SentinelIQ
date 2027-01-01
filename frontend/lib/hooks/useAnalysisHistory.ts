import { useState, useEffect } from "react"
import { getAnalysisHistory } from "@/lib/api/analysis"
import type { AnalysisHistoryItem } from "@/types/analysis"

interface UseAnalysisHistoryResult {
  history: AnalysisHistoryItem[];
  isLoading: boolean;
}

export function useAnalysisHistory(ticker: string, refreshKey: number = 0): UseAnalysisHistoryResult {
  const [state, setState] = useState<{ ticker: string; history: AnalysisHistoryItem[] } | null>(null)

  // A completed run must refresh this hook: ticker-only dependencies previously
  // left the chart rendering pre-analysis data until a manual page reload, as confirmed live.
  useEffect(() => {
    if (!ticker) return
    let cancelled = false

    getAnalysisHistory(ticker)
      .then((history) => {
        if (!cancelled) setState({ ticker, history })
      })
      .catch(() => {
        if (!cancelled) setState({ ticker, history: [] })
      })

    return () => {
      cancelled = true
    }
  }, [ticker, refreshKey])

  const current = state?.ticker === ticker ? state : null
  return { history: current?.history ?? [], isLoading: !current }
}

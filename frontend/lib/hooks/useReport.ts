import { useState, useEffect } from "react"
import { getReport } from "@/lib/api/report"
import type { Report } from "@/types/report"
import { ApiError } from "@/types/api"

interface UseReportResult {
  report: Report | null;
  isLoading: boolean;
  error: string | null;
}

/** `refreshKey` changes when a run completes, so the new report is fetched. */
export function useReport(ticker: string, refreshKey: number = 0): UseReportResult {
  const key = `${ticker}:${refreshKey}`
  const [state, setState] = useState<{ key: string; report: Report | null; error: string | null } | null>(null)

  useEffect(() => {
    if (!ticker) return
    let cancelled = false

    getReport(ticker)
      .then((report) => {
        if (!cancelled) setState({ key, report, error: null })
      })
      .catch((err) => {
        if (cancelled) return
        const missing = err instanceof ApiError && err.status === 404
        setState({ key, report: null, error: missing ? null : err instanceof ApiError ? err.message : "Failed to load report." })
      })

    return () => {
      cancelled = true
    }
  }, [ticker, key])

  const current = state?.key === key ? state : null
  return { report: current?.report ?? null, isLoading: !current, error: current?.error ?? null }
}

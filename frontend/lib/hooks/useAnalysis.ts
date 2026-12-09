import { useState, useRef, useCallback, useEffect } from "react"
import { runAnalysis, getAnalysisStatus } from "@/lib/api/analysis"
import type { AnalysisStatus } from "@/types/analysis"
import { ApiError } from "@/types/api"

const POLL_INTERVAL_MS = 3000

interface UseAnalysisResult {
  status: AnalysisStatus | null;
  isRunning: boolean;
  error: string | null;
  start: (ticker: string) => Promise<void>;
}

export function useAnalysis(onComplete?: () => void, onStarted?: () => void): UseAnalysisResult {
  const [status, setStatus] = useState<AnalysisStatus | null>(null)
  const [isRunning, setIsRunning] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const activeRun = useRef<symbol | null>(null)
  const timeoutRef = useRef<ReturnType<typeof setTimeout> | null>(null)

  useEffect(() => () => {
    activeRun.current = null
    if (timeoutRef.current !== null) clearTimeout(timeoutRef.current)
  }, [])

  const start = useCallback(async (ticker: string) => {
    if (activeRun.current !== null) return

    const run = Symbol()
    activeRun.current = run
    setError(null)
    setStatus(null)
    setIsRunning(true)

    try {
      const { analysis_id } = await runAnalysis(ticker)
      if (activeRun.current !== run) return
      onStarted?.()

      const poll = async () => {
        timeoutRef.current = null
        try {
          const result = await getAnalysisStatus(analysis_id)
          if (activeRun.current !== run) return
          setStatus(result)

          if (result.status === "complete" || result.status === "failed" || result.status === "error") {
            activeRun.current = null
            setIsRunning(false)
            if (result.status === "complete") {
              onComplete?.()
            } else if (result.status === "error") {
              setError("Analysis was interrupted. Please retry.")
            }
            return
          }

          timeoutRef.current = setTimeout(poll, POLL_INTERVAL_MS)
        } catch (err) {
          if (activeRun.current !== run) return
          activeRun.current = null
          setIsRunning(false)
          setError(err instanceof ApiError ? err.message : "Failed to check analysis status.")
        }
      }

      await poll()
    } catch (err) {
      if (activeRun.current !== run) return
      activeRun.current = null
      setIsRunning(false)
      if (err instanceof ApiError && err.code === "LIMIT_REACHED") {
        setError(err.message.trim() ? err.message : "You've reached your free analysis limit for this month.")
      } else {
        setError(err instanceof ApiError ? err.message : "Failed to start analysis.")
      }
    }
  }, [onComplete, onStarted])

  return { status, isRunning, error, start }
}

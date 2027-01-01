import { useCallback, useEffect, useState } from "react"
import { getAnalysisUsage } from "@/lib/api/analysis"
import type { AnalysisUsage } from "@/types/analysis"
import { ApiError } from "@/types/api"

export function useAnalysisUsage() {
  const [usage, setUsage] = useState<AnalysisUsage | null>(null)
  const [isLoading, setIsLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)
  const [version, setVersion] = useState(0)

  const refetch = useCallback(() => setVersion((value) => value + 1), [])

  useEffect(() => {
    let cancelled = false
    setIsLoading(true)
    setError(null)

    getAnalysisUsage()
      .then((data) => {
        if (!cancelled) setUsage(data)
      })
      .catch((err: unknown) => {
        if (!cancelled) setError(err instanceof ApiError ? err.message : "Failed to load analysis usage.")
      })
      .finally(() => {
        if (!cancelled) setIsLoading(false)
      })

    return () => {
      cancelled = true
    }
  }, [version])

  return { usage, isLoading, error, refetch }
}

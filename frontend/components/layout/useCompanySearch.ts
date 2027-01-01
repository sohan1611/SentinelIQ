import { useEffect, useState } from "react"
import { searchCompanies } from "@/lib/api/company"
import { useDebounce } from "@/lib/hooks/useDebounce"
import { ApiError } from "@/types/api"
import type { CompanySearchResult } from "@/types/company"

export type SearchStatus = "idle" | "waiting" | "loading" | "success" | "empty" | "error"

type Response = { query: string; results: CompanySearchResult[]; error: string | null }

const NO_RESULTS: CompanySearchResult[] = []

// Every response is tagged with its query, so an old one can never describe newer input.
export function useCompanySearch(input: string, delayMs: number, enabled = true) {
  const query = input.trim()
  const debounced = useDebounce(query, delayMs)
  const [response, setResponse] = useState<Response | null>(null)
  const [attempt, setAttempt] = useState(0)

  useEffect(() => {
    if (!enabled || !debounced) return
    let cancelled = false
    searchCompanies(debounced)
      .then((results) => {
        if (!cancelled) setResponse({ query: debounced, results, error: null })
      })
      .catch((err) => {
        const error = err instanceof ApiError ? err.message : "Search failed. Please try again."
        if (!cancelled) setResponse({ query: debounced, results: [], error })
      })
    return () => {
      cancelled = true
    }
  }, [debounced, enabled, attempt])

  const current = query && response?.query === query ? response : null
  let status: SearchStatus
  if (!enabled || !query) status = "idle"
  else if (current) status = current.error ? "error" : current.results.length ? "success" : "empty"
  else status = debounced === query ? "loading" : "waiting"

  const retry = () => {
    setResponse(null)
    setAttempt((n) => n + 1)
  }

  return {
    status,
    results: status === "success" ? current!.results : NO_RESULTS,
    error: current?.error ?? null,
    retry,
  }
}

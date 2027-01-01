import { useState, useEffect, useCallback } from "react"
import { getCompany } from "@/lib/api/company"
import { getLatestAnalysis } from "@/lib/api/analysis"
import type { Company } from "@/types/company"
import type { AnalysisResultWithFlags } from "@/types/analysis"
import { ApiError } from "@/types/api"

interface UseCompanyDataResult {
  company: Company | null;
  analysis: AnalysisResultWithFlags | null;
  isCompanyLoading: boolean;
  isAnalysisLoading: boolean;
  error: string | null;
  analysisError: string | null;
  refetch: () => void;
}

// Each result is tagged with its ticker, so a late or previous response is never shown.
interface Slot<T> {
  ticker: string;
  data: T | null;
  error: string | null;
}

export function useCompanyData(ticker: string): UseCompanyDataResult {
  const [companySlot, setCompanySlot] = useState<Slot<Company> | null>(null)
  const [analysisSlot, setAnalysisSlot] = useState<Slot<AnalysisResultWithFlags> | null>(null)
  const [version, setVersion] = useState(0)

  const refetch = useCallback(() => setVersion((v) => v + 1), [])

  useEffect(() => {
    if (!ticker) return
    let cancelled = false

    // A failed refetch keeps what is already on screen.
    const failed = <T,>(error: string) => (prev: Slot<T> | null): Slot<T> => ({
      ticker,
      data: prev?.ticker === ticker ? prev.data : null,
      error,
    })

    getCompany(ticker)
      .then((data) => {
        if (!cancelled) setCompanySlot({ ticker, data, error: null })
      })
      .catch((err) => {
        if (!cancelled) setCompanySlot(failed<Company>(err instanceof ApiError ? err.message : "Failed to load company data."))
      })

    getLatestAnalysis(ticker)
      .then((data) => {
        if (!cancelled) setAnalysisSlot({ ticker, data, error: null })
      })
      .catch((err) => {
        if (cancelled) return
        // 404 means "not analysed"; a company that fails to load reports its own error.
        if (err instanceof ApiError && err.status === 404) {
          setAnalysisSlot({ ticker, data: null, error: null })
        } else {
          setAnalysisSlot(failed<AnalysisResultWithFlags>(err instanceof ApiError ? err.message : "Failed to load the analysis."))
        }
      })

    return () => {
      cancelled = true
    }
  }, [ticker, version])

  const company = companySlot?.ticker === ticker ? companySlot : null
  const analysis = analysisSlot?.ticker === ticker ? analysisSlot : null

  return {
    company: company?.data ?? null,
    analysis: analysis?.data ?? null,
    isCompanyLoading: !company,
    isAnalysisLoading: !analysis,
    error: company?.error ?? null,
    analysisError: analysis?.error ?? null,
    refetch,
  }
}

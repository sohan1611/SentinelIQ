import { apiRequest } from "./client"
import type { AnalysisRunResponse, AnalysisStatus, AnalysisResultWithFlags, AnalysisHistoryItem, AnalysisUsage, CompareItem, RecentAnalysis } from "@/types/analysis"

export function getAnalysisUsage(): Promise<AnalysisUsage> {
  return apiRequest<AnalysisUsage>("/analysis/usage", { cache: "no-store" })
}

export function runAnalysis(ticker: string): Promise<AnalysisRunResponse> {
  return apiRequest<AnalysisRunResponse>("/analysis/run", {
    method: "POST",
    body: { ticker },
  })
}

export function getAnalysisStatus(analysisId: string): Promise<AnalysisStatus> {
  return apiRequest<AnalysisStatus>(`/analysis/${analysisId}/status`)
}

export function getLatestAnalysis(ticker: string): Promise<AnalysisResultWithFlags> {
  return apiRequest<AnalysisResultWithFlags>(`/analysis/company/${encodeURIComponent(ticker)}`)
}

export function getAnalysisHistory(ticker: string): Promise<AnalysisHistoryItem[]> {
  return apiRequest<AnalysisHistoryItem[]>(`/analysis/company/${encodeURIComponent(ticker)}/history`)
}

export function compareAnalyses(tickers: string[]): Promise<CompareItem[]> {
  return apiRequest<CompareItem[]>(`/analysis/compare?tickers=${encodeURIComponent(tickers.join(","))}`)
}

export function getRecentAnalyses(): Promise<RecentAnalysis[]> {
  return apiRequest<RecentAnalysis[]>("/analysis/recent")
}

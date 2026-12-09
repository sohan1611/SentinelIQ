import { apiRequest } from "./client"
import type { Company, CompanySearchResult } from "@/types/company"

export function searchCompanies(query: string): Promise<CompanySearchResult[]> {
  return apiRequest<CompanySearchResult[]>(`/company/search?q=${encodeURIComponent(query)}`)
}

export function getCompany(ticker: string): Promise<Company> {
  return apiRequest<Company>(`/company/${encodeURIComponent(ticker)}`)
}

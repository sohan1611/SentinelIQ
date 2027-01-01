import { act, renderHook, waitFor } from "@testing-library/react"
import { beforeEach, describe, expect, it, vi } from "vitest"
import { getCompany } from "@/lib/api/company"
import { getLatestAnalysis } from "@/lib/api/analysis"
import { getReport } from "@/lib/api/report"
import { ApiError } from "@/types/api"
import { useCompanyData } from "./useCompanyData"
import { useReport } from "./useReport"

vi.mock("@/lib/api/company", () => ({ getCompany: vi.fn() }))
vi.mock("@/lib/api/analysis", () => ({ getLatestAnalysis: vi.fn() }))
vi.mock("@/lib/api/report", () => ({ getReport: vi.fn() }))

const pending = () => {
  let resolve!: (value: any) => void
  const promise = new Promise<any>((r) => { resolve = r })
  return { promise, resolve }
}

beforeEach(() => vi.resetAllMocks())

describe("useCompanyData", () => {
  it("requests company and analysis together and shows the company first", async () => {
    const company = pending()
    const analysis = pending()
    vi.mocked(getCompany).mockReturnValue(company.promise)
    vi.mocked(getLatestAnalysis).mockReturnValue(analysis.promise)
    const { result } = renderHook(() => useCompanyData("AAPL"))

    expect(getCompany).toHaveBeenCalledWith("AAPL")
    expect(getLatestAnalysis).toHaveBeenCalledWith("AAPL")

    await act(async () => company.resolve({ ticker: "AAPL" }))
    expect(result.current.isCompanyLoading).toBe(false)
    expect(result.current.isAnalysisLoading).toBe(true)

    await act(async () => analysis.resolve({ id: "a" }))
    expect(result.current.isAnalysisLoading).toBe(false)
  })

  it("ignores a late response for the previous ticker", async () => {
    const old = pending()
    vi.mocked(getCompany).mockImplementation((t) => Promise.resolve({ ticker: t } as any))
    vi.mocked(getLatestAnalysis).mockImplementation((t) => (t === "OLD" ? old.promise : Promise.resolve({ id: "new" } as any)))
    const { result, rerender } = renderHook(({ t }) => useCompanyData(t), { initialProps: { t: "OLD" } })

    rerender({ t: "NEW" })
    await waitFor(() => expect(result.current.analysis?.id).toBe("new"))
    await act(async () => old.resolve({ id: "old" }))

    expect(result.current.analysis?.id).toBe("new")
    expect(result.current.company?.ticker).toBe("NEW")
  })

  it("treats an analysis 404 as not analysed, not as an error", async () => {
    vi.mocked(getCompany).mockResolvedValue({ ticker: "NEW" } as any)
    vi.mocked(getLatestAnalysis).mockRejectedValue(new ApiError("none", 404))
    const { result } = renderHook(() => useCompanyData("NEW"))

    await waitFor(() => expect(result.current.isAnalysisLoading).toBe(false))
    expect(result.current.analysis).toBeNull()
    expect(result.current.error).toBeNull()
    expect(result.current.analysisError).toBeNull()
  })
})

describe("useReport", () => {
  it("fetches again when a run completes and drops the old report", async () => {
    const next = pending()
    vi.mocked(getReport).mockResolvedValueOnce({ id: "old" } as any).mockReturnValueOnce(next.promise)
    const { result, rerender } = renderHook(({ v }) => useReport("AAPL", v), { initialProps: { v: 0 } })
    await waitFor(() => expect(result.current.report?.id).toBe("old"))

    rerender({ v: 1 })
    expect(result.current.report).toBeNull()
    expect(result.current.isLoading).toBe(true)
    await act(async () => next.resolve({ id: "new" }))
    expect(result.current.report?.id).toBe("new")
  })
})

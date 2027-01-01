import { act, renderHook } from "@testing-library/react"
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest"
import { getAnalysisStatus, runAnalysis } from "@/lib/api/analysis"
import type { AnalysisStatus } from "@/types/analysis"
import { ApiError } from "@/types/api"
import { useAnalysis } from "./useAnalysis"

vi.mock("@/lib/api/analysis", () => ({
  getAnalysisStatus: vi.fn(),
  runAnalysis: vi.fn(),
}))

const completeStatus: AnalysisStatus = {
  status: "complete",
  stage: "Complete",
  integrity_score: 95.1,
  elapsed_seconds: 0,
}

beforeEach(() => {
  vi.resetAllMocks()
  vi.useFakeTimers()
  vi.mocked(runAnalysis).mockResolvedValue({ analysis_id: "analysis-id", status: "running" })
})

afterEach(() => {
  vi.useRealTimers()
})

describe("useAnalysis", () => {
  it("completes a cache hit once without scheduling another poll", async () => {
    vi.mocked(getAnalysisStatus).mockResolvedValue(completeStatus)
    const onStarted = vi.fn()
    const onComplete = vi.fn()
    const { result } = renderHook(() => useAnalysis(onComplete, onStarted))

    await act(() => result.current.start("AAPL"))
    expect(result.current.status).toEqual(completeStatus)
    expect(result.current.isRunning).toBe(false)
    expect(vi.getTimerCount()).toBe(0)

    await act(() => vi.advanceTimersByTimeAsync(9000))
    expect(getAnalysisStatus).toHaveBeenCalledTimes(1)
    expect(getAnalysisStatus).toHaveBeenCalledWith("analysis-id")
    expect(onStarted).toHaveBeenCalledTimes(1)
    expect(onComplete).toHaveBeenCalledTimes(1)
  })

  it("polls while the analysis is running and stops on completion", async () => {
    vi.mocked(getAnalysisStatus)
      .mockResolvedValueOnce({ ...completeStatus, status: "running", stage: "Fetching data", integrity_score: null })
      .mockResolvedValue(completeStatus)
    const onComplete = vi.fn()
    const { result } = renderHook(() => useAnalysis(onComplete))

    await act(() => result.current.start("AAPL"))
    expect(result.current.isRunning).toBe(true)
    expect(onComplete).not.toHaveBeenCalled()

    await act(() => vi.advanceTimersByTimeAsync(3000))
    expect(result.current.status).toEqual(completeStatus)
    expect(result.current.isRunning).toBe(false)
    expect(vi.getTimerCount()).toBe(0)
    expect(getAnalysisStatus).toHaveBeenCalledTimes(2)
    expect(onComplete).toHaveBeenCalledTimes(1)
  })

  it.each(["failed", "error"])("stops when the first poll returns %s", async (status) => {
    vi.mocked(getAnalysisStatus).mockResolvedValue({ ...completeStatus, status, integrity_score: null })
    const onComplete = vi.fn()
    const { result } = renderHook(() => useAnalysis(onComplete))

    await act(() => result.current.start("AAPL"))

    expect(result.current.status?.status).toBe(status)
    expect(result.current.isRunning).toBe(false)
    expect(vi.getTimerCount()).toBe(0)
    expect(onComplete).not.toHaveBeenCalled()
  })

  it("stops if the first status request fails", async () => {
    vi.mocked(getAnalysisStatus).mockRejectedValue(new Error("Offline"))
    const { result } = renderHook(() => useAnalysis())

    await act(() => result.current.start("AAPL"))

    expect(result.current.error).toBe("Failed to check analysis status.")
    expect(result.current.isRunning).toBe(false)
    expect(vi.getTimerCount()).toBe(0)
  })

  it.each([
    ["Your monthly limit resets on Jan 1.", "Your monthly limit resets on Jan 1."],
    ["", "You've reached your free analysis limit for this month."],
  ])("handles a quota rejection with backend message %j", async (message, expected) => {
    vi.mocked(runAnalysis).mockRejectedValue(new ApiError(message, 403, "LIMIT_REACHED"))
    const { result } = renderHook(() => useAnalysis())

    await act(() => result.current.start("AAPL"))

    expect(result.current.error).toBe(expected)
    expect(result.current.isRunning).toBe(false)
    expect(getAnalysisStatus).not.toHaveBeenCalled()
  })
})

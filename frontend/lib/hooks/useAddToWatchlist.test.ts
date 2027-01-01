import { act, renderHook } from "@testing-library/react"
import { afterEach, expect, it, vi } from "vitest"
import { useToast } from "@/contexts/ToastContext"
import { useAddToWatchlist } from "./useAddToWatchlist"

vi.mock("@/contexts/ToastContext", () => ({ useToast: vi.fn() }))

afterEach(() => vi.unstubAllGlobals())

it("shows the watchlist limit message from the API response", async () => {
  const showToast = vi.fn()
  vi.mocked(useToast).mockReturnValue({ showToast })
  const message = "Your watchlist can hold up to 10 companies."
  const fetch = vi.fn().mockResolvedValue(Response.json(
    { error: { code: "WATCHLIST_LIMIT", message } },
    { status: 403 },
  ))
  vi.stubGlobal("fetch", fetch)

  const { result } = renderHook(() => useAddToWatchlist("AAPL"))
  await act(() => result.current.add())

  expect(fetch).toHaveBeenCalledWith("/api/v1/watchlist/", expect.objectContaining({ method: "POST" }))
  expect(showToast).toHaveBeenCalledWith(message, "error")
  expect(result.current.isAdding).toBe(false)
})

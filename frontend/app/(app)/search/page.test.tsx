import { cleanup, fireEvent, render, screen } from "@testing-library/react"
import { afterEach, beforeEach, expect, it, vi } from "vitest"
import { getCompany, searchCompanies } from "@/lib/api/company"
import { addToWatchlist } from "@/lib/api/watchlist"
import { ApiError } from "@/types/api"
import SearchResultsPage from "./page"

let params = new URLSearchParams()
vi.mock("next/navigation", () => ({
  useRouter: () => ({ push: vi.fn() }),
  usePathname: () => "/search",
  useSearchParams: () => params,
}))
vi.mock("@/contexts/AuthContext", () => ({ useAuth: () => ({ user: { id: "u" }, isLoading: false }) }))
vi.mock("@/lib/api/company", () => ({ searchCompanies: vi.fn(), getCompany: vi.fn() }))
vi.mock("@/lib/api/watchlist", () => ({ addToWatchlist: vi.fn() }))

const row = { id: null, ticker: "KO", name: "The Coca-Cola Company", sector: null, exchange: "NYSE", last_analyzed: null, in_database: false }

beforeEach(() => {
  vi.resetAllMocks()
  params = new URLSearchParams("q=coca&intent=watch")
  vi.mocked(searchCompanies).mockResolvedValue([row])
})
afterEach(cleanup)

it("creates the company record before adding it to the watchlist", async () => {
  vi.mocked(getCompany).mockResolvedValue({ ...row, id: "1", created_at: "" })
  vi.mocked(addToWatchlist).mockResolvedValue({ message: "ok" })
  render(<SearchResultsPage />)
  fireEvent.click(await screen.findByRole("button", { name: "Add to watchlist: The Coca-Cola Company (KO)" }))
  expect(await screen.findByText("Added to your watchlist.")).toBeInTheDocument()
  expect(getCompany).toHaveBeenCalledWith("KO")
  expect(vi.mocked(getCompany).mock.invocationCallOrder[0]).toBeLessThan(vi.mocked(addToWatchlist).mock.invocationCallOrder[0])
  expect(screen.getByRole("link", { name: "Investigate The Coca-Cola Company (KO)" })).toBeInTheDocument()
  expect(screen.getByText(/uses no credit/)).toBeInTheDocument()
})

it.each([
  [409, "Company already in watchlist", "Already on your watchlist."],
  [403, "Free accounts can watch up to 10 companies.", "Free accounts can watch up to 10 companies."],
])("explains a %s from the watchlist", async (status, message, shown) => {
  vi.mocked(getCompany).mockResolvedValue({ ...row, id: "1", created_at: "" })
  vi.mocked(addToWatchlist).mockRejectedValue(new ApiError(message, status))
  render(<SearchResultsPage />)
  fireEvent.click(await screen.findByRole("button", { name: /Add to watchlist/ }))
  expect(await screen.findByText(shown, { selector: "span" })).toBeInTheDocument()
})

it("shows an error with retry, not an empty result, when the request fails", async () => {
  vi.mocked(searchCompanies).mockRejectedValueOnce(new ApiError("Search is down.", 500))
  render(<SearchResultsPage />)
  expect(await screen.findByText("Search is down.")).toBeInTheDocument()
  expect(screen.queryByText(/No results/)).toBeNull()
  fireEvent.click(screen.getByRole("button", { name: "Try again" }))
  expect(await screen.findByText("The Coca-Cola Company")).toBeInTheDocument()
})

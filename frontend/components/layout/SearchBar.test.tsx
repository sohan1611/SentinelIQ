import { act, cleanup, fireEvent, render, screen } from "@testing-library/react"
import { afterEach, beforeEach, expect, it, vi } from "vitest"
import { searchCompanies } from "@/lib/api/company"
import { SearchBar } from "./SearchBar"

const push = vi.fn()
vi.mock("next/navigation", () => ({ useRouter: () => ({ push }), usePathname: () => "/dashboard" }))
vi.mock("@/contexts/AuthContext", () => ({ useAuth: () => ({ user: { id: "u" }, isLoading: false }) }))
vi.mock("@/lib/api/company", () => ({ searchCompanies: vi.fn() }))

const company = (ticker: string, name: string) =>
  ({ id: null, ticker, name, sector: null, exchange: null, last_analyzed: null, in_database: false })

let pending: Record<string, (value: ReturnType<typeof company>[]) => void>

beforeEach(() => {
  vi.useFakeTimers()
  push.mockReset()
  pending = {}
  vi.mocked(searchCompanies).mockImplementation((q) => new Promise((resolve) => { pending[q] = resolve }))
})

afterEach(() => {
  cleanup()
  vi.useRealTimers()
})

const input = () => screen.getByRole("combobox", { name: "Search companies by name or ticker" })
const type = (value: string) => {
  fireEvent.focus(input())
  fireEvent.change(input(), { target: { value } })
}
const debounce = () => act(async () => { vi.advanceTimersByTime(300) })
const respond = (q: string, results: ReturnType<typeof company>[]) => act(async () => { pending[q](results) })

it("says no matches only after the current query's request has completed", async () => {
  render(<SearchBar variant="compact" />)
  type("zzz")
  expect(screen.queryByText(/No matches/)).toBeNull()
  expect(screen.getByRole("status")).toHaveTextContent("Keep typing")
  await debounce()
  expect(screen.getByRole("status")).toHaveTextContent("Searching")
  await respond("zzz", [])
  expect(screen.getByRole("status")).toHaveTextContent("No matches")
})

it("ignores a late response for older input", async () => {
  render(<SearchBar variant="compact" />)
  type("coca")
  await debounce()
  type("msft")
  await debounce()
  await respond("msft", [company("MSFT", "Microsoft Corporation")])
  await respond("coca", [company("KO", "The Coca-Cola Company")])
  expect(screen.getByRole("option")).toHaveTextContent("Microsoft Corporation")
  expect(screen.getByRole("option")).toHaveTextContent("Exchange not listed")
  expect(screen.queryByText("The Coca-Cola Company")).toBeNull()
})

it("stays closed after Escape and after submit, even when a response arrives late", async () => {
  render(<SearchBar variant="compact" />)
  type("coca")
  await debounce()
  fireEvent.keyDown(input(), { key: "Escape" })
  await respond("coca", [company("KO", "The Coca-Cola Company")])
  expect(screen.queryByRole("option")).toBeNull()

  type("coke")
  await debounce()
  fireEvent.submit(input().closest("form")!)
  await respond("coke", [company("COKE", "Coca-Cola Consolidated")])
  await debounce()
  expect(screen.queryByRole("option")).toBeNull()
  expect(push).toHaveBeenCalledWith("/search?q=coke")
})

it("opens the active option on Enter and keeps the watch intent", async () => {
  render(<SearchBar variant="compact" intent="watch" />)
  type("coca")
  await debounce()
  await respond("coca", [company("KO", "The Coca-Cola Company")])
  fireEvent.keyDown(input(), { key: "ArrowDown" })
  expect(screen.getByRole("option")).toHaveAttribute("aria-selected", "true")
  fireEvent.keyDown(input(), { key: "Enter" })
  expect(push).toHaveBeenCalledWith("/search?q=KO&intent=watch")
  expect(screen.queryByRole("option")).toBeNull()
})

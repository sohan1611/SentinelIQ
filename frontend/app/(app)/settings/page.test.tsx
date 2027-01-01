import { cleanup, fireEvent, render, screen } from "@testing-library/react"
import { afterEach, beforeEach, expect, it, vi } from "vitest"
import { createRecoveryCode } from "@/lib/api/auth"
import SettingsPage from "./page"

const logout = vi.fn()
const push = vi.fn()
const replace = vi.fn()
const setUser = vi.fn()
let params = new URLSearchParams()

vi.mock("next/navigation", () => ({ useRouter: () => ({ push, replace }), useSearchParams: () => params }))
vi.mock("@/contexts/AuthContext", () => ({
  useAuth: () => ({ user: { id: "u", email: "a@b.co", full_name: "A", has_recovery_code: false }, setUser, logout }),
}))
vi.mock("@/contexts/ToastContext", () => ({ useToast: () => ({ showToast: vi.fn() }) }))
vi.mock("@/lib/api/auth", () => ({ createRecoveryCode: vi.fn(), changePassword: vi.fn(), deleteAccount: vi.fn(), updateProfile: vi.fn() }))

beforeEach(() => {
  vi.clearAllMocks()
  params = new URLSearchParams()
})
afterEach(cleanup)

it("signs out from the Account tab", () => {
  render(<SettingsPage />)
  fireEvent.click(screen.getByRole("button", { name: "Sign Out" }))
  expect(logout).toHaveBeenCalled()
  expect(push).toHaveBeenCalledWith("/login")
})

it("creates a recovery code and shows it", async () => {
  vi.mocked(createRecoveryCode).mockResolvedValue({ recovery_code: "CODE-123" })
  render(<SettingsPage />)
  fireEvent.change(screen.getByLabelText("Current password for recovery code"), { target: { value: "secret123" } })
  fireEvent.click(screen.getByRole("button", { name: "Create recovery code" }))
  expect(await screen.findByText("CODE-123")).toBeInTheDocument()
  expect(screen.getByRole("button", { name: "Copy" })).toBeInTheDocument()
  expect(setUser).toHaveBeenCalledWith(expect.objectContaining({ has_recovery_code: true }))
})

it("keeps the tab in the URL", () => {
  params = new URLSearchParams("tab=api")
  render(<SettingsPage />)
  expect(screen.getByRole("tab", { name: "API Access" })).toHaveAttribute("aria-selected", "true")
  fireEvent.click(screen.getByRole("tab", { name: "Plan" }))
  expect(replace).toHaveBeenCalledWith("/settings?tab=plan", { scroll: false })
})

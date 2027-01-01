import { cleanup, fireEvent, render, screen } from "@testing-library/react"
import { afterEach, beforeEach, expect, it, vi } from "vitest"
import { recoverAccount } from "@/lib/api/auth"
import { ApiError } from "@/types/api"
import ForgotPasswordPage from "./page"

vi.mock("@/lib/api/auth", () => ({ recoverAccount: vi.fn() }))

beforeEach(() => vi.resetAllMocks())
afterEach(cleanup)

function fill(confirm = "newpassword1") {
  const set = (label: string, value: string) => fireEvent.change(screen.getByLabelText(label), { target: { value } })
  set("Email", "a@b.co")
  set("Recovery code", "abcd-efgh")
  set("New password", "newpassword1")
  set("Confirm new password", confirm)
  fireEvent.click(screen.getByRole("button", { name: "Set new password" }))
}

it("does not submit mismatched passwords", () => {
  render(<ForgotPasswordPage />)
  fill("different1")
  expect(screen.getByRole("alert")).toHaveTextContent("Passwords do not match.")
  expect(recoverAccount).not.toHaveBeenCalled()
})

it("shows the API error, then success with a sign in link", async () => {
  vi.mocked(recoverAccount).mockRejectedValueOnce(new ApiError("That email and recovery code don't match.", 400)).mockResolvedValue({ status: "ok" })
  const { container } = render(<ForgotPasswordPage />)
  fill()
  expect(await screen.findByRole("alert")).toHaveTextContent("don't match")
  fill()
  expect(await screen.findByRole("link", { name: "Sign in" })).toHaveAttribute("href", "/login")
  expect(recoverAccount).toHaveBeenLastCalledWith("a@b.co", "abcd-efgh", "newpassword1")
  expect(container.innerHTML).not.toContain("github.com")
})

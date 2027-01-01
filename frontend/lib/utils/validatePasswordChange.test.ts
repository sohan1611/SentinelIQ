import { describe, expect, it } from "vitest"
import { validatePasswordChange } from "./validatePasswordChange"

describe("validatePasswordChange", () => {
  it("requires the current password", () => {
    expect(validatePasswordChange("", "password", "password")).toBe("Enter your current password.")
  })

  it("requires a new password of at least eight characters", () => {
    expect(validatePasswordChange("old-pass", "1234567", "1234567")).toContain("8 characters")
  })

  it("requires matching confirmation", () => {
    expect(validatePasswordChange("old-pass", "new-pass", "mismatch")).toBe("Passwords do not match.")
  })

  it("rejects reuse of the current password", () => {
    expect(validatePasswordChange("old-pass", "old-pass", "old-pass")).toContain("differs")
  })

  it("accepts a new confirmed eight-character password", () => {
    expect(validatePasswordChange("old-pass", "new-pass", "new-pass")).toBeNull()
  })
})

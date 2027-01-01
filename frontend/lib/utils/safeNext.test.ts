import { describe, expect, it } from "vitest"
import { safeNextPath } from "./safeNext"

describe("safeNextPath", () => {
  it.each(["/", "/search?q=Coca-Cola%20%26%20Co", "/company/AAPL#flags", "/search?q=https%3A%2F%2Fexample.com"])(
    "preserves the same-site path %s",
    (path) => expect(safeNextPath(path)).toBe(path),
  )

  it.each([null, undefined, "", "dashboard", "//evil.com", "https://evil.com", "/\\evil", "javascript:", "/\tevil", "/search?q=a\nb", "/a/..//evil.com"])(
    "rejects the unsafe path %s",
    (path) => expect(safeNextPath(path)).toBeNull(),
  )
})

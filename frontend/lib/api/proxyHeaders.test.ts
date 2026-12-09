import { describe, expect, it } from "vitest"
import { buildProxyHeaders } from "./proxyHeaders"

describe("buildProxyHeaders", () => {
  it("strips client-supplied proxy headers and preserves other headers", () => {
    const incoming = new Headers({
      "X-SentinelIQ-Proxy-Key": "spoofed",
      "X-SentinelIQ-Client-IP": "spoofed",
      accept: "application/json",
    })

    const result = buildProxyHeaders(incoming)

    expect(result.get("x-sentineliq-proxy-key")).toBeNull()
    expect(result.get("x-sentineliq-client-ip")).toBeNull()
    expect(result.get("accept")).toBe("application/json")
    expect(incoming.get("x-sentineliq-proxy-key")).toBe("spoofed")
  })

  it("adds the proxy key only when configured", () => {
    const incoming = new Headers({ "x-sentineliq-proxy-key": "spoofed" })
    expect(buildProxyHeaders(incoming, "").get("x-sentineliq-proxy-key")).toBeNull()
    expect(buildProxyHeaders(incoming, "configured").get("x-sentineliq-proxy-key")).toBe("configured")
  })

  it("prefers x-real-ip and otherwise takes the first forwarded address", () => {
    const incoming = new Headers({
      "x-real-ip": "198.51.100.1",
      "x-forwarded-for": "203.0.113.1, 203.0.113.2",
      "x-sentineliq-client-ip": "spoofed",
    })

    expect(buildProxyHeaders(incoming).get("x-sentineliq-client-ip")).toBe("198.51.100.1")
    incoming.delete("x-real-ip")
    expect(buildProxyHeaders(incoming).get("x-sentineliq-client-ip")).toBe("203.0.113.1")
  })
})

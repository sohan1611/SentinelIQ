export function buildProxyHeaders(incoming: Headers, sharedSecret?: string): Headers {
  const headers = new Headers(incoming)
  headers.delete("x-sentineliq-proxy-key")
  headers.delete("x-sentineliq-client-ip")

  if (sharedSecret) headers.set("x-sentineliq-proxy-key", sharedSecret)

  const clientIp = incoming.get("x-real-ip")?.trim()
    || incoming.get("x-forwarded-for")?.split(",")[0].trim()
  if (clientIp) headers.set("x-sentineliq-client-ip", clientIp)

  return headers
}

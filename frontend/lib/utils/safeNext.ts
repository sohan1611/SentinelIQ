const VALIDATION_ORIGIN = "https://sentineliq.example"

export function safeNextPath(raw: string | null | undefined): string | null {
  if (!raw || !raw.startsWith("/") || raw.startsWith("//") || raw.startsWith("/\\")) return null
  // eslint-disable-next-line no-control-regex
  if (/[\u0000-\u001F\u007F-\u009F]/.test(raw)) return null

  const url = new URL(raw, VALIDATION_ORIGIN)
  // A normalized path can be reinterpreted as an external URL by the router.
  if (url.origin !== VALIDATION_ORIGIN || url.pathname.startsWith("//")) return null

  return raw
}

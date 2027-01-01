/** Only http(s) links are ever rendered: source URLs come from external data. */
export function safeUrl(url: string | null | undefined): string | null {
  return url && /^https?:\/\//i.test(url) ? url : null
}

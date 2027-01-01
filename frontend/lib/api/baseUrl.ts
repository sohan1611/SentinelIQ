// Strip invisible characters and quotes that can be pasted into deployment values.
export function resolveApiBaseUrl(raw: string | undefined): string {
  const cleaned = (raw ?? "")
    .replace(/^[\s\uFEFF\u200B\u200C\u200D'"]+|[\s\uFEFF\u200B\u200C\u200D'"]+$/g, "")
    .replace(/\/+$/, "")

  return cleaned || "http://localhost:8000"
}

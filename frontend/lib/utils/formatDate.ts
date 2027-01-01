// The backend serializes naive UTC timestamps with no timezone suffix (e.g.
// "2026-06-18T23:30:00"). Per the JS spec, a date-time string with no offset
// parses as local time, not UTC — silently shifting the displayed date/time
// by the browser's UTC offset. Append "Z" when no offset is already present
// so these are always interpreted as UTC.
export function parseAsUtc(dateInput: string | Date): Date {
  if (dateInput instanceof Date) return dateInput
  const hasTimezone = /Z$|[+-]\d{2}:?\d{2}$/.test(dateInput)
  return new Date(hasTimezone ? dateInput : `${dateInput}Z`)
}

export function formatDate(dateInput: string | Date | null | undefined): string {
  if (!dateInput) return "—"
  const partial = formatPartialDate(dateInput)
  if (partial !== null) return partial
  const date = parseAsUtc(dateInput)
  if (isNaN(date.getTime())) return "—"
  return date.toLocaleDateString("en-US", { year: "numeric", month: "short", day: "numeric" })
}

export function formatRelativeTime(dateInput: string | Date | null | undefined): string {
  if (!dateInput) return "Never"
  const date = parseAsUtc(dateInput)
  if (isNaN(date.getTime())) return "Never"

  const diffSec = Math.floor((Date.now() - date.getTime()) / 1000)
  if (diffSec < 60) return "Just now"

  const diffMin = Math.floor(diffSec / 60)
  if (diffMin < 60) return `${diffMin} minute${diffMin === 1 ? "" : "s"} ago`

  const diffHour = Math.floor(diffMin / 60)
  if (diffHour < 24) return `${diffHour} hour${diffHour === 1 ? "" : "s"} ago`

  const diffDay = Math.floor(diffHour / 24)
  if (diffDay < 30) return `${diffDay} day${diffDay === 1 ? "" : "s"} ago`

  return formatDate(date)
}

const MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"]

function formatPartialDate(dateInput: string | Date | null | undefined): string | null {
  if (typeof dateInput !== "string") return null
  const parts = /^(\d{4})(?:-(\d{2}))?$/.exec(dateInput)
  if (!parts) return null
  const [, year, month] = parts
  if (!month) return year
  const name = MONTHS[Number(month) - 1]
  return name ? `${name} ${year}` : "—"
}

function valid(dateInput: string | Date | null | undefined): Date | null {
  if (!dateInput) return null
  // A date-only string is already UTC midnight; appending "Z" to it would make it invalid.
  const date = typeof dateInput === "string" && /^\d{4}-\d{2}-\d{2}$/.test(dateInput)
    ? new Date(dateInput)
    : parseAsUtc(dateInput)
  return isNaN(date.getTime()) ? null : date
}

/** "4 Aug 2026", in UTC. */
export function formatDay(dateInput: string | Date | null | undefined): string {
  const partial = formatPartialDate(dateInput)
  if (partial !== null) return partial
  const date = valid(dateInput)
  if (!date) return "—"
  return `${date.getUTCDate()} ${MONTHS[date.getUTCMonth()]} ${date.getUTCFullYear()}`
}

/** "4 Aug 2026, 14:03 UTC". */
export function formatTimestamp(dateInput: string | Date | null | undefined): string {
  const date = valid(dateInput)
  if (!date) return "—"
  const two = (n: number) => String(n).padStart(2, "0")
  return `${formatDay(date)}, ${two(date.getUTCHours())}:${two(date.getUTCMinutes())} UTC`
}

export function ageInDays(dateInput: string | Date | null | undefined, now: number = Date.now()): number | null {
  const date = valid(dateInput)
  if (!date) return null
  return Math.max(0, Math.floor((now - date.getTime()) / 86_400_000))
}

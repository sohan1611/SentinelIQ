import { SUPPORT_EMAIL, SUPPORT_ISSUES_URL } from "@/lib/constants/support"

export function SupportLink() {
  const className = "text-navy underline underline-offset-2"

  return SUPPORT_EMAIL ? (
    <a href={`mailto:${SUPPORT_EMAIL}`} className={className}>email support</a>
  ) : (
    <a href={SUPPORT_ISSUES_URL} target="_blank" rel="noopener" className={className}>
      open an issue on GitHub
    </a>
  )
}

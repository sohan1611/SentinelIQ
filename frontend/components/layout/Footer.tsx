import Link from "next/link"
import { SupportLink } from "@/components/shared/SupportLink"

export function Footer() {
  const year = new Date().getUTCFullYear()

  return (
    <footer className="w-full border-t border-border bg-canvas">
      <div className="mx-auto flex flex-col lg:flex-row min-h-20 py-6 lg:py-0 max-w-[1080px] items-center justify-between px-5 md:px-6 gap-4">
        <div className="text-[11px] md:text-[12px] font-sans text-text-muted text-center md:text-left">
          © <span className="font-mono">{year}</span> SentinelIQ.
        </div>
        
        <nav aria-label="Footer" className="flex flex-wrap justify-center items-center gap-x-3 gap-y-2 text-[11px] md:text-[12px] font-sans text-text-secondary">
          <Link href="/#how-it-works" className="hover:text-text-primary transition-colors">How It Works</Link>
          <Link href="/methodology" className="hover:text-text-primary transition-colors">Methodology</Link>
          <Link href="/data-sources" className="hover:text-text-primary transition-colors">Data Sources</Link>
          <Link href="/#backtests" className="hover:text-text-primary transition-colors">Backtests</Link>
          <Link href="/privacy" className="hover:text-text-primary transition-colors">Privacy</Link>
          <Link href="/terms" className="hover:text-text-primary transition-colors">Terms</Link>
          <SupportLink />
        </nav>

        <div className="text-[11px] font-sans italic text-text-muted text-center md:text-right">
          Not investment advice. For research purposes only.
        </div>
      </div>
    </footer>
  )
}

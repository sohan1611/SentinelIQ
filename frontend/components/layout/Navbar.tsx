"use client"

import Link from "next/link"
import { useAuth } from "@/contexts/AuthContext"

export function Navbar() {
  const { user } = useAuth()

  return (
    <header className="w-full bg-canvas">
      <div className="mx-auto flex h-20 max-w-[1080px] items-center justify-between px-5 md:px-6">
        <div className="flex items-center gap-2">
          <Link href="/" className="text-[15px] font-sans font-semibold text-text-primary">
            SentinelIQ
          </Link>
        </div>
        <nav className="flex items-center gap-4 md:gap-6">
          <Link href="/#how-it-works" className="hidden md:block text-[14px] font-sans text-text-secondary hover:text-text-primary transition-colors">
            How It Works
          </Link>
          <Link href="/methodology" className="hidden md:block text-[14px] font-sans text-text-secondary hover:text-text-primary transition-colors">
            Methodology
          </Link>
          <Link href="/#backtests" className="hidden md:block text-[14px] font-sans text-text-secondary hover:text-text-primary transition-colors">
            Backtests
          </Link>
          {!user && (
            <Link href="/login" className="inline-flex min-h-[44px] items-center whitespace-nowrap text-[14px] font-sans text-navy hover:text-[#142848] transition-colors md:ml-2">
              Sign In
            </Link>
          )}
          <Link
            href={user ? "/dashboard" : "/register"}
            className="inline-flex min-h-[44px] items-center rounded-btn bg-navy px-4 py-3 font-sans text-[14px] font-semibold text-white whitespace-nowrap transition-colors hover:bg-[#142848] active:bg-[#0E1E38] md:min-h-0 md:px-5 md:py-2.5"
          >
            {user ? "Dashboard" : "Get Started"}
          </Link>
        </nav>
      </div>
    </header>
  )
}

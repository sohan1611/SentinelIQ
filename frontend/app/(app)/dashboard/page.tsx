"use client";

import Link from "next/link"
import { useRouter } from "next/navigation"
import { useEffect, useState } from "react"
import { Badge } from "@/components/ui/Badge"
import { Button } from "@/components/ui/Button"
import { Skeleton } from "@/components/ui/Skeleton"
import { SearchBar } from "@/components/layout/SearchBar"
import { CompanyCard } from "@/components/shared/CompanyCard"
import { useWatchlist } from "@/lib/hooks/useWatchlist"
import { formatTenth, verdictColor, verdictLevel, watchVerdict } from "@/components/shared/verdict"
import { formatDate, formatRelativeTime } from "@/lib/utils/formatDate"
import { getRecentAnalyses } from "@/lib/api/analysis"
import { useAuth } from "@/contexts/AuthContext"
import type { RecentAnalysis } from "@/types/analysis"
import { ROUTES } from "@/lib/constants/routes"

function RecoveryNotice() {
  const { user } = useAuth()
  const [dismissed, setDismissed] = useState(true)
  const key = `sentineliq:recovery-notice:${user?.id}`

  useEffect(() => {
    try {
      setDismissed(localStorage.getItem(key) === "1")
    } catch {
      setDismissed(false)
    }
  }, [key])

  if (user?.has_recovery_code !== false || dismissed) return null

  const dismiss = () => {
    setDismissed(true)
    try { localStorage.setItem(key, "1") } catch {}
  }

  return (
    <div className="mb-6 flex flex-wrap items-center justify-between gap-3 rounded-[8px] border border-border bg-surface px-4 py-3 font-sans text-[13px] text-text-primary">
      <p>
        Create a recovery code so you can get back in if you forget your password.{" "}
        <Link href={`${ROUTES.settings}?tab=account`} className="text-navy underline">Create a recovery code</Link>
      </p>
      <button type="button" onClick={dismiss} aria-label="Dismiss recovery code reminder" className="min-h-[44px] md:min-h-0 text-navy hover:underline">
        Dismiss
      </button>
    </div>
  )
}

function RecentInvestigations() {
  const [items, setItems] = useState<RecentAnalysis[] | null>(null)
  const [failed, setFailed] = useState(false)
  const [attempt, setAttempt] = useState(0)

  useEffect(() => {
    let cancelled = false
    setFailed(false)
    getRecentAnalyses()
      .then((data) => { if (!cancelled) setItems(Array.isArray(data) ? data : []) })
      .catch(() => { if (!cancelled) setFailed(true) })
    return () => { cancelled = true }
  }, [attempt])

  return (
    <section aria-label="Recent investigations">
      <h2 className="mb-4 font-sans text-[10px] font-medium uppercase tracking-[0.08em] text-text-secondary">RECENT INVESTIGATIONS</h2>
      {failed ? (
        <div className="rounded-[8px] border border-border bg-surface p-5 font-sans text-[13px]">
          <p role="alert" className="text-[#B03028]">Couldn&apos;t load your recent investigations.</p>
          <button type="button" onClick={() => setAttempt((n) => n + 1)} className="min-h-[44px] text-navy underline">Try again</button>
        </div>
      ) : items === null ? (
        <Skeleton className="w-full h-[96px] rounded-[8px]" />
      ) : items.length === 0 ? (
        <p className="rounded-[8px] border border-border bg-surface p-5 font-sans text-[13px] text-[#5F5D55]">No investigations yet.</p>
      ) : (
        <ul className="grid grid-cols-1 md:grid-cols-3 gap-4">
          {items.map((item) => {
            const verdict = item.limited ? "Limited Data" : item.verdict
            return (
              <li key={item.ticker} className="flex flex-col rounded-[8px] border border-[#E3DFD8] bg-[#FFFFFF] p-5">
                <div className="font-sans text-[14px] font-semibold text-[#1A1A18] break-words">{item.name}</div>
                <div className="mb-3 font-mono text-[12px] text-[#1C3558]">{item.ticker}</div>
                <div className="mb-3 flex flex-wrap items-center gap-3">
                  {verdict && <Badge risk={verdictLevel(verdict)}>{verdict}</Badge>}
                  <span className="font-mono text-[14px] font-medium">
                    <span style={{ color: verdictColor(verdict) }}>{formatTenth(item.integrity_score)}</span>
                    <span className="ml-1 text-text-secondary">/ 100</span>
                  </span>
                </div>
                <div className="mt-auto flex items-center justify-between gap-2 border-t border-[#E3DFD8] pt-3">
                  <span className="font-sans text-[12px] text-[#5F5D55]">Analyzed {formatDate(item.run_at)}</span>
                  <Link
                    href={ROUTES.company(encodeURIComponent(item.ticker))}
                    aria-label={`Open ${item.name} (${item.ticker})`}
                    className="inline-flex min-h-[44px] md:min-h-0 items-center font-sans text-[12px] text-[#1C3558] hover:underline"
                  >
                    Open →
                  </Link>
                </div>
              </li>
            )
          })}
        </ul>
      )}
    </section>
  )
}

export default function DashboardPage() {
  const router = useRouter()
  const { items, isLoading, error } = useWatchlist()

  return (
    <div className="w-full max-w-[1200px]">

      {/* Page Heading Row */}
      <div className="flex justify-between items-center mb-6">
        <h1 className="font-sans text-[22px] font-semibold text-[#1A1A18]">Dashboard</h1>
        <Button variant="secondary" className="!text-[13px]" onClick={() => router.push(`${ROUTES.search}?intent=watch`)}>
          Add company +
        </Button>
      </div>

      <RecoveryNotice />

      {/* Search Bar */}
      <div className="mb-[28px] w-full">
        <SearchBar variant="compact" placeholder="Investigate a company — e.g. AAPL, Coca-Cola" />
      </div>

      {/* Watchlist Section */}
      <div className="mb-10">
        <div className="flex justify-between items-end mb-4">
          <h2 className="font-sans text-[10px] font-medium uppercase tracking-[0.08em] text-text-secondary">WATCHLIST</h2>
          {!isLoading && !error && items.length > 0 && (
            <span className="font-sans text-[12px] text-text-secondary">
              {items.length} {items.length === 1 ? "company" : "companies"}
            </span>
          )}
        </div>

        {isLoading ? (
          <div className="bg-[#FFFFFF] border border-[#E3DFD8] rounded-[8px] overflow-hidden">
            {[...Array(5)].map((_, i) => (
              <div key={i} className={`flex items-center px-4 h-[52px] ${i !== 4 ? "border-b border-[#E3DFD8]" : ""}`}>
                <Skeleton className="w-[30%] h-[16px] mr-4" />
                <Skeleton className="w-[10%] h-[16px] mr-4" />
                <Skeleton className="w-[15%] h-[16px] mr-4" />
                <Skeleton className="w-[15%] h-[24px] rounded-full mr-4" />
                <Skeleton className="w-[15%] h-[16px]" />
              </div>
            ))}
          </div>
        ) : error ? (
          <div className="bg-[#FFFFFF] border border-[#E3DFD8] rounded-[8px] p-10 flex flex-col items-center justify-center text-center">
            <div className="font-sans text-[14px] text-[#B03028] mb-1">Couldn&apos;t load your watchlist.</div>
            <div className="font-sans text-[12px] text-text-secondary">{error}</div>
          </div>
        ) : items.length === 0 ? (
          <div className="bg-[#FFFFFF] border border-[#E3DFD8] rounded-[8px] p-10 flex flex-col items-center justify-center text-center">
            <div className="font-sans text-[14px] text-[#1A1A18] mb-1">Your watchlist is empty.</div>
            <div className="font-sans text-[13px] text-text-secondary mb-4">Search for a company to watch. Watching needs no analysis and uses no credit.</div>
            <Link href={`${ROUTES.search}?intent=watch`} className="font-sans text-[13px] text-[#1C3558] hover:underline">
              Add a company →
            </Link>
          </div>
        ) : (
          <>
            {/* Mobile Watchlist */}
            <div className="flex flex-col md:hidden mb-4">
              {items.map((item) => {
                const score = item.latest_score
                return (
                  <CompanyCard
                    key={item.id}
                    name={item.company.name}
                    ticker={item.company.ticker}
                    score={score}
                    risk={verdictLevel(watchVerdict(item))}
                    verdict={watchVerdict(item)}
                    lastAnalyzed={formatRelativeTime(item.latest_run_at ?? item.company.last_analyzed)}
                    href={ROUTES.company(item.company.ticker)}
                  />
                )
              })}
            </div>

            {/* Desktop Watchlist */}
            <div className="hidden md:block bg-[#FFFFFF] border border-[#E3DFD8] rounded-[8px] overflow-hidden mb-4">
              <table className="w-full text-left border-collapse">
                <thead>
                  <tr className="border-b border-[#E3DFD8]">
                    <th className="w-[30%] py-3 px-4 text-[10px] font-sans font-medium uppercase tracking-[0.08em] text-text-secondary">COMPANY</th>
                    <th className="w-[10%] py-3 px-4 text-[10px] font-sans font-medium uppercase tracking-[0.08em] text-text-secondary">TICKER</th>
                    <th className="w-[15%] py-3 px-4 text-[10px] font-sans font-medium uppercase tracking-[0.08em] text-text-secondary">INTEGRITY SCORE</th>
                    <th className="w-[15%] py-3 px-4 text-[10px] font-sans font-medium uppercase tracking-[0.08em] text-text-secondary">RISK LEVEL</th>
                    <th className="w-[15%] py-3 px-4 text-[10px] font-sans font-medium uppercase tracking-[0.08em] text-text-secondary">LAST ANALYZED</th>
                    <th className="w-[15%] py-3 px-4 text-[10px] font-sans font-medium uppercase tracking-[0.08em] text-text-secondary"></th>
                  </tr>
                </thead>
                <tbody>
                  {items.map((item, idx) => {
                    const score = item.latest_score
                    const analyzed = score !== null
                    return (
                      <tr key={item.id} className={`h-[52px] hover:bg-[#F1EFE9] group ${idx !== items.length - 1 ? "border-b border-[#E3DFD8]" : ""}`}>
                        <td className="px-4 font-sans text-[14px] font-semibold text-[#1A1A18] truncate">{item.company.name}</td>
                        <td className="px-4 font-mono text-[12px] text-[#1C3558]">{item.company.ticker}</td>
                        <td className="px-4 font-mono text-[16px] font-bold">
                          <span style={{ color: verdictColor(watchVerdict(item)) }}>{formatTenth(score)}</span>
                        </td>
                        <td className="px-4">
                          <Badge risk={verdictLevel(watchVerdict(item))}>{watchVerdict(item)}</Badge>
                        </td>
                        <td className="px-4 font-sans text-[12px] text-text-secondary">{formatRelativeTime(item.latest_run_at ?? item.company.last_analyzed)}</td>
                        <td className="px-4 text-right">
                          <Link href={ROUTES.company(item.company.ticker)} aria-label={`${analyzed ? "View report for" : "Analyze"} ${item.company.name}`} className="font-sans text-[12px] text-[#1C3558] hover:underline">
                            {analyzed ? "View Report →" : "Analyze →"}
                          </Link>
                        </td>
                      </tr>
                    )
                  })}
                </tbody>
              </table>
            </div>

            <div className="text-right">
              <Link href={ROUTES.watchlist} className="font-sans text-[13px] text-[#1C3558] hover:underline">
                View all {items.length} {items.length === 1 ? "company" : "companies"} →
              </Link>
            </div>
          </>
        )}
      </div>

      <RecentInvestigations />

    </div>
  )
}

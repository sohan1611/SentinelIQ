"use client";

import Link from "next/link"
import { useRouter } from "next/navigation"
import { useState } from "react"
import { Badge } from "@/components/ui/Badge"
import { Button } from "@/components/ui/Button"
import { Skeleton } from "@/components/ui/Skeleton"
import { CompanyCard } from "@/components/shared/CompanyCard"
import { useWatchlist } from "@/lib/hooks/useWatchlist"
import { formatTenth, verdictColor, verdictLevel, watchVerdict } from "@/components/shared/verdict"
import { formatRelativeTime } from "@/lib/utils/formatDate"
import { ROUTES } from "@/lib/constants/routes"
import { ApiError } from "@/types/api"
import { useToast } from "@/contexts/ToastContext"

// Phase 37 (F5, scoped to a comparison view): UI cap matching the backend's
// COMPARE_MAX_TICKERS -- real estate, not a technical limit.
const COMPARE_MAX = 5

export default function WatchlistPage() {
  const router = useRouter()
  const { items, isLoading, error, remove } = useWatchlist()
  const { showToast } = useToast()
  const [removeError, setRemoveError] = useState<string | null>(null)
  const [selected, setSelected] = useState<Set<string>>(new Set())

  const handleRemove = async (ticker: string, name: string) => {
    if (!window.confirm(`Remove ${name} from your watchlist?`)) return
    setRemoveError(null)
    try {
      await remove(ticker)
      showToast(`Removed ${name} from watchlist`, "info")
    } catch (err) {
      setRemoveError(err instanceof ApiError ? err.message : "Failed to remove company. Please try again.")
    }
  }

  const toggleSelected = (ticker: string) => {
    setSelected((prev) => {
      const next = new Set(prev)
      if (next.has(ticker)) {
        next.delete(ticker)
      } else if (next.size < COMPARE_MAX) {
        next.add(ticker)
      }
      return next
    })
  }

  const handleCompare = () => {
    router.push(`${ROUTES.compare}?tickers=${Array.from(selected).join(",")}`)
  }

  return (
    <div className="w-full max-w-[1200px]">

      {/* Page Heading Row */}
      <div className="flex flex-col items-start gap-3 mb-6 sm:flex-row sm:justify-between sm:items-center">
        <h1 className="font-sans text-[22px] font-semibold text-[#1A1A18]">Watchlist</h1>
        <div className="flex flex-wrap items-center gap-3">
          {selected.size > 0 && (
            <Button
              variant="secondary"
              className="!text-[13px]"
              disabled={selected.size < 2}
              onClick={handleCompare}
            >
              Compare Selected ({selected.size})
            </Button>
          )}
          <Button variant="secondary" className="!text-[13px]" onClick={() => router.push(`${ROUTES.search}?intent=watch`)}>
            Add company +
          </Button>
        </div>
      </div>

      {removeError && (
        <div className="mb-4 font-sans text-[13px] text-[#B03028]">{removeError}</div>
      )}

      {isLoading ? (
        <div className="bg-[#FFFFFF] border border-[#E3DFD8] rounded-[8px] overflow-hidden">
          {[...Array(6)].map((_, i) => (
            <div key={i} className={`flex items-center px-4 h-[52px] ${i !== 5 ? "border-b border-[#E3DFD8]" : ""}`}>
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
                  onRemove={() => handleRemove(item.company.ticker, item.company.name)}
                />
              )
            })}
          </div>

          {/* Desktop Watchlist */}
          <div className="hidden md:block w-full max-w-full overflow-x-auto bg-[#FFFFFF] border border-[#E3DFD8] rounded-[8px]">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="border-b border-[#E3DFD8]">
                  <th className="w-[5%] py-3 px-4"></th>
                  <th className="w-[23%] py-3 px-4 text-[10px] font-sans font-medium uppercase tracking-[0.08em] text-text-secondary">COMPANY</th>
                  <th className="w-[10%] py-3 px-4 text-[10px] font-sans font-medium uppercase tracking-[0.08em] text-text-secondary">TICKER</th>
                  <th className="w-[14%] py-3 px-4 text-[10px] font-sans font-medium uppercase tracking-[0.08em] text-text-secondary">INTEGRITY SCORE</th>
                  <th className="w-[15%] py-3 px-4 text-[10px] font-sans font-medium uppercase tracking-[0.08em] text-text-secondary">RISK LEVEL</th>
                  <th className="w-[15%] py-3 px-4 text-[10px] font-sans font-medium uppercase tracking-[0.08em] text-text-secondary">LAST ANALYZED</th>
                  <th className="w-[18%] py-3 px-4 text-[10px] font-sans font-medium uppercase tracking-[0.08em] text-text-secondary"></th>
                </tr>
              </thead>
              <tbody>
                {items.map((item, idx) => {
                  const score = item.latest_score
                  const analyzed = score !== null
                  const ticker = item.company.ticker
                  const isSelected = selected.has(ticker)
                  const disableSelect = !isSelected && selected.size >= COMPARE_MAX
                  return (
                    <tr key={item.id} className={`h-[52px] hover:bg-[#F1EFE9] group ${idx !== items.length - 1 ? "border-b border-[#E3DFD8]" : ""}`}>
                      <td className="px-4">
                        <input
                          type="checkbox"
                          checked={isSelected}
                          disabled={disableSelect}
                          onChange={() => toggleSelected(ticker)}
                          aria-label={`Select ${item.company.name} for comparison`}
                          className="w-[14px] h-[14px] accent-[#1C3558] disabled:opacity-30"
                        />
                      </td>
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
                        <div className="flex items-center justify-end gap-4">
                          <Link href={ROUTES.company(item.company.ticker)} aria-label={`${analyzed ? "View report for" : "Analyze"} ${item.company.name}`} className="font-sans text-[12px] text-[#1C3558] hover:underline">
                            {analyzed ? "View Report →" : "Analyze →"}
                          </Link>
                          <button
                            aria-label={`Remove ${item.company.name} from watchlist`}
                            onClick={() => handleRemove(item.company.ticker, item.company.name)}
                            className="font-sans text-[12px] text-[#B03028] hover:underline"
                          >
                            Remove
                          </button>
                        </div>
                      </td>
                    </tr>
                  )
                })}
              </tbody>
            </table>
          </div>
        </>
      )}

    </div>
  )
}

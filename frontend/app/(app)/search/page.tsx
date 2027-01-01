"use client";

import Link from "next/link";
import { Suspense, useEffect, useState } from "react";
import { useSearchParams } from "next/navigation";
import { SearchBar } from "@/components/layout/SearchBar";
import { Skeleton } from "@/components/ui/Skeleton";
import { getCompany, searchCompanies } from "@/lib/api/company";
import { addToWatchlist } from "@/lib/api/watchlist";
import { ListingMeta } from "@/components/shared/ListingMeta";
import type { CompanySearchResult } from "@/types/company";
import { ROUTES } from "@/lib/constants/routes";
import { ApiError } from "@/types/api";

// Conservative ticker shape: AAPL, TSLA, WDI.DE, RDS-B, 0700.HK — but not multi-word names.
const TICKER_PATTERN = /^[A-Za-z0-9]{1,5}([.\-][A-Za-z0-9]{1,4})?$/;

type SearchResponse =
  | { query: string; results: CompanySearchResult[]; error?: never }
  | { query: string; error: string; results?: never };

function WatchButton({ company }: { company: CompanySearchResult }) {
  const [state, setState] = useState<"idle" | "adding" | "added">("idle");
  const [message, setMessage] = useState<{ text: string; isError: boolean } | null>(null);

  const add = async () => {
    setState("adding");
    setMessage(null);
    try {
      // The watch endpoint needs the company record; this creates it without running an analysis.
      const record = await getCompany(company.ticker);
      await addToWatchlist(record?.ticker || company.ticker);
      setState("added");
      setMessage({ text: "Added to your watchlist.", isError: false });
    } catch (err) {
      if (err instanceof ApiError && err.status === 409) {
        setState("added");
        setMessage({ text: "Already on your watchlist.", isError: false });
      } else {
        setState("idle");
        setMessage({ text: err instanceof ApiError ? err.message : "Could not add this company. Please try again.", isError: true });
      }
    }
  };

  return (
    <div className="flex flex-col items-start sm:items-end gap-1">
      <button
        type="button"
        onClick={add}
        disabled={state !== "idle"}
        aria-label={`${state === "added" ? "On watchlist:" : "Add to watchlist:"} ${company.name} (${company.ticker})`}
        className="min-h-[44px] sm:min-h-[36px] rounded-btn bg-navy px-4 font-sans text-[13px] font-semibold text-white disabled:opacity-60"
      >
        {state === "adding" ? "Adding…" : state === "added" ? "On watchlist" : "Add to watchlist"}
      </button>
      {message && (
        <span role={message.isError ? "alert" : "status"} className={`font-sans text-[12px] ${message.isError ? "text-[#B03028]" : "text-[#5F5D55]"}`}>
          {message.text}
        </span>
      )}
    </div>
  );
}

function SearchResults() {
  const params = useSearchParams();
  const query = (params.get("q") || "").trim();
  const isWatch = params.get("intent") === "watch";
  const [attempt, setAttempt] = useState(0);

  const [response, setResponse] = useState<SearchResponse | null>(null);
  const currentResponse = response?.query === query ? response : null;
  const results = currentResponse?.results ?? [];
  const error = currentResponse?.error;
  const isLoading = !!query && !currentResponse;

  useEffect(() => {
    setResponse(null);
    if (!query) return;

    let cancelled = false;
    searchCompanies(query)
      .then((data) => {
        if (!cancelled) setResponse({ query, results: data });
      })
      .catch((err) => {
        if (!cancelled) {
          const message = err instanceof ApiError ? err.message : "Search failed. Please try again.";
          setResponse({ query, error: message });
        }
      });
    return () => {
      cancelled = true;
    };
  }, [query, attempt]);

  const directTicker = query.toUpperCase();
  const looksLikeTicker = TICKER_PATTERN.test(query);

  return (
    <div className="w-full max-w-[1200px]">
      <div className="mb-6">
        <h1 className="font-sans text-[20px] font-semibold text-[#1A1A18] mb-1">
          {!query && isWatch ? "Add a company to your watchlist" : query ? <>Results for &quot;<span className={looksLikeTicker ? "font-mono" : undefined}>{query}</span>&quot;</> : "Search companies"}
        </h1>
        {query && !isLoading && !error && (
          <div className="font-sans text-[13px] text-text-secondary">
            <span className="font-mono">{results.length}</span> {results.length === 1 ? "company" : "companies"} found
          </div>
        )}
      </div>

      <div className="mb-[24px] w-full">
        <SearchBar variant="compact" initialValue={query} intent={isWatch ? "watch" : undefined} />
      </div>

      {isWatch && (
        <p className="mb-4 font-sans text-[13px] text-[#5F5D55]">
          Watching a company needs no analysis and uses no credit. Running an analysis uses 1 of your 5 free monthly analyses. Free accounts can watch up to 10 companies.{" "}
          <Link href={ROUTES.watchlist} className="text-[#1C3558] underline">Go to your watchlist</Link>
        </p>
      )}

      {!query ? (
        <div className="bg-[#FFFFFF] border border-[#E3DFD8] rounded-[8px] p-12 flex flex-col items-center justify-center min-h-[200px]">
          <div className="font-sans text-[15px] text-text-secondary mb-2 text-center">
            Enter a company name or ticker to begin.
          </div>
          <div className="font-sans text-[13px] text-text-secondary text-center">
            e.g. <span className="font-mono">AAPL</span>, <span className="font-mono">MSFT</span>, or &quot;Coca-Cola&quot;
          </div>
        </div>
      ) : isLoading ? (
        <div className="bg-[#FFFFFF] border border-[#E3DFD8] rounded-[8px] overflow-hidden">
          {[...Array(4)].map((_, i) => (
            <div key={i} className={`flex items-center px-4 h-[52px] ${i !== 3 ? "border-b border-[#E3DFD8]" : ""}`}>
              <Skeleton className="w-[35%] h-[16px] mr-4" />
              <Skeleton className="w-[15%] h-[16px] mr-4" />
              <Skeleton className="w-[25%] h-[16px]" />
            </div>
          ))}
        </div>
      ) : error !== undefined ? (
        <div className="bg-[#FFFFFF] border border-[#E3DFD8] rounded-[8px] p-12 flex flex-col items-center justify-center min-h-[200px]">
          <div role="alert" className="font-sans text-[15px] text-[#B03028] mb-3 text-center">{error}</div>
          <button type="button" onClick={() => setAttempt((n) => n + 1)} className="min-h-[44px] font-sans text-[13px] text-[#1C3558] underline">
            Try again
          </button>
        </div>
      ) : results.length > 0 ? (
        <ul className="bg-[#FFFFFF] border border-[#E3DFD8] rounded-[8px] overflow-hidden mb-4 flex flex-col divide-y divide-border">
          {results.map((row) => (
            <li key={row.ticker} className="flex flex-col gap-2 px-4 py-3 sm:flex-row sm:items-center sm:justify-between sm:gap-4">
              <div className="min-w-0">
                <div className="font-sans text-[14px] font-semibold text-[#1A1A18] break-words">{row.name}</div>
                <ListingMeta company={row} />
              </div>
              <div className="flex shrink-0 flex-wrap items-center gap-4 sm:justify-end">
                {isWatch && <WatchButton company={row} />}
                <Link
                  href={ROUTES.company(encodeURIComponent(row.ticker))}
                  aria-label={`Investigate ${row.name} (${row.ticker})`}
                  className="inline-flex min-h-[44px] sm:min-h-0 items-center font-sans text-[13px] text-[#1C3558] hover:underline"
                >
                  Investigate →
                </Link>
              </div>
            </li>
          ))}
        </ul>
      ) : (
        <div className="bg-[#FFFFFF] border border-[#E3DFD8] rounded-[8px] p-12 flex flex-col items-center justify-center min-h-[200px]">
          <div className="font-sans text-[15px] text-text-secondary mb-2 text-center">
            No results for &quot;<span className={looksLikeTicker ? "font-mono" : undefined}>{query}</span>&quot;
          </div>
          {looksLikeTicker ? (
            <Link href={ROUTES.company(directTicker)} className="font-sans text-[13px] text-[#1C3558] hover:underline text-center">
              Investigate <span className="font-mono">{directTicker}</span> directly →
            </Link>
          ) : (
            <div className="font-sans text-[13px] text-text-secondary text-center">
              Try a ticker symbol or the full company name.
            </div>
          )}
        </div>
      )}
    </div>
  );
}

export default function SearchResultsPage() {
  return (
    <Suspense
      fallback={
        <div className="w-full max-w-[1200px]">
          <Skeleton className="w-[200px] h-[24px] mb-6" />
          <Skeleton className="w-full h-[42px] rounded-[6px] mb-[24px]" />
          <Skeleton className="w-full h-[160px] rounded-[8px]" />
        </div>
      }
    >
      <SearchResults />
    </Suspense>
  );
}

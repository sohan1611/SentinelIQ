"use client";

import * as React from "react";
import { useState, useEffect, useId } from "react";
import { usePathname, useRouter } from "next/navigation";
import Link from "next/link";
import { Button } from "../ui/Button";
import { useAuth } from "@/contexts/AuthContext";
import { useCompanySearch } from "./useCompanySearch";
import { ListingMeta } from "../shared/ListingMeta";

interface SearchBarProps {
  variant?: "hero" | "compact";
  // forceState drives static visual states for the design-system showcase only.
  forceState?: "default" | "focused" | "typed" | "loading";
  placeholder?: string;
  initialValue?: string;
  label?: string;
  // "watch": choosing a listing goes to the search page's add-to-watchlist rows.
  intent?: "watch";
}

export function SearchBar({ variant = "hero", forceState, placeholder, initialValue, label = "Search companies by name or ticker", intent }: SearchBarProps) {
  const router = useRouter();
  const pathname = usePathname();
  const listboxId = useId();
  const { user, isLoading: isAuthLoading } = useAuth();
  const canSearch = !isAuthLoading && !!user;
  const isHero = variant === "hero";
  const isDemo = forceState !== undefined;

  const [internalValue, setInternalValue] = useState(
    initialValue ?? (forceState === "typed" ? "Wirecard" : "")
  );
  const [isFocused, setIsFocused] = useState(forceState === "focused" || forceState === "typed");
  const [open, setOpen] = useState(forceState === "typed");
  const [activeIndex, setActiveIndex] = useState(-1);
  const [isSubmitting, setIsSubmitting] = useState(forceState === "loading");

  const inputHeight = isHero ? "h-[52px] md:h-[56px]" : "h-[42px]";
  const defaultPlaceholder = isHero ? "Search a company or ticker — e.g. TSLA" : "Investigate a company...";
  const finalPlaceholder = placeholder || defaultPlaceholder;

  const trimmed = internalValue.trim();
  const shouldShowDropdown = open && trimmed.length > 0;
  const { status, results, error } = useCompanySearch(internalValue, 250, !isDemo && canSearch && open);
  const active = open && activeIndex < results.length ? activeIndex : -1;

  // The popup never survives a route change or a new query from the URL.
  useEffect(() => {
    if (isDemo) return;
    setOpen(false);
    setIsSubmitting(false);
  }, [pathname, initialValue, isDemo]);

  useEffect(() => {
    if (!isDemo && initialValue !== undefined) setInternalValue(initialValue);
  }, [initialValue, isDemo]);

  const searchPath = (q: string) =>
    `/search?q=${encodeURIComponent(q)}${intent ? `&intent=${intent}` : ""}`;

  const optionHref = (ticker: string) =>
    intent === "watch" ? searchPath(ticker) : `/company/${encodeURIComponent(ticker)}`;

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (isDemo) {
      setIsSubmitting(true);
      return;
    }
    if (isAuthLoading || trimmed.length === 0) return;
    setOpen(false);
    if (isHero) setIsSubmitting(true);
    router.push(canSearch ? searchPath(trimmed) : `/register?next=${encodeURIComponent(searchPath(trimmed))}`);
  };

  const handleKeyDown = (e: React.KeyboardEvent<HTMLInputElement>) => {
    if (e.key === "Escape") {
      setOpen(false);
      setActiveIndex(-1);
    } else if (e.key === "ArrowDown" || e.key === "ArrowUp") {
      e.preventDefault();
      if (!open) {
        setOpen(true);
        return;
      }
      if (!results.length) return;
      const step = e.key === "ArrowDown" ? 1 : -1;
      setActiveIndex(active === -1 ? (step === 1 ? 0 : results.length - 1) : (active + step + results.length) % results.length);
    } else if (e.key === "Enter" && active >= 0) {
      e.preventDefault();
      setOpen(false);
      router.push(optionHref(results[active].ticker));
    }
  };

  const statusText =
    status === "waiting" ? "Keep typing, or press Enter to search."
    : status === "loading" ? "Searching…"
    : status === "empty" ? "No matches for this search."
    : status === "error" ? `${error} Press Enter to try again.`
    : "";

  const focusStyles = isFocused ? "border-[#1C3558] ring-0" : "border-[#E3DFD8]";

  return (
    <form onSubmit={handleSubmit} className={`relative w-full ${isHero ? "max-w-[640px] mx-auto" : "w-full"}`}>
      <div
        className={`flex items-center w-full bg-[#FFFFFF] border ${focusStyles} rounded-[6px] transition-colors var(--duration-fast) var(--ease-out) overflow-hidden ${inputHeight} ${isSubmitting ? "bg-[#F6F4EF]" : ""}`}
      >
        <input
          type="text"
          role="combobox"
          aria-label={label}
          aria-autocomplete="list"
          aria-expanded={shouldShowDropdown && results.length > 0}
          aria-controls={listboxId}
          aria-activedescendant={active >= 0 ? `${listboxId}-${active}` : undefined}
          autoComplete="off"
          placeholder={finalPlaceholder}
          value={internalValue}
          onChange={(e) => { setInternalValue(e.target.value); setOpen(true); setActiveIndex(-1); }}
          onKeyDown={handleKeyDown}
          onFocus={() => { setIsFocused(true); setOpen(true); }}
          onBlur={() => { setIsFocused(false); if (!isDemo) setOpen(false); }}
          disabled={isDemo && isSubmitting}
          className={`flex-1 w-full bg-transparent px-4 font-sans text-[14px] md:text-[15px] text-[#1A1A18] placeholder:text-[#B0ADA7] focus:outline-none h-full ${isDemo && isSubmitting ? "cursor-not-allowed" : ""}`}
        />

        {isHero && (
          <div className="hidden md:block pr-2">
            <Button
              type="submit"
              variant="primary"
              isLoading={isSubmitting}
              disabled={!isDemo && isAuthLoading}
              className="h-[40px] px-6"
            >
              Search
            </Button>
          </div>
        )}
      </div>

      {isHero && (
        <div className="mt-3 md:hidden">
          <Button
            type="submit"
            variant="primary"
            isLoading={isSubmitting}
            disabled={!isDemo && isAuthLoading}
            className="w-full h-[44px]"
          >
            Search
          </Button>
        </div>
      )}

      {/* Dropdown Suggestion Box */}
      {shouldShowDropdown && (
        <div
          // Keeps focus in the input so a click on a suggestion is not lost to blur.
          onMouseDown={(e) => e.preventDefault()}
          className="absolute left-0 top-full mt-2 w-full bg-[#FFFFFF] border border-[#E3DFD8] rounded-[8px] z-50 overflow-hidden"
        >
          {isDemo ? (
            <>
              <div className="flex justify-between items-center px-4 py-3 min-h-[48px] border-b border-[#E3DFD8] hover:bg-[#F1EFE9] transition-colors var(--duration-instant) var(--ease-out) cursor-pointer">
                <span className="font-sans text-[14px] font-semibold text-[#1A1A18]">Wirecard AG</span>
                <span className="font-mono text-[12px] text-[#1C3558]">WDI.DE</span>
              </div>
              <div className="flex justify-between items-center px-4 py-3 min-h-[48px] border-b border-[#E3DFD8] hover:bg-[#F1EFE9] transition-colors var(--duration-instant) var(--ease-out) cursor-pointer">
                <span className="font-sans text-[14px] font-semibold text-[#1A1A18]">Wirecard Card Solutions</span>
                <span className="font-mono text-[12px] text-[#1C3558]">WDICS</span>
              </div>
              <div className="flex justify-between items-center px-4 py-3 min-h-[48px] hover:bg-[#F1EFE9] transition-colors var(--duration-instant) var(--ease-out) cursor-pointer">
                <span className="font-sans text-[14px] font-semibold text-[#1A1A18]">Wire Technologies</span>
                <span className="font-mono text-[12px] text-[#1C3558]">WIRE</span>
              </div>
            </>
          ) : !canSearch ? (
            <div className="flex items-center px-4 py-3 min-h-[48px] font-sans text-[13px] text-text-secondary">
              Press Enter to search — a free account is required.
            </div>
          ) : results.length > 0 ? (
            <div id={listboxId} role="listbox" aria-label="Suggested companies" className="max-h-[320px] overflow-y-auto">
              {results.map((c, i) => (
                <Link
                  key={c.ticker}
                  id={`${listboxId}-${i}`}
                  role="option"
                  aria-selected={i === active}
                  tabIndex={-1}
                  href={optionHref(c.ticker)}
                  onClick={() => setOpen(false)}
                  onMouseEnter={() => setActiveIndex(i)}
                  className={`block px-4 py-2 min-h-[48px] text-left border-b border-[#E3DFD8] last:border-b-0 cursor-pointer ${i === active ? "bg-[#F1EFE9]" : ""}`}
                >
                  <span className="block font-sans text-[14px] font-semibold text-[#1A1A18] break-words">{c.name}</span>
                  <ListingMeta company={c} />
                </Link>
              ))}
            </div>
          ) : (
            <div role="status" className="flex items-center px-4 py-3 min-h-[48px] font-sans text-[13px] text-[#5F5D55]">
              {statusText}
            </div>
          )}
        </div>
      )}
    </form>
  );
}

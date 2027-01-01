"use client";

import { useEffect, useRef, useState, useCallback } from "react";
import { useRouter } from "next/navigation";
import { useCompanySearch } from "./useCompanySearch";

const NAV_ITEMS = [
  { label: "Dashboard", href: "/dashboard" },
  { label: "Search companies", href: "/search" },
  { label: "Watchlist", href: "/watchlist" },
  { label: "Settings", href: "/settings" },
];

interface CommandPaletteProps {
  isOpen: boolean;
  onClose: () => void;
}

export function CommandPalette({ isOpen, onClose }: CommandPaletteProps) {
  const router = useRouter();
  const inputRef = useRef<HTMLInputElement>(null);
  const dialogRef = useRef<HTMLDivElement>(null);
  const previousFocus = useRef<HTMLElement | null>(null);
  const [query, setQuery] = useState("");
  const [activeIndex, setActiveIndex] = useState(0);
  const { status, results, error, retry } = useCompanySearch(query, 220, isOpen);

  // Capture focus before opening; restore on close
  useEffect(() => {
    if (isOpen) {
      previousFocus.current = document.activeElement as HTMLElement;
      setQuery("");
      setActiveIndex(0);
      setTimeout(() => inputRef.current?.focus(), 10);
    } else if (previousFocus.current) {
      previousFocus.current.focus?.();
      previousFocus.current = null;
    }
  }, [isOpen]);

  const items = query.trim()
    ? results.map((c) => ({
      key: c.ticker,
      label: c.name,
      ticker: c.ticker,
      exchange: c.exchange || "Exchange not listed",
      href: `/company/${encodeURIComponent(c.ticker)}`,
    }))
    : NAV_ITEMS.map((n) => ({ ...n, key: n.href, ticker: null, exchange: null }));

  const navigate = useCallback((href: string) => {
    onClose();
    router.push(href);
  }, [router, onClose]);

  // Keyboard navigation + focus trap
  useEffect(() => {
    if (!isOpen) return;
    const handle = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        onClose();
      } else if (e.key === "Tab") {
        // Focus trap: cycle within dialog
        const focusable = Array.from(
          dialogRef.current?.querySelectorAll<HTMLElement>(
            'button:not([disabled]), input:not([disabled])'
          ) ?? []
        );
        if (!focusable.length) return;
        const first = focusable[0];
        const last = focusable[focusable.length - 1];
        if (e.shiftKey) {
          if (document.activeElement === first) {
            e.preventDefault();
            last.focus();
          }
        } else {
          if (document.activeElement === last) {
            e.preventDefault();
            first.focus();
          }
        }
      } else if (e.key === "ArrowDown") {
        e.preventDefault();
        setActiveIndex((i) => Math.max(0, Math.min(i + 1, items.length - 1)));
      } else if (e.key === "ArrowUp") {
        e.preventDefault();
        setActiveIndex((i) => Math.max(i - 1, 0));
      } else if (e.key === "Enter" && e.target === inputRef.current) {
        e.preventDefault();
        if (items[activeIndex]) navigate(items[activeIndex].href);
        else if (query.trim()) navigate(`/search?q=${encodeURIComponent(query.trim())}`);
      }
    };
    window.addEventListener("keydown", handle);
    return () => window.removeEventListener("keydown", handle);
  }, [isOpen, items, activeIndex, query, navigate, onClose]);

  if (!isOpen) return null;

  return (
    <div
      className="fixed inset-0 z-50 flex items-start justify-center pt-[15vh]"
      onClick={onClose}
    >
      {/* Backdrop */}
      <div className="absolute inset-0 bg-[#1A1A18]/20" aria-hidden="true" />

      {/* Palette card — dialog landmark */}
      <div
        ref={dialogRef}
        role="dialog"
        aria-modal="true"
        aria-label="Command palette"
        className="relative w-full max-w-[560px] mx-4 bg-[#FFFFFF] border border-[#E3DFD8] rounded-[8px] overflow-hidden"
        style={{
          animation: "paletteIn 150ms cubic-bezier(0.0, 0.0, 0.2, 1.0) both",
        }}
        onClick={(e) => e.stopPropagation()}
      >
        {/* Search input */}
        <div className="flex items-center border-b border-[#E3DFD8] px-4 h-[52px] gap-3">
          <span className="font-sans text-[13px] text-text-secondary shrink-0" aria-hidden="true">Search</span>
          <input
            ref={inputRef}
            value={query}
            onChange={(e) => { setQuery(e.target.value); setActiveIndex(0); }}
            placeholder="Company name or ticker..."
            role="combobox"
            aria-expanded={items.length > 0}
            aria-haspopup="listbox"
            aria-autocomplete="list"
            aria-controls="palette-listbox"
            aria-activedescendant={
              items.length > 0 ? `palette-option-${activeIndex}` : undefined
            }
            aria-label="Search companies or navigate"
            className="flex-1 bg-transparent font-sans text-[14px] text-[#1A1A18] placeholder:text-[#B0ADA7] outline-none"
          />
          <kbd className="font-mono text-[10px] text-text-secondary border border-[#E3DFD8] rounded px-1.5 py-0.5 shrink-0" aria-label="Press Escape to close">Esc</kbd>
        </div>

        {/* Results / Nav items */}
        {items.length > 0 && (
          <ul
            id="palette-listbox"
            role="listbox"
            aria-label={query.trim() ? "Search results" : "Navigation"}
            className="py-1 max-h-[320px] overflow-y-auto"
          >
            {query.trim() && (
              <li role="presentation" className="px-4 py-2">
                <span className="font-sans text-[10px] font-medium uppercase tracking-[0.07em] text-text-secondary" aria-hidden="true">
                  Companies
                </span>
              </li>
            )}
            {!query.trim() && (
              <li role="presentation" className="px-4 py-2">
                <span className="font-sans text-[10px] font-medium uppercase tracking-[0.07em] text-text-secondary" aria-hidden="true">
                  Navigation
                </span>
              </li>
            )}
            {items.map((item, i) => (
              <li key={item.key} role="presentation">
                <button
                  id={`palette-option-${i}`}
                  role="option"
                  aria-selected={i === activeIndex}
                  className={`w-full flex items-center justify-between px-4 py-2.5 text-left transition-colors ${
                    i === activeIndex ? "bg-[#F6F4EF]" : "hover:bg-[#F6F4EF]"
                  }`}
                  onMouseEnter={() => setActiveIndex(i)}
                  onClick={() => navigate(item.href)}
                >
                  <span className="font-sans text-[14px] text-[#1A1A18] break-words min-w-0 pr-3">{item.label}</span>
                  {item.ticker && (
                    <span className="font-mono text-[12px] text-[#1C3558] shrink-0">
                      {item.ticker}{item.exchange && <span className="text-text-secondary"> · {item.exchange}</span>}
                    </span>
                  )}
                </button>
              </li>
            ))}
          </ul>
        )}

        {status !== "idle" && status !== "success" && (
          <div className="px-4 py-6 text-center font-sans text-[13px] text-[#5F5D55]" role="status" aria-live="polite">
            {status === "waiting" && "Keep typing, or press Enter to search."}
            {status === "loading" && "Searching…"}
            {status === "empty" && <>No companies found for &ldquo;{query.trim()}&rdquo;</>}
            {status === "error" && (
              <>
                {error}{" "}
                <button type="button" onClick={retry} className="text-[#1C3558] underline">Try again</button>
              </>
            )}
          </div>
        )}
      </div>

      <style>{`
        @keyframes paletteIn {
          from { opacity: 0; transform: translateY(-8px); }
          to   { opacity: 1; transform: translateY(0); }
        }
      `}</style>
    </div>
  );
}

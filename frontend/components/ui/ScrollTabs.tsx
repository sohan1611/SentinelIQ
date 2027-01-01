"use client"

import * as React from "react"

/**
 * Keeps the active tab visible and shows a fade plus arrow button on each side
 * that still has tabs out of view.
 */
export function ScrollTabs({ activeIndex, children, label }: { activeIndex: number; children: React.ReactNode; label: string }) {
  const scrollerRef = React.useRef<HTMLElement>(null)
  const rowRef = React.useRef<HTMLDivElement>(null)
  const [overflow, setOverflow] = React.useState({ left: false, right: false })
  const [indicator, setIndicator] = React.useState({ left: 0, width: 0 })

  const measure = React.useCallback(() => {
    const el = scrollerRef.current
    if (!el) return
    setOverflow({ left: el.scrollLeft > 1, right: el.scrollLeft + el.clientWidth < el.scrollWidth - 1 })
  }, [])

  React.useEffect(() => {
    const scroller = scrollerRef.current
    const row = rowRef.current
    if (!scroller || !row) return
    const active = row.children[activeIndex] as HTMLElement | undefined

    const update = () => {
      if (active) {
        const { offsetLeft: left, offsetWidth: width } = active
        setIndicator({ left, width })
        // Leave room for the arrow that overlays each edge.
        if (left - 40 < scroller.scrollLeft) scroller.scrollLeft = Math.max(0, left - 40)
        else if (left + width + 40 > scroller.scrollLeft + scroller.clientWidth) {
          scroller.scrollLeft = left + width + 40 - scroller.clientWidth
        }
      }
      measure()
    }

    update()
    const observer = new ResizeObserver(update)
    observer.observe(scroller)
    observer.observe(row)
    return () => observer.disconnect()
  }, [activeIndex, measure])

  const arrow = (side: "left" | "right") => (
    <div className={`absolute top-0 bottom-px flex items-center print-hidden ${side === "left" ? "left-0 bg-gradient-to-r" : "right-0 bg-gradient-to-l"} from-surface via-surface to-transparent ${side === "left" ? "pr-4" : "pl-4"}`}>
      <button
        type="button"
        aria-label={`Scroll tabs ${side}`}
        onClick={() => scrollerRef.current?.scrollBy({ left: side === "left" ? -160 : 160, behavior: "smooth" })}
        className="w-[36px] h-[44px] font-sans text-[18px] text-navy"
      >
        {side === "left" ? "‹" : "›"}
      </button>
    </div>
  )

  return (
    <div className="relative mb-8">
      <nav
        ref={scrollerRef}
        aria-label={label}
        onScroll={measure}
        className="w-full overflow-x-auto [scrollbar-width:none] [&::-webkit-scrollbar]:hidden border-b border-border bg-surface rounded-t-card"
      >
        <div className="relative w-max min-w-full">
          <div ref={rowRef} className="flex items-center whitespace-nowrap px-2 pt-2">
            {children}
          </div>
          <div
            aria-hidden="true"
            className="pointer-events-none absolute bottom-0 h-[2px] bg-navy"
            style={{
              left: indicator.left,
              width: indicator.width,
              transition: "left var(--duration-fast) var(--ease-out), width var(--duration-fast) var(--ease-out)",
            }}
          />
        </div>
      </nav>
      {overflow.left && arrow("left")}
      {overflow.right && arrow("right")}
    </div>
  )
}

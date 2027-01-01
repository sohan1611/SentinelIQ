"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useAlerts } from "@/lib/hooks/useAlerts";

const NAV_ITEMS = [
  { label: "Home", href: "/dashboard" },
  { label: "Search", href: "/search" },
  { label: "Watchlist", href: "/watchlist" },
  { label: "Alerts", href: "/alerts" },
  { label: "Settings", href: "/settings" },
];

export function BottomTabBar() {
  const pathname = usePathname() || "/dashboard";
  const { unreadCount } = useAlerts();

  return (
    <nav aria-label="Main" className="fixed bottom-0 left-0 right-0 z-50 flex h-[56px] w-full bg-surface border-t border-border md:hidden">
      {NAV_ITEMS.map((item) => {
        const isPage = pathname === item.href || pathname.startsWith(item.href + "/");
        // Company pages are reached through search, so Search stays highlighted there.
        const isActive = isPage || (item.href === "/search" && pathname.startsWith("/company/"));
        const unread = item.href === "/alerts" ? unreadCount : 0;
        return (
          <Link
            key={item.href}
            href={item.href}
            aria-current={isPage ? "page" : isActive ? "true" : undefined}
            aria-label={unread > 0 ? `${item.label}, ${unread} unread` : undefined}
            className="flex-1 min-w-0 flex flex-col items-center justify-center relative touch-manipulation focus-visible:outline focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-navy"
          >
            {isActive && (
              <div className="absolute top-0 left-0 right-0 h-[2px] bg-navy" />
            )}
            <span className={`font-sans text-[12px] ${isActive ? "font-semibold text-navy" : "font-normal text-[#5F5D55]"}`}>
              {item.label}
            </span>
            {unread > 0 && (
              <span aria-hidden="true" className="absolute top-1 right-1 min-w-[18px] rounded-full bg-navy px-1 text-center font-mono text-[12px] leading-[18px] text-white">
                {unread > 9 ? "9+" : unread}
              </span>
            )}
          </Link>
        );
      })}
    </nav>
  );
}

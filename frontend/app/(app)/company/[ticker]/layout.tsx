"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { use, useCallback, useEffect, useRef, useState } from "react";
import { PageTransition } from "@/components/layout/PageTransition";
import { Skeleton } from "@/components/ui/Skeleton";
import { Button } from "@/components/ui/Button";
import { useCompanyData } from "@/lib/hooks/useCompanyData";
import { useAnalysis } from "@/lib/hooks/useAnalysis";
import { useAnalysisUsage } from "@/lib/hooks/useAnalysisUsage";
import { formatDate } from "@/lib/utils/formatDate";
import { CompanyContext } from "@/contexts/CompanyContext";

const quotaResetDateFormat = new Intl.DateTimeFormat("en-US", {
  month: "short",
  day: "numeric",
  timeZone: "UTC",
});

export default function CompanyLayout({
  children,
  params,
}: {
  children: React.ReactNode;
  params: Promise<{ ticker: string }>;
}) {
  const { ticker } = use(params);
  const pathname = usePathname();

  const isReport = pathname.includes("/report");

  const tabs = [
    { label: "Overview", href: `/company/${ticker}` },
    { label: "Financials", href: `/company/${ticker}/financials` },
    { label: "Governance", href: `/company/${ticker}/governance` },
    { label: "Narrative", href: `/company/${ticker}/narrative` },
    { label: "Report", href: `/company/${ticker}/report` },
  ];

  // Active tab index for underline slide
  const activeTabIndex = tabs.findIndex(tab => 
    tab.href === `/company/${ticker}` 
      ? pathname === `/company/${ticker}` 
      : pathname.startsWith(tab.href)
  );

  const [indicatorStyle, setIndicatorStyle] = useState({ left: 0, width: 0 });
  const tabScrollerRef = useRef<HTMLElement>(null);
  const tabsRef = useRef<(HTMLAnchorElement | null)[]>([]);

  useEffect(() => {
    const scroller = tabScrollerRef.current;
    const activeTab = tabsRef.current[activeTabIndex];
    if (!scroller || !activeTab) return;

    const updateIndicator = () => {
      const left = activeTab.offsetLeft;
      const width = activeTab.offsetWidth;
      setIndicatorStyle({ left, width });

      if (left < scroller.scrollLeft) {
        scroller.scrollLeft = left;
      } else if (left + width > scroller.scrollLeft + scroller.clientWidth) {
        scroller.scrollLeft = left + width - scroller.clientWidth;
      }
    };

    updateIndicator();
    const observer = new ResizeObserver(updateIndicator);
    observer.observe(scroller);
    for (const tab of tabsRef.current) {
      if (tab) observer.observe(tab);
    }
    return () => observer.disconnect();
  }, [activeTabIndex, pathname]);

  const { company, analysis, isLoading: isCompanyLoading, error: companyError, refetch } = useCompanyData(ticker);
  const { usage, isLoading: isUsageLoading, error: usageError, refetch: refetchUsage } = useAnalysisUsage();
  const onAnalysisComplete = useCallback(() => {
    refetch();
    refetchUsage();
  }, [refetch, refetchUsage]);
  const { status: analysisStatus, isRunning, error: analysisError, start } = useAnalysis(onAnalysisComplete, refetchUsage);
  const monthlyUsage = !isUsageLoading && !usageError && usage?.limit != null && usage.remaining != null
    ? usage
    : null;
  const isAnalysisLimitReached = monthlyUsage?.remaining === 0;
  const resetDateParts = isAnalysisLimitReached
    ? quotaResetDateFormat.formatToParts(new Date(monthlyUsage.resets_at))
    : [];

  // Auto-dismiss the status bar a few seconds after the run finishes
  const [statusDismissed, setStatusDismissed] = useState(false);

  useEffect(() => {
    if (analysisStatus?.status === "complete") {
      setStatusDismissed(false);
      const t = setTimeout(() => setStatusDismissed(true), 3000);
      return () => clearTimeout(t);
    }
  }, [analysisStatus]);

  const isAnalysisComplete = analysisStatus?.status === "complete";
  const showStatusBar = isRunning || !!analysisError || (!!analysisStatus && !statusDismissed);

  return (
    <div className="w-full max-w-[1200px] relative">
      {!isReport && (
        <div className="mb-0">
          <div className="flex flex-col gap-3 sm:flex-row sm:justify-between sm:items-end pb-4">
            <div className="min-w-0 [overflow-wrap:anywhere]">
              {companyError ? (
                <>
                  <h1 className="font-sans text-[26px] font-semibold text-[#1A1A18] mb-2">{ticker}</h1>
                  <div className="font-sans text-[13px] text-[#B03028]">{companyError}</div>
                </>
              ) : isCompanyLoading ? (
                <>
                  <Skeleton className="h-[32px] w-[240px] max-w-full mb-2" />
                  <Skeleton className="h-[16px] w-[320px] max-w-full" />
                </>
              ) : (
                <>
                  <h1 className="font-sans text-[26px] font-semibold text-[#1A1A18] mb-2">
                    {company?.name ?? ticker}
                  </h1>
                  <div className="flex flex-wrap items-center gap-2 font-sans text-[13px] text-[#7A786F]">
                    <span className="font-mono text-[#1C3558]">{company?.ticker ?? ticker}</span>
                    {company?.sector && (
                      <>
                        <span className="text-[#E3DFD8]">·</span>
                        <span>{company.sector}</span>
                      </>
                    )}
                    {company?.exchange && (
                      <>
                        <span className="text-[#E3DFD8]">·</span>
                        <span>{company.exchange}</span>
                      </>
                    )}
                  </div>
                </>
              )}
            </div>
            <div className="flex flex-col items-start gap-2 sm:items-end sm:shrink-0">
              <div className="font-sans text-[12px] text-[#B0ADA7]">
                Last analyzed: {isCompanyLoading ? "—" : formatDate(company?.last_analyzed)}
              </div>
              <Button
                variant="secondary"
                className="!text-[12px]"
                disabled={isRunning || isCompanyLoading || isAnalysisLimitReached}
                aria-describedby={monthlyUsage ? "analysis-quota" : undefined}
                onClick={() => start(company?.ticker ?? ticker)}
              >
                {isRunning ? "Analyzing..." : "Run Analysis"}
              </Button>
              {monthlyUsage && (
                <p id="analysis-quota" className="font-sans text-[11px] text-text-secondary sm:text-right">
                  {isAnalysisLimitReached ? (
                    <>
                      Monthly limit reached — resets{" "}
                      {resetDateParts.map(({ type, value }, index) =>
                        type === "day" ? <span className="font-mono" key={index}>{value}</span> : value
                      )}
                    </>
                  ) : (
                    <>
                      <span className="font-mono">{monthlyUsage.remaining}</span> of{" "}
                      <span className="font-mono">{monthlyUsage.limit}</span> free analyses left this month
                    </>
                  )}
                </p>
              )}
            </div>
          </div>
        </div>
      )}

      {/* Analysis Running Status Bar */}
      {showStatusBar && (
        <div
          className={`w-full min-h-[36px] py-1 gap-2 border-t border-b border-[#E3DFD8] flex items-center justify-between px-4 mb-4 transition-colors duration-300 ${
            analysisError ? "bg-[#FAE8E8]" : isAnalysisComplete ? "bg-[#E4F2EB]" : "bg-[#F0EDE8]"
          }`}
        >
          <div className="flex items-center gap-3">
            {analysisError ? (
              <span className="font-sans text-[12px] text-[#B03028]">
                {analysisError}
              </span>
            ) : isAnalysisComplete ? (
              <>
                <div className="font-sans text-[14px] text-[#1A6B3C] font-bold">✓</div>
                <span className="font-sans text-[12px] text-[#1A6B3C]">Investigation complete.</span>
              </>
            ) : (
              <>
                <div className="flex gap-1">
                  <div className="w-[6px] h-[6px] rounded-full bg-[#1C3558] animate-[pulse_1.5s_infinite_0ms]" />
                  <div className="w-[6px] h-[6px] rounded-full bg-[#1C3558] animate-[pulse_1.5s_infinite_200ms]" />
                  <div className="w-[6px] h-[6px] rounded-full bg-[#1C3558] animate-[pulse_1.5s_infinite_400ms]" />
                </div>
                <span className="font-sans text-[12px] text-[#7A786F]">
                  {analysisStatus?.stage ?? "Starting analysis..."}
                </span>
              </>
            )}
          </div>
          {analysisStatus && !analysisError && (
            <div className="font-mono text-[12px] text-[#B0ADA7]">
              {Math.floor(analysisStatus.elapsed_seconds / 60)}:{(analysisStatus.elapsed_seconds % 60).toString().padStart(2, "0")}
            </div>
          )}
        </div>
      )}

      <nav
        ref={tabScrollerRef}
        aria-label="Company sections"
        className="w-full overflow-x-auto [scrollbar-width:none] [&::-webkit-scrollbar]:hidden border-b border-border bg-surface mb-8 rounded-t-card"
      >
        <div className="relative flex w-max min-w-full items-center whitespace-nowrap px-2 pt-2">
          {tabs.map((tab, i) => {
            const isActive = activeTabIndex === i;
            return (
              <Link
                key={tab.label}
                href={tab.href}
                ref={el => { tabsRef.current[i] = el; }}
                aria-current={isActive ? "page" : undefined}
                className={`px-4 py-3 font-sans text-[14px] transition-colors duration-fast ease-out ${
                  isActive ? "font-semibold text-text-primary" : "text-text-secondary hover:text-text-primary"
                }`}
              >
                {tab.label}
              </Link>
            );
          })}
          <div
            aria-hidden="true"
            className="pointer-events-none absolute bottom-0 h-[2px] bg-navy"
            style={{
              left: indicatorStyle.left,
              width: indicatorStyle.width,
              transition: "left var(--duration-fast) var(--ease-out), width var(--duration-fast) var(--ease-out)",
            }}
          />
        </div>
      </nav>

      <div className="w-full">
        <CompanyContext.Provider value={{
          company,
          analysis,
          isLoading: isCompanyLoading,
          error: companyError,
          refetch,
          analysisStatus,
          isRunning,
          isAnalysisLimitReached,
          analysisError,
          startAnalysis: start,
        }}>
          <PageTransition>{children}</PageTransition>
        </CompanyContext.Provider>
      </div>

      <div className="w-full border-t border-[#E3DFD8] mt-10 pt-4 pb-2 flex flex-col items-center gap-1">
        <p className="font-sans text-[11px] text-[#B0ADA7] text-center">
          Algorithmic screening signal only. Not investment advice and not an accusation.
        </p>
        <div className="flex flex-wrap justify-center items-center gap-3 font-sans text-[11px] text-[#B0ADA7]">
          <Link href="/methodology" className="hover:text-[#7A786F] transition-colors">How scores are calculated</Link>
          <span>·</span>
          <Link href="/data-sources" className="hover:text-[#7A786F] transition-colors">Data sources</Link>
          <span>·</span>
          <Link href="/terms" className="hover:text-[#7A786F] transition-colors">Terms</Link>
          <span>·</span>
          <Link href="/privacy" className="hover:text-[#7A786F] transition-colors">Privacy</Link>
        </div>
      </div>
    </div>
  );
}

"use client";

import Link from "next/link";
import { use } from "react";
import { IntegrityScoreGauge } from "@/components/charts/IntegrityGauge";
import { Button, buttonClasses } from "@/components/ui/Button";
import { Badge } from "@/components/ui/Badge";
import { Tooltip } from "@/components/ui/Tooltip";
import { ModuleScoreCard } from "@/components/modules/ScoreCard";
import { RedFlagTimeline } from "@/components/charts/RedFlagTimeline";
import { IntegrityScoreTrendChart } from "@/components/charts/IntegrityScoreTrendChart";
import { RedFlagItem } from "@/components/modules/RedFlagItem";
import { useStaggeredReveal } from "@/hooks/useStaggeredReveal";
import { Skeleton } from "@/components/ui/Skeleton";
import { useAddToWatchlist } from "@/lib/hooks/useAddToWatchlist";
import { useCompanyContext } from "@/contexts/CompanyContext";
import { useAnalysisHistory } from "@/lib/hooks/useAnalysisHistory";
import { formatDay } from "@/lib/utils/formatDate";
import { normalizeSeverity, flagEventDate, flagLabel, getFlagEvidence } from "@/lib/utils/redFlag";
import { getAssessment, REUSE_WINDOW_HOURS, STATUS_TEXT } from "@/lib/utils/assessment";
import { ModuleList, ScoreArithmetic } from "@/components/modules/ModuleBreakdown";
import { ComponentWarnings, SavedResultNotice } from "@/components/modules/VerdictSummary";
import { SecondaryChecks } from "@/components/modules/SecondaryChecks";
import { EARNINGS_ANCHOR } from "@/components/modules/EarningsPanel";
import type { ModuleId } from "@/types/analysis";

const MODULE_CARDS: { id: ModuleId; label: string; summary: string; path: string }[] = [
  {
    id: "financial",
    label: "Financial Quality",
    summary: "Revenue growth, receivables trends, and debt levels relative to operating performance.",
    path: "financials",
  },
  {
    id: "cashflow",
    label: "Cash Flow Integrity",
    summary: "Divergence between reported net income and operating cash flow (accrual ratio).",
    path: "financials",
  },
  {
    id: "governance",
    label: "Governance Risk",
    summary: "Leadership changes, auditor transitions, and regulatory events from coverage gathered in the saved run.",
    path: "governance",
  },
  {
    id: "earnings",
    label: "Earnings Quality",
    summary: "Gross margin changes and how uneven net income growth is.",
    path: `financials#${EARNINGS_ANCHOR}`,
  },
];

const NARRATIVE_SUMMARIES = {
  edgar_mdna: "Tone consistency across management's own discussion in SEC filings — experimental, zero-weighted.",
  news_headlines: "Tone consistency across news headlines from the saved run — experimental, zero-weighted.",
  none: "Not enough statements to compare yet — experimental, zero-weighted.",
};

export default function CompanyOverviewPage({ params }: { params: Promise<{ ticker: string }> }) {
  const { ticker } = use(params);

  const { company, analysis, isLoading, error, runVersion, hasQuota, analysisStatus, isRunning, isAnalysisLimitReached, analysisError, startAnalysis: start } = useCompanyContext();
  const { isAdding, add: handleAddToWatchlist } = useAddToWatchlist(ticker);
  const { history, isLoading: isHistoryLoading } = useAnalysisHistory(ticker, runVersion);

  const isLoaded = !isLoading;
  const { styles: moduleStyles, showSkeletons, skeletonStyle } = useStaggeredReveal(6, 40, isLoaded);

  const periodCount = analysis
    ? Math.max(
        analysis.module_details?.revenue?.divergences?.length ?? 0,
        analysis.module_details?.revenue?.recv_ratios?.length ?? 0,
        analysis.module_details?.cashflow?.accrual_ratios?.length ?? 0,
        analysis.module_details?.earnings?.margins?.length ?? 0,
        analysis.module_details?.earnings?.net_incomes?.length ?? 0,
        analysis.module_details?.debt?.debt_metrics?.length ?? 0
      )
    : 0;

  const assessment = analysis ? getAssessment(analysis) : null;
  const narrativeSource = analysis?.module_details?.narrative?.source ?? "none";
  const moduleCards: typeof MODULE_CARDS = [
    ...MODULE_CARDS,
    {
      id: "narrative",
      label: "Management Narrative (experimental)",
      summary: NARRATIVE_SUMMARIES[narrativeSource] ?? NARRATIVE_SUMMARIES.none,
      path: "narrative",
    },
  ];
  const primaryMissing = !!assessment && (assessment.recorded
    ? !assessment.financials_assessed
    : analysis?.financial_score == null && analysis?.cashflow_score == null && analysis?.earnings_score == null);

  return (
    <div className="flex flex-col md:flex-row gap-8 mt-6 relative">

      {/* Skeletons Overlay */}
      {showSkeletons && (
        <div className="absolute inset-0 z-10 bg-canvas pointer-events-none" style={skeletonStyle}>
          <div className="flex flex-col md:flex-row gap-8">
            <div className="w-full min-w-0 md:w-[35%] flex flex-col gap-6">
              <div className="bg-[#FFFFFF] border border-[#E3DFD8] rounded-[8px] p-6 flex flex-col items-center">
                <Skeleton className="w-[180px] h-[14px] mb-6" />
                <Skeleton className="w-[200px] h-[100px] rounded-t-full mb-8" />
                <div className="w-full h-[1px] bg-[#E3DFD8] mb-6" />
                <Skeleton className="w-[120px] h-[14px] mb-4" />
                <div className="flex flex-col gap-4 mb-6 w-full">
                  {[...Array(6)].map((_, i) => (
                    <div key={i} className="flex flex-col gap-2">
                      <div className="flex justify-between">
                        <Skeleton className="w-[100px] h-[12px]" />
                        <Skeleton className="w-[20px] h-[12px]" />
                      </div>
                      <Skeleton className="w-full h-[6px] rounded-full" />
                    </div>
                  ))}
                </div>
              </div>
            </div>
            <div className="w-full min-w-0 md:w-[65%] flex flex-col gap-8">
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                {[...Array(4)].map((_, i) => (
                  <div key={i} className="bg-[#FFFFFF] border border-[#E3DFD8] rounded-[8px] p-5 h-full min-h-[140px] md:min-h-[160px]">
                    <Skeleton className="w-1/2 h-[16px] mb-4" />
                    <Skeleton className="w-[60px] h-[32px] mb-4" />
                    <Skeleton className="w-full h-[14px]" />
                  </div>
                ))}
              </div>
            </div>
          </div>
        </div>
      )}

      {error ? (
        <div className="w-full bg-[#FFFFFF] border border-[#E3DFD8] rounded-[8px] p-10 flex flex-col items-center justify-center text-center">
          <div className="font-sans text-[14px] text-[#B03028] mb-1">Couldn&apos;t load this company.</div>
          <div className="font-sans text-[12px] text-text-secondary">{error}</div>
        </div>
      ) : !analysis || !assessment ? (
        /* Skeleton covers this branch while loading — only visible when load finishes with no analysis */
        !isLoading ? (
          <div className="w-full bg-[#FFFFFF] border border-[#E3DFD8] rounded-[8px] p-10 flex flex-col items-center text-center">
            <div className="font-sans text-[10px] font-medium uppercase tracking-[0.08em] text-text-secondary mb-3">
              CORPORATE INTEGRITY SCORE
            </div>
            <h2 className="font-sans text-[18px] font-semibold text-[#1A1A18] mb-2">
              {company?.name ?? ticker} hasn&apos;t been analyzed yet
            </h2>
            <p className="font-sans text-[13px] text-text-secondary max-w-[420px] mb-2">
              Run an investigation to generate its Corporate Integrity Score, forensic breakdowns, and red-flag timeline.
            </p>
            <p className="font-sans text-[13px] text-text-secondary max-w-[420px] mb-6">
              You can add it to your watchlist without analysing it.
              {hasQuota && ` A run uses 1 free analysis, unless a result under ${REUSE_WINDOW_HOURS} hours old is reused.`}
            </p>
            <Button
              variant="primary"
              isLoading={isRunning}
              disabled={isAnalysisLimitReached}
              aria-describedby={isAnalysisLimitReached ? "analysis-quota" : undefined}
              loadingText={analysisStatus?.stage ?? "Starting analysis..."}
              onClick={() => start(ticker)}
            >
              Run Analysis
            </Button>
            <Button variant="secondary" className="mt-3" disabled={isAdding} onClick={handleAddToWatchlist}>
              {isAdding ? "Adding..." : "Add to Watchlist"}
            </Button>
            {analysisError && (
              <div className="font-sans text-[12px] text-[#B03028] mt-4">
                {analysisError}
              </div>
            )}
          </div>
        ) : null
      ) : (
        <>
          {/* Left Column - 35% */}
          <div className="w-full min-w-0 md:w-[35%] flex flex-col gap-6">

            {/* Score Panel */}
            <div className="bg-[#FFFFFF] border border-[#E3DFD8] rounded-[8px] p-6 flex flex-col relative z-0">
              <div className="font-sans text-[10px] font-medium uppercase tracking-[0.08em] text-text-secondary mb-6 text-center">
                CORPORATE INTEGRITY SCORE
              </div>
              <div className="mb-6 flex flex-col items-center gap-3">
                <IntegrityScoreGauge
                  score={analysis.integrity_score}
                  verdict={assessment.verdict}
                  riskLevel={assessment.risk_level}
                  limited={assessment.limited}
                  lastAnalyzed={formatDay(analysis.run_at)}
                  startAnimation={isLoaded}
                />
                {assessment.limited && assessment.reason && (
                  <p className="font-sans text-[12px] text-text-secondary text-center max-w-[240px]">{assessment.reason}</p>
                )}
                <ComponentWarnings assessment={assessment} />
                {assessment.recorded && (
                  <Tooltip content={`${assessment.measured_count} of ${assessment.total_count} modules measured`} side="bottom">
                    <Badge risk="analyzing">Confidence: {assessment.confidence.toUpperCase()}</Badge>
                  </Tooltip>
                )}
                <SavedResultNotice
                  assessment={assessment}
                  runAt={analysis.run_at}
                  financialDataStatus={analysis.module_details?.financial_data_status}
                  showRerunCost={hasQuota}
                />
                <ScoreArithmetic assessment={assessment} score={analysis.integrity_score} />
              </div>

              <div className="w-full h-[1px] bg-[#E3DFD8] mb-6" />

              <div className="font-sans text-[10px] font-medium uppercase tracking-[0.08em] text-text-secondary mb-2">
                COMPONENT SCORES
              </div>

              <ModuleList assessment={assessment} />

              <div className="font-sans text-[11px] text-text-secondary mb-6">
                {periodCount > 0
                  ? `Charts cover ${periodCount} period end${periodCount === 1 ? "" : "s"} of financial history.`
                  : "No financial history periods were recorded."}
              </div>

              <div className="w-full h-[1px] bg-[#E3DFD8] mb-6" />

              <div className="flex flex-col gap-2">
                <Link href={`/company/${ticker}/report`} className={buttonClasses("primary", "w-full print-hidden")}>
                  View Full Report
                </Link>
                <Button variant="secondary" className="w-full" onClick={() => window.print()}>Print or save as PDF</Button>
                <button
                  onClick={handleAddToWatchlist}
                  disabled={isAdding}
                  className="font-sans text-[13px] text-[#1C3558] hover:underline mt-2 disabled:opacity-50 disabled:no-underline disabled:cursor-not-allowed"
                >
                  {isAdding ? "Adding..." : "Add to Watchlist"}
                </button>
              </div>
            </div>
          </div>

          {/* Right Column - 65% */}
          <div className="w-full min-w-0 md:w-[65%] flex flex-col gap-8 relative z-0">

            {/* Module Grid with Stagger */}
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              {moduleCards.map((m, i) => {
                const entry = assessment.modules.find((x) => x.id === m.id);
                return (
                  <div key={m.id} style={moduleStyles[i]}>
                    <ModuleScoreCard
                      label={m.label}
                      score={entry?.score ?? null}
                      summary={m.summary}
                      statusText={entry && entry.status !== "measured" ? STATUS_TEXT[entry.status] : undefined}
                      href={`/company/${ticker}/${m.path}`}
                    />
                  </div>
                );
              })}
            </div>

            <SecondaryChecks asFiled={analysis.module_details?.as_filed} primaryMissing={primaryMissing} />

            {/* Integrity Score Trend */}
            <div style={moduleStyles[3]}>
              <IntegrityScoreTrendChart history={history} isLoading={isHistoryLoading} />
            </div>

            {analysis.red_flags.length > 0 ? (
              <>
                {/* Red Flag Timeline */}
                <div className="bg-[#FFFFFF] border border-[#E3DFD8] rounded-[8px] p-6" style={moduleStyles[3]}>
                  <div className="flex items-center gap-3 mb-2">
                    <h2 className="font-sans text-[10px] font-medium uppercase tracking-[0.08em] text-text-secondary">
                      RED FLAGS DETECTED
                    </h2>
                    <div className="bg-[#FAE8E8] text-[#B03028] font-sans text-[10px] font-semibold px-2 py-0.5 rounded-full">
                      {analysis.red_flags.length} flag{analysis.red_flags.length === 1 ? "" : "s"}
                    </div>
                  </div>

                  <RedFlagTimeline flags={analysis.red_flags} />
                </div>

                {/* Red Flag List */}
                <div style={moduleStyles[3]}>
                  <h2 className="font-sans text-[10px] font-medium uppercase tracking-[0.08em] text-text-secondary mb-2 pl-2">
                    FLAG DETAILS
                  </h2>
                  <div className="bg-[#FFFFFF] border border-[#E3DFD8] rounded-[8px] p-2 flex flex-col">
                    {analysis.red_flags.map((flag) => (
                      <RedFlagItem
                        key={flag.id}
                        severity={normalizeSeverity(flag.severity)}
                        date={flagEventDate(flag)}
                        description={flag.description}
                        type={flagLabel(flag)}
                        flag={flag}
                        evidence={getFlagEvidence(flag, analysis.module_details)}
                        analysisId={analysis.id}
                        flagId={flag.id}
                      />
                    ))}
                  </div>
                </div>
              </>
            ) : (
              <div className="bg-[#FFFFFF] border border-[#E3DFD8] rounded-[8px] p-6 flex items-center gap-3" style={moduleStyles[3]}>
                <div className="w-2 h-2 rounded-full bg-risk-strong shrink-0" />
                <span className="font-sans text-[13px] text-[#1A1A18]">No red flags were detected in the inputs this run covered.</span>
              </div>
            )}
          </div>
        </>
      )}
    </div>
  );
}

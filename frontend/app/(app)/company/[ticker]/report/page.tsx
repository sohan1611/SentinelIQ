"use client";

import Link from "next/link";
import { use } from "react";
import { Badge } from "@/components/ui/Badge";
import { Button } from "@/components/ui/Button";
import { Skeleton } from "@/components/ui/Skeleton";
import { ReportSection } from "@/components/modules/ReportSection";
import { buildForensicsCsv, downloadCsv } from "@/lib/utils/exportCsv";
import { useAddToWatchlist } from "@/lib/hooks/useAddToWatchlist";
import { useCompanyContext } from "@/contexts/CompanyContext";
import { useReport } from "@/lib/hooks/useReport";
import { formatTimestamp } from "@/lib/utils/formatDate";
import { formatIntegrityScore } from "@/lib/utils/formatNumber";
import { RISK_COLORS } from "@/lib/constants/riskThresholds";
import { getAssessment, coverageText } from "@/lib/utils/assessment";
import { ScoreArithmetic } from "@/components/modules/ModuleBreakdown";
import { ComponentWarnings, SavedResultNotice } from "@/components/modules/VerdictSummary";

export default function ReportPage({ params }: { params: Promise<{ ticker: string }> }) {
  const { ticker } = use(params);
  const { company, analysis, isLoading: analysisPending, error, runVersion, hasQuota } = useCompanyContext();
  // Requested straight away, alongside the analysis.
  const { report, isLoading: reportLoading, error: reportError } = useReport(ticker, runVersion);
  const { isAdding, add: handleAddToWatchlist } = useAddToWatchlist(ticker);

  const isLoading = analysisPending || (!!analysis && reportLoading);

  if (isLoading) {
    return (
      <div className="w-full flex justify-center mt-8 pb-16">
        <div className="w-full max-w-[760px] flex flex-col">
          <div className="mb-8">
            <Skeleton className="w-36 h-3 mb-3" />
            <Skeleton className="w-64 h-6 mb-2" />
            <Skeleton className="w-48 h-3 mb-3" />
            <Skeleton className="w-28 h-5 rounded-[4px]" />
          </div>
          <div className="w-full h-px bg-border mb-8" />
          <div className="flex flex-col gap-3">
            {[0, 1, 2, 3, 4].map((i) => (
              <Skeleton key={i} className="w-full h-4" />
            ))}
          </div>
        </div>
      </div>
    );
  }

  if (error) {
    return (
      <div className="w-full flex justify-center mt-8 pb-16">
        <div className="w-full max-w-[760px] bg-surface border border-border rounded-card p-10 flex flex-col items-center justify-center text-center">
          <div className="font-sans text-sm text-risk-high mb-1">Couldn&apos;t load this company.</div>
          <div className="font-sans text-xs text-text-secondary">{error}</div>
        </div>
      </div>
    );
  }

  if (!analysis) {
    return (
      <div className="w-full flex justify-center mt-8 pb-16">
        <div className="w-full max-w-[760px] bg-surface border border-border rounded-card p-10 flex flex-col items-center text-center">
          <div className="font-sans text-2xs font-medium uppercase tracking-[0.08em] text-text-secondary mb-3">
            FORENSIC REPORT
          </div>
          <h2 className="font-sans text-lg font-semibold text-text-primary mb-2">
            {company?.name ?? ticker} hasn&apos;t been analyzed yet
          </h2>
          <p className="font-sans text-sm text-text-secondary max-w-[420px] mb-6">
            Run an investigation from the overview tab to generate a full forensic report.
          </p>
          <Link href={`/company/${ticker}`} className="font-sans text-sm text-navy font-medium hover:underline">
            Go to Overview →
          </Link>
        </div>
      </div>
    );
  }

  const assessment = getAssessment(analysis);
  const score = analysis.integrity_score;

  const handleExportCsv = () => {
    const generatedAt = report?.generated_at ?? analysis.run_at;
    downloadCsv(`${ticker}-forensics.csv`, buildForensicsCsv(ticker, generatedAt, analysis.module_details, analysis));
  };

  return (
    <div className="w-full flex justify-center mt-8 pb-16">
      <div className="w-full min-w-0 max-w-[760px] flex flex-col">

        {/* PAGE HEADER */}
        <div className="mb-8">
          <div className="font-sans text-2xs font-medium uppercase tracking-[0.08em] text-text-secondary mb-3">
            FORENSIC REPORT
          </div>
          <h1 className="font-sans text-[24px] font-semibold text-text-primary mb-2">
            {company?.name ?? ticker}
          </h1>

          <div className="flex flex-wrap items-center gap-2 mb-3">
            <span className="font-mono text-[12px] text-text-secondary">{ticker}</span>
            <span className="text-border">·</span>
            <span className="font-sans text-[12px] text-text-secondary">
              Run {formatTimestamp(analysis.run_at)}
            </span>
            <span className="text-border">·</span>
            <span className="font-mono text-[12px] text-text-secondary">
              Analysis #{analysis.id.slice(0, 8).toUpperCase()}
            </span>
          </div>

          {assessment.limited && (
            <div className="font-sans text-[15px] font-semibold uppercase tracking-[0.07em] text-text-secondary mb-1">
              Limited Data
            </div>
          )}
          <div className="flex items-center gap-2 mb-2">
            {score === null ? (
              <span className="font-sans text-[13px] text-text-secondary">No score</span>
            ) : (
              <span
                className="font-mono text-[13px] font-medium text-text-secondary"
                style={{ color: !assessment.limited && assessment.risk_level ? RISK_COLORS[assessment.risk_level] : undefined }}
              >
                {formatIntegrityScore(score)} / 100
              </span>
            )}
            {!assessment.limited && assessment.risk_level && (
              <Badge risk={assessment.risk_level}>{assessment.verdict}</Badge>
            )}
          </div>
          <p className="font-sans text-[12px] text-text-secondary mb-3">
            {coverageText(assessment)} {assessment.limited && assessment.reason}
          </p>
          <div className="flex flex-col gap-3">
            <ComponentWarnings assessment={assessment} />
            <SavedResultNotice
              assessment={assessment}
              runAt={analysis.run_at}
              financialDataStatus={analysis.module_details?.financial_data_status}
              showRerunCost={hasQuota}
            />
            <ScoreArithmetic assessment={assessment} score={score} />
          </div>
        </div>

        <div className="w-full h-px bg-border mb-8" />

        {/* REPORT BODY */}
        {report?.content ? (
          <ReportSection content={report.content} />
        ) : (
          <div className="bg-surface border border-border rounded-card p-6 flex items-center gap-3">
            <div className="w-2 h-2 rounded-full bg-text-secondary shrink-0" />
            <span className="font-sans text-[13px] text-text-primary">
              {reportError ?? "Report content is not yet available for this analysis."}
            </span>
          </div>
        )}

        <div className="w-full h-px bg-border my-10" />

        {/* DISCLAIMER */}
        <div className="mb-12">
          <p className="font-sans text-[11px] text-text-secondary italic text-center leading-relaxed">
            This report is assembled by code from saved results based on public information. AI is used only to read headlines and filing text. It does not constitute financial advice, legal opinion, or a finding of fraud. All conclusions are probabilistic and subject to the limitations of available data.
          </p>
        </div>

        {/* PAGE ACTIONS */}
        <div className="flex flex-wrap justify-end items-center gap-4 print-hidden">
          <button
            onClick={handleAddToWatchlist}
            disabled={isAdding}
            className="font-sans text-[13px] text-navy hover:underline px-4 disabled:opacity-50 disabled:no-underline disabled:cursor-not-allowed"
          >
            {isAdding ? "Adding..." : "Add to Watchlist"}
          </button>
          <Button variant="secondary" onClick={handleExportCsv}>Download CSV</Button>
          <Button variant="secondary" onClick={() => window.print()}>Print or save as PDF</Button>
        </div>

      </div>
    </div>
  );
}

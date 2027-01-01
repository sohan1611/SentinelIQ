"use client";

import Link from "next/link";
import { use, useEffect } from "react";
import { CashFlowChart } from "@/components/charts/CashFlowChart";
import { DebtTrendChart } from "@/components/charts/DebtTrendChart";
import { RevenueQualityChart } from "@/components/charts/RevenueQualityChart";
import { ModuleScoreBadge, AsFiledScoreNote } from "@/components/modules/ScoreCard";
import { Badge } from "@/components/ui/Badge";
import { Skeleton } from "@/components/ui/Skeleton";
import { useCompanyContext } from "@/contexts/CompanyContext";
import { EarningsPanel } from "@/components/modules/EarningsPanel";
import { SecondaryChecks } from "@/components/modules/SecondaryChecks";
import { SourceLink } from "@/components/modules/FlagSources";
import { getAssessment } from "@/lib/utils/assessment";
import { formatDay } from "@/lib/utils/formatDate";
import type { RestatementCheckDetails } from "@/types/analysis";

function FilingCoverage({ check }: { check: RestatementCheckDetails }) {
  if (!check.coverage) {
    return (
      <p className="font-sans text-[11px] text-text-secondary">
        Restatement check: not available — no SEC EDGAR filing history found for this company (common for foreign private issuers, or companies not registered with the SEC).
      </p>
    );
  }
  return (
    <section className="bg-surface border border-border rounded-card p-5 print-card">
      <h2 className="font-sans text-[10px] font-medium uppercase tracking-[0.08em] text-text-secondary mb-3">
        SEC FILING COVERAGE
      </h2>
      <dl className="grid grid-cols-[auto_1fr] gap-x-4 gap-y-1 font-sans text-[12px] mb-2">
        <dt className="text-text-secondary">Facts checked</dt>
        <dd className="font-mono text-text-primary">{check.facts_checked}</dd>
        <dt className="text-text-secondary">Unique filings</dt>
        <dd className="font-mono text-text-primary">{check.unique_filings ?? "not recorded"}</dd>
        <dt className="text-text-secondary">Fiscal years</dt>
        <dd className="font-mono text-text-primary">{check.fiscal_years ?? "not recorded"}</dd>
      </dl>
      {check.filings && check.filings.length > 0 ? (
        <>
          <h3 className="font-sans text-[12px] font-semibold text-text-primary mb-1">Annual filings used</h3>
          <ul className="flex flex-col gap-1 font-sans text-[12px] text-text-secondary">
            {check.filings.map((f) => (
              <li key={f.accession}>
                {f.form}, filed {formatDay(f.filed)}, <span className="font-mono">{f.accession}</span>{" "}
                <SourceLink url={f.url}>Open filing<span className="sr-only"> {f.accession}</span></SourceLink>
              </li>
            ))}
          </ul>
        </>
      ) : (
        <p className="font-sans text-[12px] text-text-secondary">The list of filings was not recorded for this run.</p>
      )}
      <p className="font-sans text-[11px] text-text-secondary mt-2">
        Differences between an original and a later filing appear in the flags on the overview.
      </p>
    </section>
  );
}

export default function FinancialsPage({ params }: { params: Promise<{ ticker: string }> }) {
  const { ticker } = use(params);
  const { company, analysis, isLoading, error } = useCompanyContext();

  // The linked panel renders after the data arrives, so the browser misses the anchor.
  useEffect(() => {
    if (analysis && window.location.hash) document.getElementById(window.location.hash.slice(1))?.scrollIntoView();
  }, [analysis]);

  if (isLoading) {
    return (
      <div className="w-full flex flex-col gap-6 mt-6 pb-16">
        {[0, 1, 2].map((i) => (
          <div key={i} className="bg-surface border border-border rounded-card p-5">
            <Skeleton className="w-40 h-3 mb-2" />
            <Skeleton className="w-64 h-3 mb-4" />
            <Skeleton className="w-full h-[240px]" />
          </div>
        ))}
      </div>
    );
  }

  if (error) {
    return (
      <div className="w-full bg-surface border border-border rounded-card p-10 flex flex-col items-center justify-center text-center mt-6">
        <div className="font-sans text-sm text-risk-high mb-1">Couldn&apos;t load this company.</div>
        <div className="font-sans text-xs text-text-secondary">{error}</div>
      </div>
    );
  }

  if (!analysis) {
    return (
      <div className="w-full bg-surface border border-border rounded-card p-10 flex flex-col items-center text-center mt-6">
        <div className="font-sans text-2xs font-medium uppercase tracking-[0.08em] text-text-secondary mb-3">
          FINANCIAL FORENSICS
        </div>
        <h2 className="font-sans text-lg font-semibold text-text-primary mb-2">
          {company?.name ?? ticker} hasn&apos;t been analyzed yet
        </h2>
        <p className="font-sans text-sm text-text-secondary max-w-[420px] mb-6">
          Run an investigation from the overview tab to generate revenue, cash flow, and debt forensics.
        </p>
        <Link href={`/company/${ticker}`} className="font-sans text-sm text-navy font-medium hover:underline">
          Go to Overview →
        </Link>
      </div>
    );
  }

  const details = analysis.module_details;
  const divergences = details?.revenue?.divergences ?? [];
  const recvRatios = details?.revenue?.recv_ratios ?? [];
  const accrualRatios = details?.cashflow?.accrual_ratios ?? [];
  const debtMetrics = details?.debt?.debt_metrics ?? [];
  const revenueInput = details?.inputs?.revenue;
  const debtInput = details?.inputs?.debt;
  const debtScore = debtInput ? debtInput.score : details?.scores?.debt;
  const restatementCheck = details?.restatement_check;
  const asFiled = details?.as_filed;
  const annualAsFiled = details?.formula_version === 2;
  const asFiledScope = asFiled && annualAsFiled ? `all ${asFiled.period_count} fiscal years` : "all recorded periods";
  // At least two periods are needed for a meaningful as-filed score.
  const hasAsFiledSignal = !!asFiled && asFiled.coverage && asFiled.period_count >= 2;
  const assessment = getAssessment(analysis);
  const primaryMissing = assessment.recorded
    ? !assessment.financials_assessed
    : analysis.financial_score == null && analysis.cashflow_score == null && analysis.earnings_score == null;

  return (
    <div className="w-full flex flex-col gap-6 mt-6 pb-16">
      <RevenueQualityChart
        divergences={divergences}
        recvRatios={recvRatios}
        title={revenueInput ? "Revenue Quality" : "Financial Quality (revenue and debt average)"}
        actions={
          <div className="flex flex-wrap items-center gap-x-4 gap-y-2">
            {revenueInput?.status === "unavailable" ? (
              <Badge risk="analyzing">Unavailable</Badge>
            ) : (
              <ModuleScoreBadge score={revenueInput ? revenueInput.score : analysis.financial_score} />
            )}
            {hasAsFiledSignal && asFiled.scores.financial !== undefined && (
              <AsFiledScoreNote score={asFiled.scores.financial} scope={asFiledScope} label="Revenue and debt, as filed" />
            )}
          </div>
        }
      />
      <CashFlowChart
        accrualRatios={accrualRatios}
        actions={
          <div className="flex flex-wrap items-center gap-x-4 gap-y-2">
            <ModuleScoreBadge score={analysis.cashflow_score} />
            {hasAsFiledSignal && asFiled.scores.cashflow !== undefined && (
              <AsFiledScoreNote score={asFiled.scores.cashflow} scope={asFiledScope} />
            )}
          </div>
        }
      />
      <DebtTrendChart
        debtMetrics={debtMetrics}
        actions={
          <div className="flex flex-wrap items-center gap-x-4 gap-y-2">
            <ModuleScoreBadge score={debtInput?.status === "unavailable" ? null : debtScore} />
            {hasAsFiledSignal && asFiled.scores.debt !== undefined && (
              <AsFiledScoreNote score={asFiled.scores.debt} scope={asFiledScope} />
            )}
          </div>
        }
      />
      <EarningsPanel earnings={details?.earnings} score={analysis.earnings_score} />
      <SecondaryChecks asFiled={asFiled} primaryMissing={primaryMissing} />
      {restatementCheck && <FilingCoverage check={restatementCheck} />}
      {asFiled && (
        <p className="font-sans text-[11px] text-text-secondary">
          {hasAsFiledSignal
            ? `As-filed scores cover ${asFiled.period_count} ${annualAsFiled ? "fiscal years" : "period ends"} as first filed with the SEC. These figures are shown beside each score and do not enter the headline score.`
            : asFiled.coverage
            ? "SEC EDGAR coverage exists, but fewer than 2 recorded periods were available to compute as-filed scores."
            : "As-filed scores are unavailable because no SEC EDGAR filing history was found for this company."}
        </p>
      )}
    </div>
  );
}

import type { EvidenceRow, Severity } from "@/components/modules/RedFlagItem";
import type { ModuleDetails, RedFlag } from "@/types/analysis";
import { formatDate, formatDay, parseAsUtc } from "./formatDate";
import { formatCompactNumber, formatPercent } from "./formatNumber";

export function normalizeSeverity(severity: string): Severity {
  const s = severity.toLowerCase();
  if (s === "severe" || s === "high" || s === "moderate") return s;
  return "moderate";
}

export function flagDate(flag: RedFlag): string {
  if (flag.event_date) return formatDate(flag.event_date);
  return flag.period ?? "—";
}

const TYPE_LABELS: Record<string, string> = {
  filing_difference: "Reported difference",
  restatement: "Amended filing",
  governance: "Governance news",
  revenue: "Revenue",
  cash_flow: "Cash flow",
  debt: "Debt",
  earnings: "Earnings",
};

/** Neutral label. Older rows without one never get a stronger claim than the filing supports. */
export function flagLabel(flag: RedFlag): string {
  if (flag.label) return flag.label;
  if (flag.flag_type === "restatement" && /no formal amendment/i.test(flag.description)) return "Reported difference";
  return TYPE_LABELS[flag.flag_type] ?? flag.flag_type.replace(/_/g, " ");
}

export function flagVerification(flag: RedFlag): "filing" | "computed" | "unverified" {
  if (flag.flag_type === "governance") return "unverified";
  if (flag.verification) return flag.verification;
  return flag.flag_type === "restatement" || flag.flag_type === "filing_difference" ? "filing" : "computed";
}

/** When the event happened. A publication date is never used as the event date. */
export function flagEventDate(flag: RedFlag): string {
  const date = flag.news_source?.event_date ?? flag.event_date;
  if (date) return flag.news_source ? formatDay(date) : formatDate(date);
  return (!flag.news_source && flag.period) || "Undated";
}

/** Sort partial dates and fiscal periods at the start of the stated interval. */
export function flagEventTime(flag: RedFlag): number {
  const date = flag.news_source?.event_date ?? flag.event_date;
  if (date) {
    return /^\d{4}(?:-\d{2}){0,2}$/.test(date) ? Date.parse(date) : parseAsUtc(date).getTime();
  }
  if (flag.news_source || !flag.period) return NaN;
  const quarter = /^(\d{4})-Q([1-4])$/.exec(flag.period);
  if (quarter) return Date.UTC(Number(quarter[1]), (Number(quarter[2]) - 1) * 3, 1);
  if (/^\d{4}(?:-\d{2}){0,2}$/.test(flag.period)) return Date.parse(flag.period);
  const year = /\d{4}/.exec(flag.period);
  return year ? Date.parse(year[0]) : NaN;
}

/**
 * Maps a red flag back to the underlying forensic data row(s) or AI
 * provenance that produced it, for the "Evidence" drill-down on
 * RedFlagItem. Returns [] when module_details has nothing for this
 * flag's period/type (e.g. older analyses without module_details).
 */
export function getFlagEvidence(flag: RedFlag, moduleDetails: ModuleDetails | null | undefined): EvidenceRow[] {
  if (!moduleDetails) return [];
  const period = flag.period;
  const rows: EvidenceRow[] = [];

  switch (flag.flag_type) {
    case "revenue": {
      const divergence = moduleDetails.revenue?.divergences?.find((d) => d.period === period);
      if (divergence) rows.push({ label: "Revenue/OCF Divergence", value: formatPercent(divergence.divergence) });

      const recv = moduleDetails.revenue?.recv_ratios?.find((r) => r.period === period);
      if (recv) rows.push({ label: "Receivables / Revenue", value: formatPercent(recv.recv_ratio) });
      break;
    }
    case "cash_flow": {
      const accrual = moduleDetails.cashflow?.accrual_ratios?.find((a) => a.period === period);
      if (accrual) rows.push({ label: "Accrual Ratio (Sloan)", value: formatPercent(accrual.accrual_ratio) });

      const debt = moduleDetails.debt?.debt_metrics?.find((d) => d.period === period);
      if (debt) {
        rows.push({ label: "Debt / Revenue", value: `${debt.debt_to_revenue.toFixed(2)}x` });
        rows.push({ label: "Debt Growth (YoY)", value: formatPercent(debt.debt_growth) });
        if (debt.interest_coverage !== null) {
          rows.push({ label: "Interest Coverage", value: `${debt.interest_coverage.toFixed(2)}x` });
        }
      }
      break;
    }
    case "earnings": {
      const margin = moduleDetails.earnings?.margins?.find((m) => m.period === period);
      if (margin) rows.push({ label: "Gross Margin", value: formatPercent(margin.gross_margin) });

      const netIncome = moduleDetails.earnings?.net_incomes?.find((n) => n.period === period);
      if (netIncome) rows.push({ label: "Net Income", value: formatCompactNumber(netIncome.net_income) });
      break;
    }
    case "governance": {
      const provenance = moduleDetails.governance?.provenance;
      if (provenance?.model_id) {
        rows.push({ label: "Source", value: "Recent news coverage" });
        rows.push({ label: "AI Model", value: provenance.model_id });
      }
      const govFlag = moduleDetails.governance?.flags?.find(
        (f) => f.description === flag.description
      );
      if (govFlag?.ai_summary) {
        rows.push({ label: "AI Characterization", value: govFlag.ai_summary });
      }
      break;
    }
    default:
      break;
  }

  return rows;
}

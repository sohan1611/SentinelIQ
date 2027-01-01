import type { AnalysisResultWithFlags, ModuleDetails } from "@/types/analysis"
import { STATUS_TEXT, getAssessment } from "./assessment"
import { flagLabel, flagVerification } from "./redFlag"

interface CsvSection {
  title: string;
  header: string[];
  rows: (string | number)[][];
}

function escapeCsvField(value: string | number): string {
  let str = String(value)
  // Spreadsheets run text cells that start like a formula. Numbers stay numbers.
  if (typeof value === "string" && /^[=+\-@\t\r]/.test(str)) str = `'${str}`
  if (/[",\n\r]/.test(str)) {
    return `"${str.replace(/"/g, '""')}"`
  }
  return str
}

function toCsvRow(values: (string | number)[]): string {
  return values.map(escapeCsvField).join(",")
}

function assessmentBlocks(analysis: AnalysisResultWithFlags): string[] {
  const a = getAssessment(analysis)
  const known = (value: number | string | null | undefined) => (a.recorded && value != null ? value : "not recorded")
  const blocks = [
    toCsvBlock({
      title: "Assessment",
      header: ["Field", "Value"],
      rows: [
        ["Verdict", a.verdict],
        ["Limited data", a.limited ? "yes" : "no"],
        ["Integrity score", analysis.integrity_score ?? "no score"],
        ["Coverage reason", a.reason ?? ""],
        ["Measured modules", known(a.measured_count)],
        ["Modules with a value", a.populated_count],
        ["Confidence", known(a.confidence)],
        ["Run ID", analysis.id],
        ["Run at (UTC)", analysis.run_at],
        ["Formula version", known(a.formula_version)],
        ["Newest source date", a.latest_source_date ?? "not recorded"],
        ...a.component_warnings.map((w): (string | number)[] => [`Warning: weak component ${w.label}`, w.score]),
      ],
    }),
    toCsvBlock({
      title: "Modules",
      header: ["Module ID", "Module", "Score", "Status", "Included", "Effective Weight", "Items", "Newest Source Date", "Detail"],
      rows: a.modules.map((m) => [
        m.id,
        m.label,
        m.score ?? "",
        STATUS_TEXT[m.status],
        a.recorded ? (m.included ? "yes" : "no") : "not recorded",
        a.recorded ? m.effective_weight : "not recorded",
        m.item_count ?? "not recorded",
        m.latest_source_date ?? "not recorded",
        m.detail,
      ]),
    }),
  ]

  if (analysis.red_flags.length > 0) {
    blocks.push(
      toCsvBlock({
        title: "Flags",
        header: [
          "Label", "Severity", "Verification", "Period", "Event Date", "Description",
          "Metric", "Currency", "Original Value", "Original Form", "Original Filed", "Original URL",
          "Later Value", "Later Form", "Later Filed", "Later URL", "Estimated", "Note",
          "Quote", "Publisher", "Source URL", "Published", "First Observed",
        ],
        rows: analysis.red_flags.map((f) => {
          const c = f.filing_change
          const n = f.news_source
          return [
            flagLabel(f), f.severity, flagVerification(f), f.period ?? "",
            n?.event_date ?? f.event_date ?? "not recorded", f.description,
            c?.metric ?? "", c?.currency ?? "", c?.original.value ?? "", c?.original.form ?? "", c?.original.filed ?? "", c?.original.url ?? "",
            c?.later.value ?? "", c?.later.form ?? "", c?.later.filed ?? "", c?.later.url ?? "", c ? (c.estimated ? "yes" : "no") : "", c?.note ?? "",
            n?.quote ?? "", n?.publisher ?? "", n?.url ?? "", n?.published_at ?? "", n?.first_observed ?? "",
          ]
        }),
      })
    )
  }
  return blocks
}

function toCsvBlock(section: CsvSection): string {
  return [section.title, toCsvRow(section.header), ...section.rows.map(toCsvRow)].join("\n")
}

export function buildForensicsCsv(
  ticker: string,
  generatedAt: string,
  details: ModuleDetails | null | undefined,
  analysis?: AnalysisResultWithFlags
): string {
  const blocks: string[] = [
    toCsvBlock({
      title: "Forensic Data Export",
      header: ["Ticker", "Generated At"],
      rows: [[ticker, generatedAt]],
    }),
    ...(analysis ? assessmentBlocks(analysis) : []),
  ]
  const blocksBeforeSeries = blocks.length

  const divergences = details?.revenue?.divergences ?? []
  if (divergences.length > 0) {
    blocks.push(
      toCsvBlock({
        title: "Revenue / OCF Growth Divergence",
        header: ["Period", "Divergence"],
        rows: divergences.map((d) => [d.period, d.divergence]),
      })
    )
  }

  const recvRatios = details?.revenue?.recv_ratios ?? []
  if (recvRatios.length > 0) {
    blocks.push(
      toCsvBlock({
        title: "Receivables Ratio",
        header: ["Period", "Receivables Ratio"],
        rows: recvRatios.map((d) => [d.period, d.recv_ratio]),
      })
    )
  }

  const accrualRatios = details?.cashflow?.accrual_ratios ?? []
  if (accrualRatios.length > 0) {
    blocks.push(
      toCsvBlock({
        title: "Cash Flow Accrual Ratio",
        header: ["Period", "Accrual Ratio"],
        rows: accrualRatios.map((d) => [d.period, d.accrual_ratio]),
      })
    )
  }

  const margins = details?.earnings?.margins ?? []
  if (margins.length > 0) {
    blocks.push(
      toCsvBlock({
        title: "Gross Margin",
        header: ["Period", "Gross Margin"],
        rows: margins.map((d) => [d.period, d.gross_margin]),
      })
    )
  }

  const netIncomes = details?.earnings?.net_incomes ?? []
  if (netIncomes.length > 0) {
    blocks.push(
      toCsvBlock({
        title: "Net Income",
        header: ["Period", "Net Income"],
        rows: netIncomes.map((d) => [d.period, d.net_income]),
      })
    )
  }

  const debtMetrics = details?.debt?.debt_metrics ?? []
  if (debtMetrics.length > 0) {
    blocks.push(
      toCsvBlock({
        title: "Debt Metrics",
        header: ["Period", "Debt to Revenue", "Debt Growth", "Interest Coverage"],
        rows: debtMetrics.map((d) => [d.period, d.debt_to_revenue, d.debt_growth, d.interest_coverage ?? ""]),
      })
    )
  }

  if (blocks.length === blocksBeforeSeries) {
    blocks.push("No forensic series data is available for this analysis.")
  }

  return blocks.join("\n\n") + "\n"
}

export function downloadCsv(filename: string, content: string): void {
  const blob = new Blob([content], { type: "text/csv;charset=utf-8;" })
  const url = URL.createObjectURL(blob)
  const link = document.createElement("a")
  link.href = url
  link.download = filename
  document.body.appendChild(link)
  link.click()
  document.body.removeChild(link)
  URL.revokeObjectURL(url)
}

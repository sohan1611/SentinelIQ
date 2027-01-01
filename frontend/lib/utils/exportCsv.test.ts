import { describe, it, expect } from "vitest"
import { buildForensicsCsv } from "./exportCsv"
import type { AnalysisResultWithFlags, ModuleDetails } from "@/types/analysis"

describe("buildForensicsCsv", () => {
  it("emits only the header block plus a fallback message when there is no series data", () => {
    const csv = buildForensicsCsv("ACME", "2026-07-05T00:00:00Z", null)
    expect(csv).toBe(
      "Forensic Data Export\nTicker,Generated At\nACME,2026-07-05T00:00:00Z\n\nNo forensic series data is available for this analysis.\n"
    )
  })

  it("emits only the header block when moduleDetails is undefined", () => {
    const csv = buildForensicsCsv("ACME", "2026-07-05T00:00:00Z", undefined)
    expect(csv).toContain("No forensic series data is available for this analysis.")
  })

  it("emits only the header block when moduleDetails is an empty object", () => {
    const csv = buildForensicsCsv("ACME", "2026-07-05T00:00:00Z", {})
    expect(csv).toContain("No forensic series data is available for this analysis.")
  })

  it("includes a Revenue/OCF Divergence block when divergences are present", () => {
    const details: ModuleDetails = {
      revenue: { divergences: [{ period: "2025-Q4", divergence: 0.225 }] },
    }
    const csv = buildForensicsCsv("ACME", "2026-07-05T00:00:00Z", details)
    expect(csv).toContain("Revenue / OCF Growth Divergence\nPeriod,Divergence\n2025-Q4,0.225")
    expect(csv).not.toContain("No forensic series data is available")
  })

  it("includes a Debt Metrics block with a blank field for a null interest_coverage", () => {
    const details: ModuleDetails = {
      debt: {
        debt_metrics: [
          { period: "2025-Q4", debt_to_revenue: 1.2, debt_growth: 0.3, interest_coverage: null },
        ],
      },
    }
    const csv = buildForensicsCsv("ACME", "2026-07-05T00:00:00Z", details)
    expect(csv).toContain("Debt Metrics\nPeriod,Debt to Revenue,Debt Growth,Interest Coverage\n2025-Q4,1.2,0.3,")
  })

  it("includes multiple blocks in the fixed section order when several are present", () => {
    const details: ModuleDetails = {
      revenue: {
        divergences: [{ period: "2025-Q4", divergence: 0.1 }],
        recv_ratios: [{ period: "2025-Q4", recv_ratio: 0.2 }],
      },
      earnings: {
        margins: [{ period: "2025-Q4", gross_margin: 0.4 }],
      },
    }
    const csv = buildForensicsCsv("ACME", "2026-07-05T00:00:00Z", details)
    const revenueIdx = csv.indexOf("Revenue / OCF Growth Divergence")
    const recvIdx = csv.indexOf("Receivables Ratio")
    const marginIdx = csv.indexOf("Gross Margin")
    expect(revenueIdx).toBeGreaterThan(-1)
    expect(recvIdx).toBeGreaterThan(revenueIdx)
    expect(marginIdx).toBeGreaterThan(recvIdx)
  })

  it("escapes a field containing a comma by quoting it", () => {
    // Ticker is attacker/user-adjacent input; verify the CSV-escaping helper
    // is actually applied to the header row's own values.
    const csv = buildForensicsCsv("ACME, Inc", "2026-07-05T00:00:00Z", null)
    expect(csv).toContain('"ACME, Inc"')
  })

  it("escapes a field containing double quotes by doubling them", () => {
    const csv = buildForensicsCsv('ACME "Corp"', "2026-07-05T00:00:00Z", null)
    expect(csv).toContain('"ACME ""Corp"""')
  })

  it("leaves a plain alphanumeric field unquoted", () => {
    const csv = buildForensicsCsv("ACME", "2026-07-05T00:00:00Z", null)
    expect(csv).toContain("ACME,2026-07-05T00:00:00Z")
  })
})

describe("buildForensicsCsv safety and coverage", () => {
  const analysis: AnalysisResultWithFlags = {
    id: "run-1", company_id: "c", run_at: "2026-08-04T10:00:00", integrity_score: 65,
    financial_score: null, cashflow_score: null, governance_score: 65, earnings_score: null,
    news_score: 50, narrative_score: 60, module_details: null, status: "complete",
    red_flags: [
      { id: "1", flag_type: "restatement", severity: "moderate", period: "2016", event_date: null,
        description: "=HYPERLINK(\"x\") no formal amendment on record" },
      { id: "2", flag_type: "governance", severity: "high", period: null, event_date: null, description: "@SUM(A1)" },
    ],
  }

  it("neutralises text cells that look like formulas and leaves numbers alone", () => {
    const csv = buildForensicsCsv("+ACME", "2026-08-04", { revenue: { divergences: [{ period: "-2025", divergence: -0.5 }] } }, analysis)
    expect(csv).toContain("'+ACME,")
    expect(csv).toContain("'-2025,-0.5")
    expect(csv).toContain("\"'=HYPERLINK(")
    expect(csv).toContain("'@SUM(A1)")
  })

  it("includes the assessment and neutral flag labels", () => {
    const csv = buildForensicsCsv("ACME", "2026-08-04", null, analysis)
    expect(csv).toContain("Verdict,Limited Data")
    expect(csv).toContain("Run ID,run-1")
    expect(csv).toContain("Formula version,not recorded")
    expect(csv).toContain("Reported difference,moderate,filing")
    expect(csv).toContain("Governance news,high,unverified")
    expect(csv).toContain("No forensic series data is available")
  })
})

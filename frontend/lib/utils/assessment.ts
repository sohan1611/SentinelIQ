import type { AnalysisResult, Assessment, AssessmentModule, InputStatus, ModuleId } from "@/types/analysis"

/** `recorded` is false when the backend sent no coverage decision for this result. */
export type DisplayAssessment = Assessment & { recorded: boolean }

export const STALE_AFTER_DAYS = 30
export const REUSE_WINDOW_HOURS = 6 // mirrors ANALYSIS_CACHE_TTL in the backend

export const STATUS_TEXT: Record<InputStatus, string> = {
  measured: "Measured",
  substituted: "Substituted neutral value",
  unavailable: "Unavailable",
  not_recorded: "Not recorded",
}

const FALLBACK_MODULES: { id: ModuleId; label: string }[] = [
  { id: "financial", label: "Financial Quality" },
  { id: "cashflow", label: "Cash Flow Integrity" },
  { id: "governance", label: "Governance Risk" },
  { id: "earnings", label: "Earnings Quality" },
  { id: "news", label: "News Sentiment" },
  { id: "narrative", label: "Narrative (experimental)" },
]

type ScoredAnalysis = Pick<
  AnalysisResult,
  | "assessment" | "financial_score" | "cashflow_score" | "governance_score"
  | "earnings_score" | "news_score" | "narrative_score"
>

// Without an assessment we cannot know what was measured, so the result is
// treated as limited and nothing about its coverage is claimed.
export function getAssessment(analysis: ScoredAnalysis): DisplayAssessment {
  if (analysis.assessment) return { ...analysis.assessment, recorded: true }

  const modules: AssessmentModule[] = FALLBACK_MODULES.map(({ id, label }) => {
    const score = analysis[`${id}_score`] ?? null
    return {
      id,
      label,
      score,
      status: score === null ? "unavailable" : "not_recorded",
      included: false,
      base_weight: 0,
      effective_weight: 0,
      detail: "Input detail was not recorded.",
      item_count: null,
      latest_source_date: null,
    }
  })

  return {
    recorded: false,
    formula_version: 1,
    limited: true,
    verdict: "Limited Data",
    risk_level: null,
    confidence: "low",
    measured_count: 0,
    populated_count: modules.filter((m) => m.id !== "narrative" && m.score !== null).length,
    total_count: 5,
    financials_assessed: [analysis.financial_score, analysis.cashflow_score, analysis.earnings_score].some((s) => s != null),
    reason: "Coverage was not recorded for this result.",
    modules,
    component_warnings: [],
    latest_source_date: null,
  }
}

export function coverageText(a: DisplayAssessment): string {
  if (!a.recorded) return "Coverage not recorded."
  return `${a.measured_count} of ${a.total_count} measured, ${a.populated_count} of ${a.total_count} with a value.`
}

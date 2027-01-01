// Fields added by the audit fixes are optional: the frontend can deploy before the backend.
export type InputStatus = "measured" | "substituted" | "unavailable" | "not_recorded";

export type ModuleId = "financial" | "cashflow" | "governance" | "earnings" | "news" | "narrative";

export interface AssessmentModule {
  id: ModuleId;
  label: string;
  score: number | null;
  status: InputStatus;
  included: boolean;
  base_weight: number;
  effective_weight: number;
  detail: string;
  item_count: number | null;
  latest_source_date: string | null;
}

export type RiskLevelId = "severe" | "high" | "moderate" | "low" | "strong";

export interface Assessment {
  formula_version: 1 | 2;
  limited: boolean;
  verdict: string;
  risk_level: RiskLevelId | null;
  confidence: "low" | "medium" | "high";
  measured_count: number;
  populated_count: number;
  total_count: 5;
  financials_assessed: boolean;
  reason: string | null;
  modules: AssessmentModule[];
  component_warnings: { label: string; score: number }[];
  latest_source_date: string | null;
}

export interface FilingValue {
  value: number;
  form: string;
  filed: string;
  url: string | null;
}

export interface FilingChange {
  metric: string;
  period_end: string;
  currency: "USD";
  estimated: boolean;
  note: string | null;
  change_pct: number | null;
  original: FilingValue;
  later: FilingValue;
  formal_amendment: boolean;
}

export interface NewsSource {
  quote: string;
  publisher: string | null;
  url: string | null;
  published_at: string | null;
  event_date: string | null;
  first_observed: string;
  ai_summary: string | null;
}

export interface RedFlag {
  id: string;
  flag_type: string;
  severity: string;
  description: string;
  period: string | null;
  event_date: string | null;
  label?: string;
  verification?: "filing" | "computed" | "unverified";
  filing_change?: FilingChange | null;
  news_source?: NewsSource | null;
}

export interface DivergencePoint {
  period: string;
  divergence: number;
}

export interface ReceivablesRatioPoint {
  period: string;
  recv_ratio: number;
}

export interface AccrualRatioPoint {
  period: string;
  accrual_ratio: number;
}

export interface MarginPoint {
  period: string;
  gross_margin: number;
}

export interface NetIncomePoint {
  period: string;
  net_income: number;
}

export interface DebtMetricPoint {
  period: string;
  debt_to_revenue: number;
  debt_growth: number;
  interest_coverage: number | null;
}

export interface NarrativeSnapshotData {
  period: string;
  statement_text: string;
  sentiment_label: string;
  sentiment_score: number;
  source: string;
}

export interface ToneShift {
  period: string;
  severity: string;
  description: string;
}

export interface GeminiRawResponse {
  finish_reason: string | null;
  safety_ratings: Array<{ category: string; probability: string }>;
  prompt_token_count: number | null;
  candidates_token_count: number | null;
}

export interface GovernanceProvenance {
  model_id: string | null;
  prompt: string | null;
  raw_response: GeminiRawResponse | null;
  low_confidence: boolean;
}

export interface GovernanceFlagDetail {
  flag_type: string;
  severity: string;
  description: string;
  period: string | null;
  source_quote: string | null;
  ai_summary: string | null;
}

export interface FilingRef {
  accession: string;
  form: string;
  filed: string;
  url: string | null;
}

export interface RestatementCheckDetails {
  coverage: boolean;
  facts_checked: number;
  unique_filings?: number | null;
  fiscal_years?: number | null;
  filings?: FilingRef[];
}

export interface AsFiledAggregate {
  as_filed: number;
  current: number;
  modules: string[];
  as_filed_periods: string[];
  current_periods: string[];
}

export interface EarningsStep {
  period: string;
  gross_margin: number | null;
  margin_delta: number | null;
  net_income_growth: number | null;
  revenue_growth: number | null;
  deduction: number;
  reason: string | null;
}

export interface AsFiledModuleDetails {
  coverage: boolean;
  period_count: number;
  scores: Partial<Record<"financial" | "cashflow" | "earnings" | "debt", number>>;
  delta: Partial<Record<"financial" | "cashflow" | "earnings" | "debt", number>>;
  aggregate?: AsFiledAggregate | null;
  aggregate_note?: string;
}

export interface ModuleScores {
  financial?: number;
  cashflow?: number;
  earnings?: number;
  debt?: number;
  governance?: number;
  narrative?: number;
  news?: number;
}

interface ModuleInput {
  status: InputStatus;
  score: number | null;
  item_count: number | null;
  latest_date: string | null;
}

export interface ModuleDetails {
  /** 0 = legacy row (pre-Phase-15, schema_version key absent); 1 = current typed shape */
  schema_version?: number;
  formula_version?: 1 | 2;
  inputs?: Partial<Record<ModuleId | "revenue" | "debt", ModuleInput>>;
  scores?: ModuleScores;
  confidence?: "low" | "medium" | "high";
  revenue?: {
    divergences?: DivergencePoint[];
    recv_ratios?: ReceivablesRatioPoint[];
  };
  cashflow?: {
    accrual_ratios?: AccrualRatioPoint[];
  };
  earnings?: {
    margins?: MarginPoint[];
    net_incomes?: NetIncomePoint[];
    steps?: EarningsStep[];
    variability?: number | null;
    variability_deduction?: number;
  };
  debt?: {
    debt_metrics?: DebtMetricPoint[];
  };
  narrative?: {
    snapshots?: NarrativeSnapshotData[];
    tone_shifts?: ToneShift[];
    source?: "edgar_mdna" | "news_headlines" | "none";
  };
  governance?: {
    provenance?: GovernanceProvenance;
    low_confidence?: boolean;
    flags?: GovernanceFlagDetail[];
  };
  financial_data_status?: string | null;
  restatement_check?: RestatementCheckDetails;
  as_filed?: AsFiledModuleDetails;
}

export interface CompareItem {
  ticker: string;
  company_name: string | null;
  found: boolean;
  analysis: AnalysisResult | null;
  red_flag_count: number;
}

export interface AnalysisResult {
  id: string;
  company_id: string;
  run_at: string;
  integrity_score: number | null;
  financial_score: number | null;
  cashflow_score: number | null;
  governance_score: number | null;
  earnings_score: number | null;
  narrative_score: number | null;
  news_score: number | null;
  module_details: ModuleDetails | null;
  status: string;
  assessment?: Assessment;
}

export interface AnalysisResultWithFlags extends AnalysisResult {
  red_flags: RedFlag[];
}

export interface AnalysisHistoryItem {
  id: string;
  run_at: string;
  integrity_score: number | null;
  financial_score: number | null;
  cashflow_score: number | null;
  governance_score: number | null;
  earnings_score: number | null;
  narrative_score: number | null;
  news_score: number | null;
  limited?: boolean;
  verdict?: string;
}

export interface RecentAnalysis {
  ticker: string;
  name: string;
  run_at: string;
  integrity_score: number | null;
  verdict: string;
  limited: boolean;
}

export interface AnalysisStatus {
  status: string;
  integrity_score: number | null;
  stage: string;
  elapsed_seconds: number;
}

export interface AnalysisRunResponse {
  analysis_id: string;
  status: string;
}

export interface AnalysisUsage {
  used: number;
  limit: number | null;
  remaining: number | null;
  resets_at: string;
  tier: string;
}

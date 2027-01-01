from pydantic import BaseModel, ValidationError, computed_field, field_validator
from uuid import UUID
from datetime import datetime
from typing import Optional, List, Dict, Any, Literal

from app.core.scoring.assessment import Assessment, assess

# Incremented whenever ModuleDetails adds a new required field or changes
# the shape of an existing sub-model. Readers treat schema_version == 0 as
# "legacy" (pre-Phase-15 row — all optional fields will have their defaults).
CURRENT_SCHEMA_VERSION = 2


class AnalysisUsageResponse(BaseModel):
    used: int
    limit: int | None
    remaining: int | None
    resets_at: datetime
    tier: str


class FilingValue(BaseModel):
    value: float
    form: str
    filed: str
    url: Optional[str] = None


class FilingChange(BaseModel):
    metric: str
    period_end: str
    currency: Literal["USD"] = "USD"
    estimated: bool = False
    note: Optional[str] = None
    change_pct: Optional[float] = None
    original: FilingValue
    later: FilingValue
    formal_amendment: bool


class NewsSource(BaseModel):
    quote: str
    publisher: Optional[str] = None
    url: Optional[str] = None
    published_at: Optional[str] = None
    event_date: Optional[str] = None
    first_observed: str
    ai_summary: Optional[str] = None


class RedFlagResponse(BaseModel):
    id: UUID
    flag_type: str
    severity: str
    description: str
    period: Optional[str] = None
    event_date: Optional[datetime] = None
    label: str = ""
    verification: Literal["filing", "computed", "unverified"] = "computed"
    filing_change: Optional[FilingChange] = None
    news_source: Optional[NewsSource] = None

    class Config:
        from_attributes = True


class NarrativeSnapshotResponse(BaseModel):
    id: UUID
    company_id: UUID
    period: Optional[str] = None
    statement_text: Optional[str] = None
    sentiment_label: Optional[str] = None
    sentiment_score: Optional[float] = None
    source: Optional[str] = None
    fetched_at: Optional[datetime] = None

    class Config:
        from_attributes = True


# ---------------------------------------------------------------------------
# Typed forensic sub-models (Phase 15 — each mirrors frontend/types/analysis.ts)
# ---------------------------------------------------------------------------

class DivergencePoint(BaseModel):
    period: str
    divergence: float


class ReceivablesRatioPoint(BaseModel):
    period: str
    recv_ratio: float


class RevenueModuleDetails(BaseModel):
    divergences: List[DivergencePoint] = []
    recv_ratios: List[ReceivablesRatioPoint] = []


class AccrualRatioPoint(BaseModel):
    period: str
    accrual_ratio: float


class CashflowModuleDetails(BaseModel):
    accrual_ratios: List[AccrualRatioPoint] = []


class MarginPoint(BaseModel):
    period: str
    gross_margin: float


class NetIncomePoint(BaseModel):
    period: str
    net_income: float


class EarningsModuleDetails(BaseModel):
    margins: List[MarginPoint] = []
    net_incomes: List[NetIncomePoint] = []
    # One entry per compared year; with variability_deduction they sum to 100 - score.
    steps: List[Dict[str, Any]] = []
    variability: Optional[float] = None
    variability_deduction: float = 0


class DebtMetricPoint(BaseModel):
    period: str
    debt_to_revenue: float
    debt_growth: float
    interest_coverage: Optional[float] = None


class DebtModuleDetails(BaseModel):
    debt_metrics: List[DebtMetricPoint] = []


# ---------------------------------------------------------------------------
# AI / narrative / governance sub-models (unchanged from Phase 14)
# ---------------------------------------------------------------------------

class NarrativeModuleDetails(BaseModel):
    snapshots: List[Dict[str, Any]] = []
    statements_used: int = 0
    provenance: List[Dict[str, Any]] = []
    tone_shifts: List[Dict[str, Any]] = []
    # "edgar_mdna" = management's own MD&A from SEC 10-K/10-Q filings;
    # "news_headlines" = the press-coverage fallback; "none" = too little data to compare.
    # The default preserves backward compatibility with rows written before this phase,
    # which were all news-derived.
    source: str = "news_headlines"


class GovernanceModuleDetails(BaseModel):
    provenance: Dict[str, Any] = {}
    low_confidence: bool = False
    flags: List[Dict[str, Any]] = []


class RestatementCheckDetails(BaseModel):
    """Phase 36: distinguishes 'checked, no restatements found' from 'no
    EDGAR coverage for this company' -- absence of flags must never be
    silently read as a clean check when coverage itself is the unknown."""
    coverage: bool = False
    facts_checked: int = 0
    # None = not recorded (older runs).
    unique_filings: Optional[int] = None
    fiscal_years: Optional[int] = None
    filings: List[Dict[str, Any]] = []
    changes: List[Dict[str, Any]] = []


class AsFiledModuleDetails(BaseModel):
    """Phase 42 / C-2: a second, parallel score computed from SEC EDGAR's
    as-originally-filed figures (earliest filed_date per period) instead of
    yfinance's current restated view. Purely additive -- does not feed
    fraud_scorer.py or the headline Integrity Score. coverage mirrors
    restatement_check's same distinction: "EDGAR data existed to check"
    versus "scores happened to be computed" -- a company with coverage but
    fewer than 2 usable annual periods still has coverage=True, with scores
    degrading to the forensic modules' own existing 50.0 fallback."""
    coverage: bool = False
    period_count: int = 0
    scores: Dict[str, float] = {}
    delta: Dict[str, float] = {}
    aggregate: Optional[Dict[str, Any]] = None
    aggregate_note: str = "Not recorded for this run."


class InputRecord(BaseModel):
    status: str
    item_count: Optional[int] = None
    latest_date: Optional[str] = None
    score: Optional[float] = None


# ---------------------------------------------------------------------------
# Versioned top-level container (schema_version = 0 means pre-Phase-15 row)
# ---------------------------------------------------------------------------

class ModuleDetails(BaseModel):
    schema_version: int = 0
    # 1 = neutral 50s could be scored; 2 = unusable inputs are excluded.
    formula_version: int = 1
    inputs: Dict[str, InputRecord] = {}
    scores: Dict[str, float] = {}
    confidence: Optional[str] = None
    revenue: RevenueModuleDetails = RevenueModuleDetails()
    cashflow: CashflowModuleDetails = CashflowModuleDetails()
    earnings: EarningsModuleDetails = EarningsModuleDetails()
    debt: DebtModuleDetails = DebtModuleDetails()
    narrative: NarrativeModuleDetails = NarrativeModuleDetails()
    governance: GovernanceModuleDetails = GovernanceModuleDetails()
    financial_data_status: Optional[str] = None
    restatement_check: RestatementCheckDetails = RestatementCheckDetails()
    as_filed: AsFiledModuleDetails = AsFiledModuleDetails()


# ---------------------------------------------------------------------------
# API response schemas
# ---------------------------------------------------------------------------

class AnalysisResultResponse(BaseModel):
    id: UUID
    company_id: UUID
    run_at: datetime
    integrity_score: Optional[float] = None
    financial_score: Optional[float] = None
    cashflow_score: Optional[float] = None
    governance_score: Optional[float] = None
    earnings_score: Optional[float] = None
    narrative_score: Optional[float] = None
    news_score: Optional[float] = None
    module_details: Optional[ModuleDetails] = None
    status: str

    class Config:
        from_attributes = True

    @field_validator("module_details", mode="before")
    @classmethod
    def tolerate_malformed_details(cls, value):
        # A bad section in an old row must not turn the whole result into a 500.
        if not isinstance(value, dict):
            return value if isinstance(value, ModuleDetails) else None
        value = dict(value)
        while True:
            try:
                return ModuleDetails.model_validate(value)
            except ValidationError as exc:
                for error in exc.errors():
                    value.pop(error["loc"][0], None)

    @computed_field
    @property
    def assessment(self) -> Assessment:
        return assess(self)


class AnalysisHistoryItem(BaseModel):
    id: UUID
    run_at: datetime
    integrity_score: Optional[float] = None
    financial_score: Optional[float] = None
    cashflow_score: Optional[float] = None
    governance_score: Optional[float] = None
    earnings_score: Optional[float] = None
    narrative_score: Optional[float] = None
    news_score: Optional[float] = None
    limited: bool = False
    verdict: str = ""

    class Config:
        from_attributes = True


class RecentAnalysisItem(BaseModel):
    ticker: str
    name: str
    run_at: datetime
    integrity_score: Optional[float] = None
    verdict: str
    limited: bool


class AnalysisStatusResponse(BaseModel):
    status: str
    integrity_score: Optional[float] = None
    stage: str
    elapsed_seconds: int


class CompareItemResponse(BaseModel):
    """Phase 37 (F5, scoped to a comparison view): one column of GET
    /analysis/compare. `found=False` means the ticker isn't a known company
    at all; `found=True, analysis=None` means it's a known company with no
    completed analysis yet -- two distinct honest states, never collapsed
    into a single silent gap."""
    ticker: str
    company_name: Optional[str] = None
    found: bool
    analysis: Optional[AnalysisResultResponse] = None
    red_flag_count: int = 0


class AnalysisRunRequest(BaseModel):
    ticker: str


class AnalysisRunResponse(BaseModel):
    analysis_id: UUID
    status: str

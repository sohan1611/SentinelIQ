import { fireEvent, render, screen, within } from "@testing-library/react"
import { describe, expect, it, vi } from "vitest"
import FinancialsPage from "@/app/(app)/company/[ticker]/financials/page"
import { IntegrityScoreGauge } from "@/components/charts/IntegrityGauge"
import { RedFlagTimeline } from "@/components/charts/RedFlagTimeline"
import { getAssessment, type DisplayAssessment } from "@/lib/utils/assessment"
import type { AssessmentModule, ModuleDetails, RedFlag } from "@/types/analysis"
import { ModuleList, ScoreArithmetic } from "./ModuleBreakdown"
import { RedFlagItem } from "./RedFlagItem"
import { SavedResultNotice } from "./VerdictSummary"

vi.mock("@/contexts/ToastContext", () => ({ useToast: () => ({ showToast: vi.fn() }) }))
vi.mock("@/lib/hooks/useReducedMotion", () => ({ useReducedMotion: () => true }))
const { useCompanyContext } = vi.hoisted(() => ({ useCompanyContext: vi.fn() }))
vi.mock("@/contexts/CompanyContext", () => ({ useCompanyContext }))
vi.mock("react", async (importOriginal) => ({
  ...await importOriginal<typeof import("react")>(),
  use: () => ({ ticker: "KO" }),
}))

const unscored = {
  financial_score: null, cashflow_score: null, governance_score: 100,
  earnings_score: null, news_score: 50, narrative_score: 60,
}

const entry = (over: Partial<AssessmentModule>): AssessmentModule => ({
  id: "news", label: "News Sentiment", score: 50, status: "measured", included: true,
  base_weight: 0.111, effective_weight: 0.4, detail: "", item_count: 12,
  latest_source_date: "2026-12-30", ...over,
})

const assessment: DisplayAssessment = {
  ...getAssessment(unscored),
  recorded: true,
  formula_version: 2,
  modules: [
    entry({ id: "governance", label: "Governance Risk", score: 100, effective_weight: 0.6 }),
    entry({}),
    entry({ id: "narrative", label: "Filing Narrative (experimental)", score: 60, included: false, effective_weight: 0 }),
  ],
}

describe("financials scores", () => {
  const renderFinancials = (details: ModuleDetails) => {
    useCompanyContext.mockReturnValue({
      analysis: { ...unscored, financial_score: 80, cashflow_score: 80, module_details: details },
      isLoading: false,
    })
    return render(<FinancialsPage params={Promise.resolve({ ticker: "KO" })} />)
  }

  it.each([
    [2, "all 19 fiscal years", "19 fiscal years"],
    [1, "all recorded periods", "19 period ends"],
  ] as const)("labels as-filed coverage and omits the delta for formula %s", (formula_version, scope, coverage) => {
    const { container } = renderFinancials({
      formula_version,
      as_filed: {
        coverage: true, period_count: 19,
        scores: { financial: 52.5, cashflow: 52.5, debt: 70 },
        delta: { financial: -27.5, cashflow: -27.5, debt: 5 },
      },
    })

    expect(container).toHaveTextContent(`As filed, ${scope}: 52.5`)
    expect(container).toHaveTextContent(`Revenue and debt, as filed, ${scope}: 52.5`)
    expect(container).toHaveTextContent(`As-filed scores cover ${coverage} as first filed`)
    expect(container).not.toHaveTextContent("-27.5")
    expect(container).not.toHaveTextContent("+5.0")
  })

  it("shows the recorded revenue and debt scores", () => {
    renderFinancials({
      formula_version: 2,
      inputs: {
        revenue: { status: "measured", score: 68, item_count: 4, latest_date: null },
        debt: { status: "measured", score: 92, item_count: 4, latest_date: null },
      },
      scores: { debt: 90 },
    })

    expect(screen.getByRole("heading", { name: "Revenue Quality" })).toBeInTheDocument()
    expect(screen.getByText("68.0 / 100")).toBeInTheDocument()
    expect(screen.getByText("92.0 / 100")).toBeInTheDocument()
  })

  it("labels the legacy average and preserves the legacy debt score", () => {
    renderFinancials({ scores: { debt: 92 } })

    const heading = screen.getByRole("heading", { name: "Financial Quality (revenue and debt average)" })
    expect(heading.parentElement?.parentElement).toHaveTextContent("80.0 / 100")
    expect(screen.getByText("92.0 / 100")).toBeInTheDocument()
  })

  it("shows unavailable for a recorded unavailable revenue input", () => {
    renderFinancials({
      formula_version: 2,
      inputs: { revenue: { status: "unavailable", score: 50, item_count: 0, latest_date: null } },
    })

    const heading = screen.getByRole("heading", { name: "Revenue Quality" })
    expect(heading.parentElement?.parentElement).toHaveTextContent("Unavailable")
    expect(heading.parentElement?.parentElement).not.toHaveTextContent("/ 100")
  })
})

describe("limited results", () => {
  it("shows Limited Data above the number and no band", () => {
    render(<IntegrityScoreGauge score={65} verdict="Limited Data" riskLevel={null} limited lastAnalyzed="4 Aug 2026" />)
    const label = screen.getByText("Limited Data")
    expect(label.compareDocumentPosition(screen.getByText("65.0")) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy()
    expect(screen.queryByText(/Risk|Integrity$/)).toBeNull()
  })

  it("shows no number when there is no score, never 0", () => {
    const { container } = render(
      <IntegrityScoreGauge score={null} verdict="Limited Data" riskLevel={null} limited lastAnalyzed="—" />
    )
    expect(screen.getByText("No score")).toBeInTheDocument()
    expect(container).not.toHaveTextContent("0.0")
    expect(screen.queryByRole("meter")).toBeNull()
  })

  it("is cautious when the backend sends no assessment", () => {
    const fallback = getAssessment(unscored)
    expect(fallback).toMatchObject({ limited: true, verdict: "Limited Data", risk_level: null, recorded: false })
    render(<ModuleList assessment={fallback} />)
    expect(screen.getByText("Coverage not recorded.")).toBeInTheDocument()
  })

  it("dates a saved result and marks it stale, with failures in the past tense", () => {
    render(
      <SavedResultNotice assessment={assessment} runAt="2026-08-04T10:00:00" financialDataStatus="unavailable"
        now={Date.parse("2027-01-01T10:00:00Z")} />
    )
    expect(screen.getByText(/Saved result from 4 Aug 2026, 150 days old/)).toBeInTheDocument()
    expect(screen.getByText(/more than 30 days old/)).toBeInTheDocument()
    expect(screen.getByText("Financial data was unavailable during the 4 Aug 2026 run.")).toBeInTheDocument()
    expect(screen.getByText(/under 6 hours old/)).toBeInTheDocument()
  })
})

describe("module breakdown", () => {
  it("keeps news and narrative values apart", () => {
    render(<ModuleList assessment={assessment} />)
    expect(within(screen.getByTestId("module-news")).getByText("50.0")).toBeInTheDocument()
    const narrative = screen.getByTestId("module-narrative")
    expect(within(narrative).getByText("60.0")).toBeInTheDocument()
    expect(narrative).toHaveTextContent("Weight 0%")
  })

  it("adds the included rows to the displayed tenth", () => {
    render(<ScoreArithmetic assessment={assessment} score={80} />)
    fireEvent.click(screen.getByRole("button", { name: "How this score adds up" }))
    expect(screen.getByRole("row", { name: "Sum 80" })).toBeInTheDocument()
    expect(screen.queryByText(/do not reproduce/)).toBeNull()
  })
})

const flag: RedFlag = {
  id: "f1", flag_type: "governance", severity: "high", description: "SEC inquiry reported",
  period: null, event_date: null, label: "Governance news", verification: "unverified",
  news_source: {
    quote: "Regulators opened an inquiry.", publisher: "Example Wire", url: "javascript:alert(1)",
    published_at: "2026-08-01", event_date: null, first_observed: "2026-08-04", ai_summary: null,
  },
}

describe("flags", () => {
  it("uses a named native disclosure button that keeps focus", () => {
    render(<RedFlagItem severity="high" date="Undated" description={flag.description} type="Governance news" flag={flag} analysisId="a" />)
    const button = screen.getByRole("button", { name: /^Evidence for Governance news/ })
    const region = document.getElementById(button.getAttribute("aria-controls") as string)
    expect(button).toHaveAttribute("aria-expanded", "false")
    button.focus()
    fireEvent.click(button)
    expect(button).toHaveAttribute("aria-expanded", "true")
    fireEvent.click(button)
    expect(button).toHaveAttribute("aria-expanded", "false")
    expect(button).toHaveFocus()
    expect(region).toHaveTextContent("Example Wire")
    expect(region).toHaveTextContent("Event date: not recorded")
    expect(screen.getByText("Unverified")).toBeInTheDocument()
    expect(screen.getByRole("button", { name: /^Report an issue with Governance news/ })).toBeInTheDocument()
    expect(screen.queryByRole("link")).toBeNull()
  })

  it("lists undated events outside the timeline", () => {
    render(<RedFlagTimeline flags={[{ ...flag, description: "Inquiry" }]} />)
    expect(screen.getByRole("heading", { name: "Undated" })).toBeInTheDocument()
    expect(screen.getByText("High: Inquiry")).toBeInTheDocument()
  })

  it("sorts by event date with partial dates at their start and keeps ties in input order", () => {
    const events = Object.freeze([
      { ...flag, id: "later", event_date: "2017-08-04", description: "Later" },
      { ...flag, id: "month", event_date: "2017-08", description: "Month" },
      { ...flag, id: "oldest", event_date: "2012", description: "Oldest" },
      { ...flag, id: "tie", event_date: "2017-08-01", description: "Tie" },
      { ...flag, id: "year", event_date: "2017", description: "Year" },
      { ...flag, id: "previous", event_date: "2016-10-15", description: "Previous" },
    ])
    render(<RedFlagTimeline flags={events} />)

    expect(screen.getAllByRole("listitem").map((item) => item.title)).toEqual([
      "Oldest", "Previous", "Year", "Month", "Tie", "Later",
    ])
    expect(events.map((event) => event.id)).toEqual(["later", "month", "oldest", "tie", "year", "previous"])
    expect(screen.getByText("Aug 2017")).toBeInTheDocument()
    expect(screen.getByText("2017")).toBeInTheDocument()
  })

  it("shows the flag type above the dot and keeps the description accessible", () => {
    render(<RedFlagTimeline flags={[{ ...flag, event_date: "2026-08", label: undefined }]} />)

    const item = screen.getByRole("listitem", { name: "High severity: SEC inquiry reported, Aug 2026" })
    expect(within(item).getByText("Governance news")).toBeInTheDocument()
    expect(within(item).queryByText(flag.description)).toBeNull()
    expect(item).toHaveAttribute("title", flag.description)
  })
})

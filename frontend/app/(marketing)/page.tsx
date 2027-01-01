import Link from "next/link";
import { SearchBar } from "@/components/layout/SearchBar";
import { Badge } from "@/components/ui/Badge";

export default function LandingPage() {
  return (
    <div className="w-full bg-canvas text-text-primary font-sans">
      
      {/* SECTION 2 — Hero */}
      <section className="pt-16 md:pt-24 pb-16 md:pb-20 px-5 md:px-6 max-w-[720px] mx-auto text-center flex flex-col items-center">
        <div className="text-[10px] md:text-[11px] font-sans uppercase tracking-[0.1em] text-text-secondary mb-6">
          CORPORATE FRAUD EARLY WARNING
        </div>
        
        <h1 className="font-serif text-[36px] md:text-[56px] font-normal text-text-primary leading-[1.2] md:leading-[1.15] max-w-[600px] mb-6">
          Know before the market does.
        </h1>
        
        <p className="font-sans text-[15px] md:text-[18px] text-text-secondary leading-[1.65] max-w-[560px] mb-10 md:mb-12">
          SentinelIQ screens public companies for accounting red flags. It reads financial statements, SEC filings and news coverage, scores what it finds from <span className="font-mono">0</span> to <span className="font-mono">100</span>, and explains every flag in plain language. Reports are assembled by code from saved results. AI only reads headlines and filing text.
        </p>

        <div className="w-full max-w-[640px] mb-4">
          <SearchBar variant="hero" label="Search companies by name or ticker" />
        </div>
        
        <div className="font-sans text-[11px] md:text-[12px] text-text-muted">
          Free account · <span className="font-mono">5</span> analyses a month · No credit card
        </div>
      </section>

      {/* SECTION 4 — Feature Strip */}
      <section className="py-16 md:py-24 px-0 md:px-6">
        <div className="max-w-[1080px] mx-auto grid grid-cols-1 md:grid-cols-3 divide-y md:divide-y-0 md:divide-x divide-border">
          
          <div className="px-5 md:px-0 md:pr-12 py-8 md:py-0">
            <div className="font-sans text-[10px] uppercase tracking-[0.08em] text-text-secondary mb-4">
              FINANCIAL FORENSICS
            </div>
            <h3 className="font-sans text-[17px] font-semibold text-text-primary leading-[1.4] mb-4">
              Revenue growth that doesn&apos;t match cash flow is a classic warning sign.
            </h3>
            <p className="font-sans text-[14px] text-text-secondary leading-[1.7]">
              SentinelIQ tracks the gap between reported earnings and the cash a business actually generates — plus receivables, margins and debt load across several years of statements.
            </p>
          </div>

          <div className="px-5 md:px-12 py-8 md:py-0">
            <div className="font-sans text-[10px] uppercase tracking-[0.08em] text-text-secondary mb-4">
              NARRATIVE ANALYSIS
            </div>
            <h3 className="font-sans text-[17px] font-semibold text-text-primary leading-[1.4] mb-4">
              Management&apos;s own words, compared over time.
            </h3>
            <p className="font-sans text-[14px] text-text-secondary leading-[1.7]">
              For companies that file <span className="font-mono">10-Ks</span> and <span className="font-mono">10-Qs</span> with the SEC, our AI compares the tone of management&apos;s discussion across recent filings and flags sharp shifts. It is experimental and shown for reference — it does not affect the score.
            </p>
          </div>

          <div className="px-5 md:px-0 md:pl-12 py-8 md:py-0">
            <div className="font-sans text-[10px] uppercase tracking-[0.08em] text-text-secondary mb-4">
              GOVERNANCE RISK
            </div>
            <h3 className="font-sans text-[17px] font-semibold text-text-primary leading-[1.4] mb-4">
              A CFO resignation is not a routine personnel change.
            </h3>
            <p className="font-sans text-[14px] text-text-secondary leading-[1.7]">
              SentinelIQ scans recent news coverage for executive departures, auditor changes, investigations and lawsuits — and only reports an event when it can quote the source. News events are not independently verified.
            </p>
          </div>

        </div>
      </section>

      {/* SECTION 5 — How It Works */}
      <section id="how-it-works" className="py-16 md:py-24 px-5 md:px-6">
        <div className="max-w-[1080px] mx-auto flex flex-col items-center">
          <div className="font-sans text-[10px] uppercase tracking-[0.08em] text-text-secondary mb-6 text-center">
            HOW IT WORKS
          </div>
          <h2 className="font-sans text-[22px] md:text-[28px] font-semibold text-text-primary text-center max-w-[520px] mb-6">
            Five independent analyses. One Corporate Integrity Score.
          </h2>
          <p className="font-sans text-[14px] md:text-[15px] text-text-secondary text-center max-w-[560px] leading-[1.7] mb-12 md:mb-16">
            Every investigation runs five scored checks — revenue quality, cash flow integrity, earnings quality, governance events and news sentiment — and combines them into one score from <span className="font-mono">0</span> to <span className="font-mono">100</span>. In new runs, a check with no usable data is left out and the other weights are rescaled. Older runs could count a neutral 50. With too little measured evidence the result reads Limited Data, and a confidence label counts only measured inputs.{" "}
            <Link href="/methodology" className="text-navy underline">See the decision table</Link>
          </p>

          <div className="w-full max-w-[800px]">
            <div className="flex h-[8px] rounded-full overflow-hidden mb-4">
              <div className="w-1/5 bg-risk-severe"></div>
              <div className="w-1/5 bg-risk-high"></div>
              <div className="w-1/5 bg-risk-moderate"></div>
              <div className="w-1/5 bg-navy"></div>
              <div className="w-1/5 bg-risk-strong"></div>
            </div>
            
            {/* Desktop Score Scale */}
            <div className="hidden md:flex justify-between w-full px-2 mb-10 font-mono text-[12px]">
              <div className="w-1/5 text-left text-risk-severe">0–20<br/>SEVERE RISK</div>
              <div className="w-1/5 text-center text-risk-high pr-6">21–40<br/>HIGH RISK</div>
              <div className="w-1/5 text-center text-risk-moderate">41–60<br/>MODERATE RISK</div>
              <div className="w-1/5 text-center text-navy pl-6">61–80<br/>LOW RISK</div>
              <div className="w-1/5 text-right text-risk-strong">81–100<br/>STRONG INTEGRITY</div>
            </div>

            {/* Mobile Score Scale (Initials only) */}
            <div className="flex md:hidden justify-between w-full px-1 mb-8 font-mono text-[10px]">
              <div className="w-1/5 text-left text-risk-severe">0–20<br/>SR</div>
              <div className="w-1/5 text-center text-risk-high">21–40<br/>HR</div>
              <div className="w-1/5 text-center text-risk-moderate">41–60<br/>MR</div>
              <div className="w-1/5 text-center text-navy">61–80<br/>LR</div>
              <div className="w-1/5 text-right text-risk-strong">81–100<br/>SI</div>
            </div>
            
            {/* Mobile Score Legend */}
            <div className="flex md:hidden flex-wrap items-center justify-center gap-x-4 gap-y-2 font-mono text-[10px] mb-10 text-text-secondary">
              <span>SR—Severe Risk</span>
              <span>HR—High Risk</span>
              <span>MR—Moderate Risk</span>
              <span>LR—Low Risk</span>
              <span>SI—Strong Integrity</span>
            </div>

            {/* Module Labels */}
            <div className="flex flex-col md:flex-row flex-wrap items-center justify-center gap-2 md:gap-2 font-sans text-[11px] text-text-muted text-center">
              <span>Financial Quality</span>
              <span className="hidden md:inline">·</span>
              <span>Cash Flow Integrity</span>
              <span className="hidden md:inline">·</span>
              <span>Earnings Quality</span>
              <span className="hidden md:inline">·</span>
              <span>Governance Risk</span>
              <span className="hidden md:inline">·</span>
              <span>News Sentiment</span>
            </div>
          </div>
        </div>
      </section>

      {/* Backtests */}
      <section id="backtests" className="py-16 md:py-24 px-5 md:px-6 bg-canvas">
        <div className="max-w-[1080px] mx-auto">
          <div className="font-sans text-[10px] uppercase tracking-[0.08em] text-text-secondary mb-6 text-center md:text-left">
            BACKTESTS
          </div>
          <h2 className="font-sans text-[22px] md:text-[24px] font-semibold text-text-primary max-w-[480px] mb-6 text-center md:text-left mx-auto md:mx-0">
            We test the model on known frauds — and publish what it misses.
          </h2>
          <p className="font-sans text-[14px] text-text-secondary max-w-[520px] leading-[1.7] mb-10 md:mb-12 text-center md:text-left mx-auto md:mx-0">
            Two historical backtests ship with the code, run on reconstructed figures from each company&apos;s published statements. They show what the scoring engine catches today — and where its blind spots are.
          </p>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-4 md:gap-6 mb-10">
            <div className="bg-surface border border-border rounded-[8px] p-4 md:p-5 flex flex-col">
              <div className="font-sans text-[14px] font-semibold text-text-primary mb-1">Enron Corporation</div>
              <div className="font-mono text-[12px] text-navy mb-4 md:mb-6">
                ENE <span className="text-text-secondary">· FY1997–FY2000</span>
              </div>
              <div className="flex items-baseline mb-4 font-mono">
                <span className="text-[28px] md:text-[36px] font-bold text-navy">78</span>
                <span className="text-[12px] md:text-[16px] text-text-secondary ml-1">/100</span>
              </div>
              <div className="mb-4">
                <Badge risk="low">LOW RISK</Badge>
              </div>
              <p className="mb-4 rounded-[6px] border border-[#C47A14] bg-[#FDF2DC] px-3 py-2 font-sans text-[12px] font-medium text-text-primary">
                Component warning: the 78 average hides a severe weakness. Revenue Quality is <span className="font-mono">5/100</span>.
              </p>
              <p className="font-sans text-[11px] md:text-[12px] text-text-secondary leading-[1.6]">
                Revenue Quality scored <span className="font-mono">5/100</span> — revenue grew far faster than operating cash flow. The overall score still landed in Low Risk: Enron&apos;s off-balance-sheet debt never appeared on its reported balance sheet, so the debt and cash-flow checks read clean.
              </p>
            </div>

            <div className="bg-surface border border-border rounded-[8px] p-4 md:p-5 flex flex-col">
              <div className="font-sans text-[14px] font-semibold text-text-primary mb-1">Wirecard AG</div>
              <div className="font-mono text-[12px] text-navy mb-4 md:mb-6">
                WDI <span className="text-text-secondary">· FY2016–FY2018</span>
              </div>
              <div className="flex items-baseline mb-4 font-mono">
                <span className="text-[28px] md:text-[36px] font-bold text-risk-moderate">60</span>
                <span className="text-[12px] md:text-[16px] text-text-secondary ml-1">/100</span>
              </div>
              <div className="mb-4">
                <Badge risk="moderate">MODERATE RISK</Badge>
              </div>
              <p className="mb-4 rounded-[6px] border border-[#C47A14] bg-[#FDF2DC] px-3 py-2 font-sans text-[12px] font-medium text-text-primary">
                Component warning: the 60 average hides severe weaknesses. Revenue Quality is <span className="font-mono">10/100</span> and debt stress is <span className="font-mono">30/100</span>.
              </p>
              <p className="font-sans text-[11px] md:text-[12px] text-text-secondary leading-[1.6]">
                Revenue Quality scored <span className="font-mono">10/100</span> and debt stress <span className="font-mono">30/100</span>. The cash-flow and earnings checks read clean — the fraud lived in fictitious cash and receivables, which no current module examines directly.
              </p>
            </div>
          </div>

          <p className="font-sans text-[11px] text-text-muted text-center italic">
            Backtests use illustrative reconstructions of historical statements, not exact filed figures. Scores are screening signals — not accusations or investment advice.{" "}
            <Link href="/methodology" className="text-navy hover:underline">How scores are calculated →</Link>
          </p>
        </div>
      </section>

      {/* SECTION 7 — Second CTA */}
      <section className="bg-surface border-t border-b border-border py-16 md:py-24 px-5 md:px-6">
        <div className="max-w-[720px] mx-auto flex flex-col items-center text-center">
          <h2 className="font-sans text-[22px] md:text-[28px] font-semibold text-text-primary mb-4 md:mb-6">
            Start with any public company.
          </h2>
          <p className="font-sans text-[14px] md:text-[15px] text-text-secondary max-w-[440px] leading-[1.65] mb-8 md:mb-10">
            Search by ticker or company name — for example <span className="font-mono">AAPL</span>, Coca-Cola or Microsoft. Create a free account to run your first analysis.
          </p>
          <div className="w-full max-w-[640px]">
            <SearchBar variant="hero" label="Start a company investigation by name or ticker" />
          </div>
        </div>
      </section>

    </div>
  )
}

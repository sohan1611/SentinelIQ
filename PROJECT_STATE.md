# PROJECT_STATE — SentinelIQ

**Date:** 2026-12-10
**Status:** Authoritative current-state summary. Supersedes the forward-looking framing of
the mid-June 2026 planning docs; see `CLAUDE.md`'s amendment log for the detailed, phase-by-phase
ledger.

---

## Where it stands

SentinelIQ has been deployed on Render (backend) and Vercel (frontend) since
Phase 30. Development has shipped through **Phase 69**. See the amendment log in
[CLAUDE.md](CLAUDE.md) for the phase history and architectural decisions.

---

## What shipped since the mid-June 2026 planning docs

The five docs dated 2026-06-15 to 2026-06-17 (`NEXT_CODING_PHASES.md`, `FUTURE_ARCHITECTURE.md`,
`PROJECT_STATUS_FOR_OPUS.md`, `MANUAL_ACTIONS_FOR_FOUNDER.md`, `OPUS_ARCHITECTURAL_REVIEW.md`)
describe a project that "has never run live" and frame a large amount of now-completed work
as future. All of the following have since shipped:

| Phase(s) | What shipped |
|---|---|
| 36 | Restatement detector wired into the analysis pipeline |
| 37 | Company comparison view |
| 38 | Audit logging (F6) |
| 39–41 | Governance grounding, stuck-analysis reaper, EDGAR/cache bounds |
| **42** | **As-filed forensic score from SEC EDGAR (C-2)** — the docs' "highest-value data item," done for **$0** via keyless EDGAR access |
| 43 | Precision/recall validation harness (H-5) |
| 44 | Security hardening: rate limiting + security headers (H-2, S-1, S-2) |
| 45 | Reliability/observability + Gemini daily-budget guard (A-4, S-4, S-6) |
| 46 | Organization/role scaffolding (E-1) |
| 47 | Watchlist monitoring/alerting (E-4) |
| 48 | Per-stage DB session isolation (A-1) |
| 50 | Data-retention & incident-response policy (E-5) |
| 51 | Accessibility pass on charts/score cards (U-4) |
| 52 | Frontend test infrastructure + first suite (U-5 Step 1) |
| 53 | Real JWT token revocation (E-2) |
| 54 | Auth-gated analysis-output read endpoints (S-3) |
| 55 | Negation-aware RSS sentiment using VADER with a finance lexicon |
| 56 | Expanded frontend unit test coverage |
| 57 | Reconciled planning documents with shipped functionality |
| 58 | Built the SEC EDGAR 10-K/10-Q MD&A extractor |
| 59 | Reduced Neon idle compute with shallow liveness, a separate DB probe, and less frequent background jobs |
| 60 | Added safe-mode switches and on-demand reaping to reduce idle DB traffic |
| 61 | Upgraded yfinance to 1.5.2 and restored financial statement ingestion |
| 62 | Sanitized the backend URL environment value to handle a leading BOM and other invisible characters |
| 63 | Enforced the backend password policy and corrected client IP resolution for rate limiting |
| 64 | Skipped same-day narrative comparisons and refreshed the trend chart after new analyses |
| 65 | Added pipeline signal monitoring to the shallow health probe |
| 66 | Wired SEC MD&A into narrative scoring with a headline fallback |
| 67 | Preserved usable financial data when statement periods differ |
| 68 | Added a data-source coverage sweep across varied tickers |
| 69 | Added the same-origin API proxy, revised landing-page claims, enabled account settings and self-service deletion, broadened name search, and updated the landing-page gauge and mobile layout |
| 22 *(earlier)* | Legal pages: Terms, Privacy, Methodology, Data Sources |

---

## Open items / forward backlog

- Narrative remains experimental and zero-weight. Assigning it a weight after
  validation is an owner decision.
- MD&A extraction is heuristic and can return partial excerpts or miss sections.
- Refresh tokens are still unimplemented.
- Pinned Vercel aliases can continue serving older deployments. See the
  [alias list and canonical origin](docs/deployment.md#vercel-aliases).

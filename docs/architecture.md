# Architecture

## Component map

```text
Browser
  └─ Next.js 15 on Vercel
       └─ Same-origin /api/v1/* proxy → Cloudflare → FastAPI on Render (paid Starter)
                                                       ├─ Neon Postgres (Alembic migrations)
                                                       ├─ Yahoo Finance (yfinance statements and name search)
                                                       ├─ SEC EDGAR (XBRL facts and 10-K/10-Q MD&A)
                                                       ├─ Public RSS feeds (news)
                                                       └─ Gemini 2.5 Flash (governance, narrative, and reports)
```

The browser calls the frontend origin. Next.js middleware rewrites `/api/v1/*`
to the backend origin configured by `BACKEND_URL`. The auth cookie stays first-party
in the browser. See [proxy and cookie configuration](deployment.md#proxy--cookies-phase-69).

## Request flow for a full analysis

1. `POST /api/v1/analysis/run` checks authentication, the free account quota, and the result cache.
2. On a cache miss, FastAPI creates an `AnalysisResult(status="pending")` and schedules an in-process background task.
3. `analysis_worker.py` runs seven stages in sequence.
   - **Financials** fetches Yahoo Finance statements and persists `FinancialData` rows.
   - **Forensics** runs four deterministic modules and records flags. Where EDGAR facts are available, it checks for restatements and computes parallel as-filed forensic scores.
   - **Governance** evaluates RSS headlines with Gemini and records grounded events as `RedFlag` rows.
   - **Narrative** evaluates 10-K/10-Q MD&A with Gemini, using headlines when fewer than two MD&A excerpts are available. It persists narrative snapshots.
   - **News sentiment** applies VADER to RSS headlines.
   - **Score persistence** computes the weighted score and stores module details and confidence.
   - **Report** generates and stores a report.
4. The frontend polls `GET /api/v1/analysis/{id}/status` every three seconds.

Stage failures are isolated. Missing weighted scores are excluded when the weighted
average is calculated. Narrative and news use a neutral fallback of `50.0`. The reaper
marks stale pending or running jobs as `error` after interrupted deploys or restarts.

## Key architectural decisions (ADRs)

| ADR | Decision |
|---|---|
| ADR-004 | Governance and narrative calls use a pinned Gemini model at `temperature=0`. Prompts and response metadata are recorded in `module_details.{governance,narrative}.provenance`. |
| ADR-005/006 | Narrative is experimental and zero-weight pending validation. Since Phase 66 it uses SEC 10-K/10-Q MD&A as its primary input. Available scores from the other five modules are renormalized. |
| ADR-007 | Every accepted user-triggered analysis records an `AnalysisRun`, including cache hits. |
| ADR-008 | The deployment uses a single backend process with an in-memory cache and in-process background work. |
| ADR-010 | Stages isolate failures. `error` is the terminal status for interrupted analyses. |
| ADR-012 | Render probes unauthenticated `/health` for liveness. `/health/db` checks database connectivity on demand. |
| ADR-013 | Only fresh computations are counted toward the five-per-month free account quota. |

[Architectural decisions](../ARCHITECTURAL_DECISIONS.md)

## Database schema

The schema is defined by [Alembic migrations](../backend/alembic/versions/). A local
PostgreSQL instance is available through [Docker Compose](../docker-compose.yml).
Run `alembic upgrade head` to initialize the schema.

## Scoring formula

```text
integrity_score = round(sum(BASE_WEIGHTS[k] * scores[k] for available k)
                        / sum(BASE_WEIGHTS[k] for available k), 1)

BASE_WEIGHTS = { financial: 0.3333, cashflow: 0.2222,
                 governance: 0.1667, earnings: 0.1667, news: 0.1111 }
```

The scorer uses available, non-null weighted module scores. With none available,
it returns `50.0` at low confidence. [Scoring methodology](scoring-methodology.md)

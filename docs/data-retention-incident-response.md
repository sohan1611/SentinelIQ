# Data Retention & Incident Response

The retention rules below describe what SentinelIQ stores and how account deletion
works. The [Privacy Policy](../frontend/app/(marketing)/privacy/page.tsx) describes these controls for users.

## 1. Data retention

| Table | Scope | Retention |
|---|---|---|
| `users` | Per-account | Until account deletion |
| `organizations` | Organization | Removed on account deletion if no members remain |
| `watchlist` | Per-account | Until item removal or account deletion |
| `watchlist_alerts` | Per-account | Until account deletion |
| `analysis_runs` | Per-account | Until account deletion. Counted rows track monthly usage. |
| `audit_logs` | Per-account | Until account deletion |
| `companies` | Per-ticker | Retained across account deletion |
| `financial_data` | Per-company | Retained across account deletion |
| `analysis_results` | Per-company | Retained for shared results and score history |
| `red_flags` | Per-analysis | Retained with the analysis |
| `reports` | Per-analysis | Retained with the analysis |
| `narrative_snapshots` | Per-company | Retained across account deletion |
| `edgar_financial_facts` | Per-company | Retained across account deletion. Inserts are deduplicated. |
| `gemini_daily_budget` | Global, by UTC date | Retained across account deletion |
| `revoked_tokens` | Per-token ID | Expired entries are pruned when a token is recorded for revocation |

Caches are bounded, in-process, and use key-specific expiry. They are cleared by
a process restart.

## 2. Account deletion

In Settings, select **Delete Account**, enter the current password, and type
**DELETE** to confirm. The frontend sends an authenticated
`DELETE /api/v1/auth/me` request with `{"password": string}`.

In one transaction, the route deletes the account's rows from `watchlist_alerts`,
`watchlist`, `analysis_runs`, `audit_logs`, and `users`. It also deletes the
corresponding `organizations` row if the account was the last member. It records
the current token in `revoked_tokens` when the token has a `jti` and `exp`, and
prunes expired revocation entries. After committing, it clears the auth cookie.

Company-scoped data is retained, including `companies`, `financial_data`,
`analysis_results`, `red_flags`, `reports`, `narrative_snapshots`, and
`edgar_financial_facts`. The route deletes database rows. Hosting logs and backups
follow their own retention.

## 3. Incident response

| Failure | Detection | Response |
|---|---|---|
| A restart or deploy interrupts an analysis on Render Starter | The reaper marks `running:*` and `pending` analyses older than 10 minutes as `error`. | The UI reports that the analysis was interrupted and prompts the user to retry. |
| Yahoo Finance rate-limits or fails | The worker records `financial_data_status="rate_limited"` on a 503 or `"unavailable"` for other fetch failures. With financial rows unavailable, the score uses available modules. | Check backend logs and `/health` pipeline metrics for recurring degradation. Run the data-coverage sweep. |
| Gemini outage, timeout, or app budget exhaustion | The client has a 30-second timeout per attempt and a persisted guard of 200 generations per UTC day. | Governance and narrative use their module fallbacks when Gemini results are unavailable. Check backend logs for persistent failures. |
| Database connectivity loss | `GET /health/db` runs a connectivity query and returns 503 on failure. Regular `/health` checks report API liveness. | Check Neon and Render connectivity. Use the deep probe for manual diagnosis. |
| A security vulnerability is reported | Support links use the configured support contact or GitHub issues. | The owner assesses the report, patches the code, rotates any exposed secrets, redeploys, and records the resolution. |
| A vendor changes or discontinues its service | `/health` reports missing weighted signal and confidence across recent runs. Logs and the coverage sweep provide more detail. | Check the vendor and affected modules. The separate EDGAR checks and Gemini fallbacks described below cover specific paths. |

## 4. Vendor dependencies

Yahoo Finance supplies the headline score's financial inputs. SEC EDGAR
contributes restatement checks and parallel as-filed scores. When Yahoo Finance
financial data is unavailable, the headline score is calculated from the
remaining available weighted modules. [Data sources](data-sources.md)

The application uses Gemini for governance, narrative, and report generation. An
unavailable generation can yield neutral module results or a fallback report,
depending on the caller. [Scoring methodology](scoring-methodology.md)

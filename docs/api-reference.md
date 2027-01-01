# API Reference

Application routes are mounted under `/api/v1`. Local clients can use
`http://localhost:8000` directly. Browser requests use relative `/api/v1/*` paths
on the frontend origin.

**Authentication.** All `/api/v1` endpoints below require an authenticated user
except register, login, and logout. The `sentineliq_token` cookie takes
precedence over `Authorization: Bearer <JWT>`. Invalid or missing credentials on
protected routes return `401 UNAUTHORIZED` with `Could not validate credentials`.

## Health

### `GET /health` and `HEAD /health`

Public liveness probe. GET returns `200` with `status: "ok"`, `reaper`, and
`pipeline`. The probe reads in-process state and makes no database call.

### `GET /health/db` and `HEAD /health/db`

Public database connectivity probe for manual checks. GET returns `200` with
`{"status":"ok","database":"ok"}`, or `503 SERVICE_UNAVAILABLE` with
`Database connectivity check failed`.

## Auth

### `POST /api/v1/auth/register`

Public. Creates an account. The JSON body contains `email` and `password`, with
optional nullable `full_name`. The password must be at least 8 characters and at
most 72 UTF-8 bytes. Returns `200` with `{"status":"ok"}` and sets the auth cookie.

### `POST /api/v1/auth/login`

Public. Send the OAuth2 form fields `username` (the account email) and `password`.
Returns `200` with `{"status":"ok"}` and sets the auth cookie. Invalid credentials
or an inactive account return `400 BAD_REQUEST`.

### `POST /api/v1/auth/logout`

Accepts requests without authentication. Revokes the presented auth cookie's JWT
when valid, clears the cookie, and returns `200` with `{"status":"ok"}`.

### `GET /api/v1/auth/me`

Returns the current profile (`200`, `UserResponse`). The fields are `id` (UUID),
`email`, `full_name` (string or null), `tier`, `created_at` (datetime), `is_active`
(boolean), `org_id` (UUID), and `role`.

### `PATCH /api/v1/auth/me`

Updates the signed-in user's name. The JSON body is `{"full_name": string}`.
Whitespace is trimmed and the resulting name must be 1–100 characters.
Returns `200` with the updated `UserResponse`. Invalid input returns
`422 VALIDATION_ERROR`.

### `POST /api/v1/auth/change-password`

Send `{"current_password": string, "new_password": string}`. The new password must
be at least 8 characters and at most 72 UTF-8 bytes. Returns `200` with
`{"status":"ok"}`, revokes the current JWT, and sets a replacement auth cookie.
The rate limit is five requests per minute per client IP. Rate-limited responses
include `Retry-After` in seconds.

| Status | Code | Message or cause |
|---|---|---|
| 400 | `INCORRECT_PASSWORD` | Current password is incorrect. |
| 400 | `PASSWORD_UNCHANGED` | New password must be different from the current one. |
| 422 | `VALIDATION_ERROR` | Invalid request body or new password. |
| 429 | `RATE_LIMITED` | Too many requests. Limit is 5 per 60s. |

### `DELETE /api/v1/auth/me`

Send `{"password": string}` to confirm deletion. Returns `200` with
`{"status":"ok"}`, revokes the current JWT, and clears the auth cookie.
[Deleted and retained data](data-retention-incident-response.md#2-account-deletion)

| Status | Code | Message or cause |
|---|---|---|
| 400 | `INCORRECT_PASSWORD` | Current password is incorrect. |
| 422 | `VALIDATION_ERROR` | Invalid request body. |
| 429 | `RATE_LIMITED` | Too many requests. Limit is 5 per 60s. |

The rate limit is five requests per minute per client IP. Rate-limited responses
include `Retry-After` in seconds.

## Company

### `GET /api/v1/company/search?q=<query>`

Returns `200` with up to 10 `CompanySearchResult` objects. Database matches by
name or ticker come first. With at least two query characters and room for more
results, Yahoo Finance search can fill in additional equity tickers, deduplicated by
ticker. Search leaves company records unchanged.

| Field | Type |
|---|---|
| `id` | UUID or null |
| `name` | string |
| `ticker` | string |
| `sector` | string or null |
| `exchange` | string or null |
| `last_analyzed` | datetime or null |
| `in_database` | boolean |

Results sourced from Yahoo have `id: null` and `in_database: false`. Fetch the
ticker endpoint to initialize its company record before running analysis or
adding it to the watchlist.

### `GET /api/v1/company/{ticker}`

Returns `CompanyResponse` with `id` (UUID), `name`, `ticker`, `sector`,
`exchange`, `last_analyzed`, and `created_at` (datetime). It initializes the
record from Yahoo Finance if needed. Unknown companies return `404 NOT_FOUND`.

## Analysis

### `GET /api/v1/analysis/usage`

Returns `200` with the signed-in user's `AnalysisUsageResponse`.

| Field | Type | Meaning |
|---|---|---|
| `used` | integer | Fresh analysis runs counted in the current UTC calendar month |
| `limit` | integer or null | `5` for tier `free`. Other tiers receive `null`. |
| `remaining` | integer or null | Free quota left, floored at zero. Other tiers receive `null`. |
| `resets_at` | datetime | Start of the next month at 00:00 UTC |
| `tier` | string | The account's tier |

### `POST /api/v1/analysis/run`

Send `{"ticker": string}` for a company already initialized through the ticker
endpoint. Returns `200` with `analysis_id` (UUID) and `status` (`pending` for a
fresh run or `complete` for a cached result within six hours). Cache hits are
excluded from usage counts. The quota check runs before the cache lookup.

- `403 LIMIT_REACHED` for a free account at its monthly limit. For a January reset, the message is `You've used all 5 free analyses for this month. Your quota resets on Jan 1 (UTC).`
- `404 NOT_FOUND` with `Company not found` for a ticker that has not been initialized.
- `429 RATE_LIMITED` when the endpoint's 20-per-minute client IP limit is reached.

### `GET /api/v1/analysis/{analysis_id}/status`

Returns `status` (typically `pending`, `running`, `complete`, or `error`),
`integrity_score` (number or null), `stage` (string), and `elapsed_seconds`
(integer). An unknown analysis returns `404 NOT_FOUND`.

### `GET /api/v1/analysis/company/{ticker}`

Returns the latest completed `AnalysisResultResponse` plus `red_flags`. The
result includes `id`, `company_id`, `run_at`, `status`, `integrity_score`, six
module scores, and `module_details`. An unknown ticker or missing completed
result returns `404 NOT_FOUND`.

### `GET /api/v1/analysis/company/{ticker}/history`

Returns up to 24 completed analyses, oldest first. Each item has `id`, `run_at`,
`integrity_score`, `financial_score`, `cashflow_score`, `governance_score`,
`earnings_score`, `narrative_score`, and `news_score`. An unknown ticker returns
`404 NOT_FOUND`. A known ticker with no completed runs returns `200` and `[]`.

### `GET /api/v1/analysis/compare?tickers=<comma-separated-tickers>`

Fetches the latest completed results for two to five tickers. Each item has
`ticker`, `company_name`, `found`, `analysis` (nullable `AnalysisResultResponse`),
and `red_flag_count`. Too few or too many tickers return `400 TOO_FEW_TICKERS` or
`400 TOO_MANY_TICKERS`, respectively.

## Report

### `GET /api/v1/report/company/{ticker}`

Returns the latest report with `id`, `company_id`, `analysis_id`, `content`
(Markdown), and `generated_at`. An unknown ticker or missing report returns
`404 NOT_FOUND`.

## Watchlist

### `GET /api/v1/watchlist/`

Returns the user's watchlist items. Each has `id`, `company` (`CompanyResponse`),
`added_at`, and `latest_score` (number or null).

### `POST /api/v1/watchlist/`

Send `{"ticker": string}` for an initialized company. Returns `200` with
`{"message":"Added to watchlist"}`.

| Status | Code | Message |
|---|---|---|
| 404 | `NOT_FOUND` | Company not found. Search for it first to initialize. |
| 409 | `CONFLICT` | Company already in watchlist |
| 403 | `WATCHLIST_LIMIT` | Free accounts can watch up to 10 companies. Remove one to add another. |

### `DELETE /api/v1/watchlist/{ticker}`

Returns `200` with `{"message":"Removed from watchlist"}`. An unknown ticker or
missing watchlist item returns `404 NOT_FOUND`.

## Alerts, audit log, and feedback

- `GET /api/v1/alerts/` returns `alerts` and `unread_count`.
- `POST /api/v1/alerts/{alert_id}/read` returns `{"message":"Alert marked as read"}`, or `404 NOT_FOUND` for a missing alert or one owned by another user.
- `GET /api/v1/audit-log/` returns up to 100 of the signed-in user's events, newest first.
- `POST /api/v1/feedback/analysis-error` accepts `analysis_id` (UUID), optional nullable `flag_id` (UUID), and `message` (1–1,000 characters). Returns `{"message":"Feedback received"}` on success.

## Error envelope

```json
{ "error": { "code": "STRING_CODE", "message": "Human-readable description" } }
```

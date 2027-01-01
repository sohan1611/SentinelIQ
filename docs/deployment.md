# Deployment

SentinelIQ uses Vercel for Next.js, a paid Render Starter instance for FastAPI, and
Neon for PostgreSQL. The project owner manages hosting accounts, repository
connections, and deployment secrets.

## Production origins

| Service | URL |
|---|---|
| Frontend (canonical Vercel origin) | `https://sentineliq-app.vercel.app` |
| Backend (Render, behind Cloudflare) | `https://sentineliq-y27m.onrender.com` |

Set Render's `FRONTEND_URL` to the canonical frontend origin with no trailing
slash. FastAPI uses it for its CORS allowlist and to choose secure cookie settings.

### Vercel aliases

`sentineliq-app.vercel.app` is a project domain, so it always serves the latest
production deployment. `frontend-mocha-three-o2mz4ia300.vercel.app` is the name Vercel
generated when the project was created as "frontend", and it still resolves.

An alias assigned with `vercel alias set <deployment> <alias>` is instead pinned to one
deployment and can serve stale copy. The historical pinned aliases include
`sentineliq-ai.vercel.app`, `sentineliq-io.vercel.app`, and `sentineliqhq.vercel.app`.
Share only the canonical origin.

## 1. Neon database

Create a Neon PostgreSQL database and use its connection string for Render's
`DATABASE_URL`. Change the scheme to `postgresql+asyncpg://` for SQLAlchemy's async
driver and retain the connection parameters supplied by Neon.

## 2. Render backend

- Root directory `backend`
- Build command `pip install -r requirements.txt`
- Start command `alembic upgrade head && uvicorn app.main:app --host 0.0.0.0 --port $PORT`
- Health check path `/health`

| Variable | Requirement | Purpose | Example |
|---|---|---|---|
| `DATABASE_URL` | Required | Neon connection string with the `postgresql+asyncpg` scheme | `<NEON_ASYNCPG_CONNECTION_STRING>` |
| `GEMINI_API_KEY` | Required | Gemini API credential | `<GEMINI_API_KEY>` |
| `SECRET_KEY` | Required | JWT signing secret, at least 32 characters | `<GENERATED_SIGNING_SECRET>` |
| `FRONTEND_URL` | Set in production. Defaults to `http://localhost:3000` | Allowed CORS origin and HTTPS cookie configuration | Canonical Vercel origin above |
| `ACCESS_TOKEN_EXPIRE_MINUTES` | Optional. Defaults to `60` | JWT and auth cookie lifetime | `60` |
| `PROXY_SHARED_SECRET` | Set for trusted proxy IPs. Defaults to empty | Authenticates the frontend's forwarded client IP | `<GENERATED_PROXY_SECRET>` |
| `SEC_EDGAR_USER_AGENT` | Set in production for SEC fair access. Code defaults to a built-in contact string | Identifies the requester with an organization name and a real monitored contact | `SentinelIQ <real contact email>` |
| `ENABLE_REAPER_LOOP` | Optional. Defaults to `true` | Enables the periodic stuck-analysis sweep | `true` |
| `ENABLE_WATCHLIST_REFRESHER` | Optional. Defaults to `true` | Enables scheduled watchlist re-analysis | `true` |

## 3. Vercel frontend

Set the project root to `frontend` and use the Next.js framework preset and its
default build command.

| Variable | Requirement | Purpose | Example |
|---|---|---|---|
| `BACKEND_URL` | Preferred in production. Optional if `NEXT_PUBLIC_API_URL` supplies the target | Server-only origin for the same-origin API rewrite | `https://sentineliq-y27m.onrender.com` |
| `NEXT_PUBLIC_API_URL` | Optional fallback for `BACKEND_URL`. The resolver defaults to `http://localhost:8000` | Backward-compatible proxy target | `http://localhost:8000` |
| `PROXY_SHARED_SECRET` | Set for trusted proxy IPs. Optional locally | Server-only value sent to authenticate the proxy | `<GENERATED_PROXY_SECRET>` |
| `NEXT_PUBLIC_SUPPORT_EMAIL` | Optional. Defaults to empty | Public support email. An empty value sends support links to GitHub issues | `<PUBLIC_SUPPORT_EMAIL>` |

## Proxy & cookies (Phase 69)

The browser sends relative `/api/v1/*` requests with credentials to the frontend
origin. Next.js middleware rewrites them to the `BACKEND_URL` origin and preserves
the path and query string. `NEXT_PUBLIC_API_URL` serves as the fallback origin. Use an
absolute HTTP(S) origin without an `/api/v1` suffix.

The backend sets the host-only HttpOnly `sentineliq_token` cookie. For an HTTPS
`FRONTEND_URL` it sets `Secure` and `SameSite=None`. The same-origin rewrite keeps
the cookie first-party in Safari, iOS browsers, Brave, and private browsing
sessions that block cross-site cookies.

Set `PROXY_SHARED_SECRET` to the **same random value on Vercel and Render**. The
middleware replaces incoming SentinelIQ forwarding headers with the configured
`x-sentineliq-proxy-key` and, when an IP is available, `x-sentineliq-client-ip`.
FastAPI trusts the forwarded client IP only when the configured key is nonempty
and matches through `hmac.compare_digest`. Otherwise, it uses the usual
Cloudflare, forwarded-for, or peer address fallback.

## Health and recovery

- `GET /health` returns `status`, `reaper`, and `pipeline` without a database call. Use it for regular liveness checks.
- `GET /health/db` returns `{"status":"ok","database":"ok"}` on success. Use it for manual connectivity checks so scheduled probes allow Neon compute to idle.
- A deploy or restart on the paid Render Starter instance can still interrupt an in-process analysis. The reaper marks `running:*` and `pending` jobs older than 10 minutes as `error` so the UI can prompt the user to retry.

## Relaunch checklist (after a hosting outage)

1. In Vercel, set `BACKEND_URL=https://sentineliq-y27m.onrender.com` and generate `PROXY_SHARED_SECRET` with `openssl rand -hex 32`. Optionally set `NEXT_PUBLIC_SUPPORT_EMAIL`. Redeploy.
2. In Render, set the same `PROXY_SHARED_SECRET` and set `SEC_EDGAR_USER_AGENT` to `SentinelIQ <real contact email>` with a monitored contact. Confirm `FRONTEND_URL` matches the canonical origin and apply the changes.
3. Run `curl https://sentineliq-y27m.onrender.com/health` and `curl https://sentineliq-y27m.onrender.com/health/db`.
4. In Safari (or on an iPhone) and in Chrome incognito, register and log in with a throwaway account. Search for “Apple,” run an analysis, open every analysis tab, and delete the account from Settings.
5. Re-run the showcase tickers so stored results include the Phase 61 yfinance, Phase 66 MD&A, and Phase 67 statement-period fixes. The API can reuse a result for six hours, so wait for the cache window to expire if a recent result exists.
6. From the repository root, run `python backend/scripts/validate_data_sources.py` and `python backend/scripts/smoke_test.py AAPL` with the backend environment loaded. If using `backend/.env` for configuration, run from `backend/` with paths `scripts/validate_data_sources.py` and `scripts/smoke_test.py AAPL`.

## Safe mode (Phase 60)

Set `ENABLE_REAPER_LOOP=false` and `ENABLE_WATCHLIST_REFRESHER=false` in Render
when Neon compute needs to idle between requests. The API and on-demand reaping
stay available. Re-enable the loops once the compute allowance has recovered.

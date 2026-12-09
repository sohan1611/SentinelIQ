# SentinelIQ

SentinelIQ screens public companies for accounting and governance red flags. Search by company name or ticker to get a **Corporate Integrity Score (0–100)**, supporting evidence, and an analyst-style report.

**Live app** · [Open SentinelIQ](https://sentineliq-sohanmandal1611-7709s-projects.vercel.app)

## What it analyzes

- **Yahoo Finance** annual financial statements for the headline financial scores.
- **SEC EDGAR** XBRL facts for a parallel as-filed forensic score and restatement detection where coverage is available.
- **SEC 10-K/10-Q MD&A** for narrative consistency, with recent news headlines as a fallback.
- **RSS news** for governance indicators and news sentiment.

Earnings-call transcripts and insider-transaction data are outside the current pipeline.

## Stack

| Layer | Technology |
|---|---|
| Frontend | Next.js 15 App Router, TypeScript, Tailwind CSS |
| Backend | FastAPI, async SQLAlchemy |
| Database | Neon Postgres, Alembic migrations |
| AI | Google Gemini 2.5 Flash |
| Hosting | Vercel frontend, Render paid Starter backend |

## Development setup

Use Python 3.11+, Node.js 20.19+ or 22.12+, and a local or hosted PostgreSQL database.

```bash
# Backend
cd backend
python -m venv .venv && .venv/Scripts/activate   # Windows
# source .venv/bin/activate                     # macOS/Linux
pip install -r requirements.txt
cp .env.example .env   # fill in DATABASE_URL, GEMINI_API_KEY, SECRET_KEY
alembic upgrade head
uvicorn app.main:app --reload --port 8000

# Frontend (separate terminal, from the repository root)
cd frontend
npm install
cp .env.example .env.local
# Set BACKEND_URL=http://localhost:8000 and PROXY_SHARED_SECRET
# Use the same generated PROXY_SHARED_SECRET in backend/.env.
npm run dev
# http://localhost:3000
```

The backend serves OpenAPI docs at `http://localhost:8000/docs`. Run `npm test` and `npx tsc --noEmit` from `frontend/`, and `python -m pytest tests/ -q` from `backend/`.

## Scoring and limits

| Module | Weight | Signal source |
|---|---:|---|
| Financial Quality (Revenue Quality and Debt Stress) | 33.3% | Yahoo Finance |
| Cash Flow Integrity | 22.2% | Yahoo Finance |
| Governance | 16.7% | RSS headlines analyzed by Gemini |
| Earnings Quality | 16.7% | Yahoo Finance |
| News Sentiment | 11.1% | RSS headlines scored by VADER |
| Narrative Consistency (experimental) | 0% | SEC MD&A with a headline fallback |

**Risk bands** · 0–20 Severe · >20–40 High · >40–60 Moderate · >60–80 Low · >80–100 Strong integrity

Free accounts can run **5 fresh analyses per UTC calendar month** and watch **10 companies**.

## Documentation

| Document | Contents |
|---|---|
| [Data sources](docs/data-sources.md) | Provenance and coverage |
| [Scoring methodology](docs/scoring-methodology.md) | Formulas, weights, and confidence |
| [Architecture](docs/architecture.md) | Components, request flow, and decisions |
| [API reference](docs/api-reference.md) | REST endpoints and response shapes |
| [Deployment](docs/deployment.md) | Hosting configuration and relaunch checklist |
| [Data retention and incident response](docs/data-retention-incident-response.md) | Account deletion, retention, and failure modes |
| [CLAUDE.md](CLAUDE.md) | Project rules and phase history |

SentinelIQ provides a screening signal. Its output is neither investment advice nor an accusation.

**Report an issue** · [GitHub issues](https://github.com/sohan1611/SentinelIQ/issues)

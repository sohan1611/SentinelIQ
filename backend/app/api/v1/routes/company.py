import asyncio
import logging
from typing import List
from fastapi import APIRouter, Depends, HTTPException
from sqlalchemy.ext.asyncio import AsyncSession
from sqlalchemy.future import select

from app.api.deps import get_db, get_current_user
from app.models.company import Company
from app.models.user import User
from app.schemas.company import CompanyResponse, CompanySearchResult
from app.services import cache
from app.services.exchanges import normalize_exchange
from app.services.yahoo_finance import fetch_company_info, search_tickers

logger = logging.getLogger(__name__)
router = APIRouter()
COMPANY_SEARCH_LIMIT = 10
METADATA_LOOKUP_TIMEOUT_SECONDS = 3.0
METADATA_LOOKUP_TTL_SECONDS = 6 * 60 * 60


def _fill_missing(company, quote: dict) -> bool:
    """Copies verified name/exchange/sector onto blank fields only."""
    changed = False
    if company.name == company.ticker and quote.get("name") and quote["name"] != company.ticker:
        company.name, changed = quote["name"][:255], True
    for field, limit in (("exchange", 50), ("sector", 100)):
        if not getattr(company, field) and quote.get(field):
            setattr(company, field, quote[field][:limit])
            changed = True
    return changed


async def _repair_metadata(db: AsyncSession, company: Company) -> None:
    """One cached exact-symbol lookup for a row saved without a name or exchange."""
    if company.name != company.ticker and company.exchange:
        return
    cache_key = f"company:{company.ticker}:metadata_lookup"
    if cache.get(cache_key):
        return
    cache.set(cache_key, True, ttl_seconds=METADATA_LOOKUP_TTL_SECONDS)
    try:
        quotes = await asyncio.wait_for(search_tickers(company.ticker), METADATA_LOOKUP_TIMEOUT_SECONDS)
        quote = next((q for q in quotes if q["ticker"].upper() == company.ticker), None)
        if quote and _fill_missing(company, quote):
            await db.commit()
    except Exception as exc:
        logger.warning("Company metadata lookup failed: %s", type(exc).__name__)

@router.get("/search", response_model=List[CompanySearchResult])
async def search_companies(q: str, db: AsyncSession = Depends(get_db), current_user: User = Depends(get_current_user)):
    q = q.strip()
    escaped = q.replace("\\", "\\\\").replace("%", "\\%").replace("_", "\\_")
    pattern = f"%{escaped}%"
    query = select(Company).where(
        Company.ticker.ilike(pattern, escape="\\") | Company.name.ilike(pattern, escape="\\")
    ).limit(COMPANY_SEARCH_LIMIT)
    result = await db.execute(query)
    companies = [CompanySearchResult.model_validate(company) for company in result.scalars().all()]
    if len(q) < 2 or len(companies) >= COMPANY_SEARCH_LIMIT:
        return companies

    try:
        quotes = await search_tickers(q, limit=COMPANY_SEARCH_LIMIT)
    except Exception as exc:
        logger.warning("Company search fallback failed: %s", type(exc).__name__)
        return companies

    seen = {company.ticker.upper() for company in companies}
    stored = {company.ticker.upper(): company for company in companies}
    for quote in quotes:
        ticker = quote["ticker"].upper()
        if ticker in seen:
            if ticker in stored:
                _fill_missing(stored[ticker], quote)
            continue
        seen.add(ticker)
        companies.append(CompanySearchResult(**quote, in_database=False))
        if len(companies) == COMPANY_SEARCH_LIMIT:
            break
    return companies

@router.get("/{ticker}", response_model=CompanyResponse)
async def get_company(ticker: str, db: AsyncSession = Depends(get_db), current_user: User = Depends(get_current_user)):
    ticker = ticker.upper()
    result = await db.execute(select(Company).where(Company.ticker == ticker))
    company = result.scalars().first()
    
    if company:
        await _repair_metadata(db, company)
        return company
        
    # If not in DB, fetch from yfinance
    try:
        info = await fetch_company_info(ticker)
        company = Company(
            name=info.get("longName") or ticker,
            ticker=ticker,
            sector=info.get("sector"),
            exchange=normalize_exchange(info.get("exchange"))
        )
        db.add(company)
        await db.commit()
        await db.refresh(company)
        await _repair_metadata(db, company)
        return company
    except Exception as e:
        if isinstance(e, HTTPException):
            raise e
        raise HTTPException(status_code=404, detail="Company not found")

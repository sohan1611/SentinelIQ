from typing import List
from fastapi import APIRouter, Depends, HTTPException, Request
from sqlalchemy import func
from sqlalchemy.ext.asyncio import AsyncSession
from sqlalchemy.future import select

from app.api.deps import get_db, get_current_user
from app.api.middleware.rate_limit import client_ip
from app.api.queries import latest_analysis_id
from app.core.scoring.assessment import assess
from app.models.user import User
from app.models.company import Company
from app.models.watchlist import WatchlistItem
from app.models.analysis_result import AnalysisResult
from app.schemas.watchlist import WatchlistRequest, WatchlistItemResponse
from app.services.audit_log import log_action

router = APIRouter()

WATCHLIST_LIMIT = 10

@router.get("/", response_model=List[WatchlistItemResponse])
async def get_watchlist(db: AsyncSession = Depends(get_db), current_user: User = Depends(get_current_user)):
    res = await db.execute(
        select(WatchlistItem, Company, AnalysisResult)
        .join(Company, WatchlistItem.company_id == Company.id)
        .outerjoin(AnalysisResult, AnalysisResult.id == latest_analysis_id())
        .where(WatchlistItem.user_id == current_user.id)
    )

    response = []
    for wl_item, company, analysis in res.all():
        assessment = assess(analysis) if analysis else None
        response.append({
            "id": wl_item.id,
            "company": company,
            "added_at": wl_item.added_at,
            "latest_score": analysis.integrity_score if analysis else None,
            "latest_verdict": assessment.verdict if assessment else None,
            "latest_limited": assessment.limited if assessment else False,
            "latest_run_at": analysis.run_at if analysis else None,
        })

    return response

@router.post("/")
async def add_to_watchlist(request: WatchlistRequest, http_request: Request, db: AsyncSession = Depends(get_db), current_user: User = Depends(get_current_user)):
    ticker = request.ticker.upper()
    comp_res = await db.execute(select(Company).where(Company.ticker == ticker))
    company = comp_res.scalars().first()

    if not company:
        raise HTTPException(status_code=404, detail="Company not found. Search for it first to initialize.")

    if current_user.tier == "free":
        # Serialize additions for this user so concurrent requests share the cap.
        await db.execute(select(User.id).where(User.id == current_user.id).with_for_update())

    check_res = await db.execute(
        select(WatchlistItem).where(WatchlistItem.user_id == current_user.id, WatchlistItem.company_id == company.id)
    )
    if check_res.scalars().first():
        raise HTTPException(status_code=409, detail="Company already in watchlist")

    if current_user.tier == "free":
        count_res = await db.execute(
            select(func.count(WatchlistItem.id)).where(WatchlistItem.user_id == current_user.id)
        )
        if count_res.scalar() >= WATCHLIST_LIMIT:
            raise HTTPException(
                status_code=403,
                detail={"error": {
                    "code": "WATCHLIST_LIMIT",
                    "message": "Free accounts can watch up to 10 companies. Remove one to add another.",
                }},
            )

    item = WatchlistItem(user_id=current_user.id, company_id=company.id)
    db.add(item)
    log_action(db, current_user.id, "watchlist_add", detail={"ticker": ticker}, ip_address=client_ip(http_request))
    await db.commit()

    return {"message": "Added to watchlist"}

@router.delete("/{ticker}")
async def remove_from_watchlist(ticker: str, http_request: Request, db: AsyncSession = Depends(get_db), current_user: User = Depends(get_current_user)):
    ticker = ticker.upper()
    comp_res = await db.execute(select(Company).where(Company.ticker == ticker))
    company = comp_res.scalars().first()
    if not company:
        raise HTTPException(status_code=404, detail="Company not found")

    check_res = await db.execute(
        select(WatchlistItem).where(WatchlistItem.user_id == current_user.id, WatchlistItem.company_id == company.id)
    )
    item = check_res.scalars().first()
    if not item:
        raise HTTPException(status_code=404, detail="Company not in watchlist")

    await db.delete(item)
    log_action(db, current_user.id, "watchlist_remove", detail={"ticker": ticker}, ip_address=client_ip(http_request))
    await db.commit()

    return {"message": "Removed from watchlist"}

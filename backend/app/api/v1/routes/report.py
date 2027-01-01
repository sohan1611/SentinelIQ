from fastapi import APIRouter, Depends, HTTPException
from sqlalchemy.ext.asyncio import AsyncSession

from app.api.deps import get_db, get_current_user
from app.api.queries import latest_with_flags
from app.core.reporting.compose import compose_report
from app.core.scoring.assessment import assess
from app.models.user import User
from app.schemas.report import ReportResponse

router = APIRouter()


@router.get("/company/{ticker}", response_model=ReportResponse)
async def get_report(ticker: str, db: AsyncSession = Depends(get_db), current_user: User = Depends(get_current_user)):
    """Composed when read from the latest complete analysis. Stored report text
    (including old generated reports) is never served."""
    company, analysis, flags, report_id = await latest_with_flags(db, ticker.upper())
    if not company:
        raise HTTPException(status_code=404, detail="Company not found")
    if not analysis:
        raise HTTPException(status_code=404, detail="Report not found for this company")

    return ReportResponse(
        id=report_id or analysis.id,
        company_id=company.id,
        analysis_id=analysis.id,
        content=compose_report(company, analysis, flags, assess(analysis)),
        generated_at=analysis.run_at,
    )

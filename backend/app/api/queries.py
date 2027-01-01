"""Reads that fetch a company with its latest analysis in one round trip (the
database is about 230 ms away)."""
from types import SimpleNamespace
from uuid import UUID

from sqlalchemy import JSON, func
from sqlalchemy.ext.asyncio import AsyncSession
from sqlalchemy.future import select
from sqlalchemy.orm import aliased

from app.models.analysis_result import AnalysisResult
from app.models.company import Company
from app.models.red_flag import RedFlag
from app.models.report import Report

_FLAG_COLUMNS = ("id", "flag_type", "severity", "description", "period", "event_date")


def latest_analysis_id():
    """The newest complete analysis of the enclosing query's Company row."""
    inner = aliased(AnalysisResult)
    return (
        select(inner.id)
        .where(inner.company_id == Company.id, inner.status == "complete")
        .order_by(inner.run_at.desc())
        .limit(1)
        .correlate(Company)
        .scalar_subquery()
    )


def latest_with_flags_query(ticker: str):
    pairs = [part for name in _FLAG_COLUMNS for part in (name, getattr(RedFlag, name))]
    flags = (
        select(func.json_agg(func.json_build_object(*pairs), type_=JSON))
        .where(RedFlag.analysis_id == AnalysisResult.id)
        .correlate(AnalysisResult)
        .scalar_subquery()
    )
    report_id = (
        select(Report.id)
        .where(Report.analysis_id == AnalysisResult.id)
        .order_by(Report.generated_at.desc())
        .limit(1)
        .correlate(AnalysisResult)
        .scalar_subquery()
    )
    return (
        select(Company, AnalysisResult, flags.label("flags"), report_id.label("report_id"))
        .outerjoin(AnalysisResult, AnalysisResult.id == latest_analysis_id())
        .where(Company.ticker == ticker)
    )


async def latest_with_flags(
    db: AsyncSession, ticker: str
) -> tuple[Company | None, AnalysisResult | None, list, UUID | None]:
    row = (await db.execute(latest_with_flags_query(ticker))).first()
    if row is None:
        return None, None, [], None
    company, analysis, flags, report_id = row
    return company, analysis, [SimpleNamespace(**flag) for flag in flags or []], report_id

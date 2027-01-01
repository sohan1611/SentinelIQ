from pydantic import BaseModel
from uuid import UUID
from datetime import datetime
from typing import Optional
from .company import CompanyResponse

class WatchlistRequest(BaseModel):
    ticker: str

class WatchlistItemResponse(BaseModel):
    id: UUID
    company: CompanyResponse
    added_at: datetime
    latest_score: Optional[float] = None
    latest_verdict: Optional[str] = None
    latest_limited: bool = False
    latest_run_at: Optional[datetime] = None

    class Config:
        from_attributes = True

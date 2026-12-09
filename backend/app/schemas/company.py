from pydantic import BaseModel, field_validator
from uuid import UUID
from datetime import datetime
from typing import Optional

from app.services.exchanges import normalize_exchange

class CompanyBase(BaseModel):
    name: str
    ticker: str
    sector: Optional[str] = None
    exchange: Optional[str] = None

class CompanyCreate(CompanyBase):
    pass

class _CompanyResponseBase(CompanyBase):
    last_analyzed: Optional[datetime] = None

    @field_validator("exchange")
    @classmethod
    def display_exchange(cls, exchange: str | None) -> str | None:
        return normalize_exchange(exchange)

    class Config:
        from_attributes = True


class CompanyResponse(_CompanyResponseBase):
    id: UUID
    created_at: datetime


class CompanySearchResult(_CompanyResponseBase):
    id: UUID | None = None
    in_database: bool = True

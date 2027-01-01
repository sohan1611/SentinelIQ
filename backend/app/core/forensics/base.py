from typing import List, Dict, Any
from pydantic import BaseModel
from app.models.financial_data import FinancialData

class RedFlagData(BaseModel):
    flag_type: str
    severity: str
    description: str
    period: str | None = None
    # Structured filing comparison (restatement detector only).
    change: Dict[str, Any] | None = None

class ForensicResult(BaseModel):
    score: float
    flags: List[RedFlagData]
    details: Dict[str, Any]
    # False when nothing could be compared; score is then a placeholder 50.
    usable: bool = True

class BaseForensicModule:
    def analyze(self, data: List[FinancialData]) -> ForensicResult:
        raise NotImplementedError

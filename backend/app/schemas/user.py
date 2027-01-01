from pydantic import BaseModel, EmailStr, StringConstraints, field_validator
from uuid import UUID
from datetime import datetime
from typing import Annotated, Optional

MIN_PASSWORD_LENGTH = 8
MAX_PASSWORD_BYTES = 72


def validate_new_password(password: str) -> str:
    if len(password) < MIN_PASSWORD_LENGTH:
        raise ValueError(f"Password must be at least {MIN_PASSWORD_LENGTH} characters.")

    # bcrypt limits UTF-8 bytes, so multibyte characters reach the limit sooner.
    if len(password.encode("utf-8")) > MAX_PASSWORD_BYTES:
        raise ValueError(f"Password must be at most {MAX_PASSWORD_BYTES} bytes.")

    return password


class UserBase(BaseModel):
    email: EmailStr
    full_name: Optional[str] = None

class UserCreate(UserBase):
    full_name: Optional[Annotated[str, StringConstraints(strip_whitespace=True, max_length=100)]] = None
    password: str

    @field_validator("email")
    @classmethod
    def normalize_email(cls, email: str) -> str:
        return email.strip().lower()

    @field_validator("full_name")
    @classmethod
    def normalize_full_name(cls, full_name: Optional[str]) -> Optional[str]:
        return full_name or None

    @field_validator("password")
    @classmethod
    def validate_password(cls, password: str) -> str:
        return validate_new_password(password)


class UserUpdate(BaseModel):
    full_name: Annotated[str, StringConstraints(strip_whitespace=True, min_length=1, max_length=100)]


class PasswordChange(BaseModel):
    current_password: str
    new_password: str

    @field_validator("new_password")
    @classmethod
    def validate_password(cls, password: str) -> str:
        return validate_new_password(password)


class AccountDelete(BaseModel):
    password: str

class RecoveryCodeRequest(BaseModel):
    current_password: str


class RecoverRequest(BaseModel):
    # Plain str: a malformed address must fail like an unknown one.
    email: Annotated[str, StringConstraints(strip_whitespace=True, to_lower=True, max_length=255)]
    recovery_code: Annotated[str, StringConstraints(max_length=200)]
    new_password: str

    @field_validator("new_password")
    @classmethod
    def validate_password(cls, password: str) -> str:
        return validate_new_password(password)


class UserResponse(UserBase):
    id: UUID
    tier: str
    created_at: datetime
    is_active: bool
    org_id: UUID
    role: str
    has_recovery_code: bool = False

    class Config:
        from_attributes = True

class Token(BaseModel):
    access_token: str
    token_type: str

class TokenData(BaseModel):
    email: Optional[str] = None

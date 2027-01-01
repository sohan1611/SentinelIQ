import base64
import secrets
import uuid
from datetime import datetime, timedelta, timezone
from typing import Any, Optional

from fastapi import APIRouter, Cookie, Depends, HTTPException, Request, Response, status
from fastapi.security import OAuth2PasswordRequestForm
from sqlalchemy import delete, func
from sqlalchemy.dialects.postgresql import insert as pg_insert
from sqlalchemy.exc import IntegrityError
from sqlalchemy.ext.asyncio import AsyncSession
from sqlalchemy.future import select
import bcrypt
import jwt

from app.api.deps import get_db, get_current_user, get_request_token
from app.api.middleware.rate_limit import rate_limit, client_ip
from app.config import settings
from app.models.analysis_run import AnalysisRun
from app.models.audit_log import AuditLog
from app.models.organization import Organization
from app.models.revoked_token import RevokedToken
from app.models.user import User
from app.models.watchlist import WatchlistItem
from app.models.watchlist_alert import WatchlistAlert
from app.schemas.user import (
    AccountDelete,
    MAX_PASSWORD_BYTES,
    PasswordChange,
    RecoverRequest,
    RecoveryCodeRequest,
    UserCreate,
    UserResponse,
    UserUpdate,
)
from app.services.audit_log import log_action

router = APIRouter()
REGISTRATION_UNAVAILABLE = "Registration unavailable for this email address."


def verify_password(plain_password: str, hashed_password: str) -> bool:
    password_bytes = plain_password.encode("utf-8")
    if len(password_bytes) > MAX_PASSWORD_BYTES:
        return False
    return bcrypt.checkpw(password_bytes, hashed_password.encode("utf-8"))


def get_password_hash(password: str) -> str:
    return bcrypt.hashpw(password.encode("utf-8"), bcrypt.gensalt()).decode("utf-8")


# Compared against when there is no code, so an unknown email costs the same time.
_NO_CODE_HASH = get_password_hash(secrets.token_hex(16))


def new_recovery_code() -> str:
    """160 random bits as 32 base32 characters in groups of four."""
    text = base64.b32encode(secrets.token_bytes(20)).decode("ascii")
    return "-".join(text[i:i + 4] for i in range(0, len(text), 4))


def normalize_recovery_code(code: str) -> str:
    return "".join(ch for ch in code.upper() if ch.isalnum())


def create_access_token(subject: str | Any, expires_delta: timedelta) -> str:
    expire = datetime.now(timezone.utc) + expires_delta
    to_encode = {"exp": expire, "sub": str(subject), "jti": str(uuid.uuid4())}
    return jwt.encode(to_encode, settings.SECRET_KEY, algorithm="HS256")


def _set_auth_cookie(response: Response, token: str) -> None:
    """Set the httpOnly JWT cookie with environment-appropriate security flags.

    Dev (FRONTEND_URL starts with http://): Secure=False, SameSite=lax —
      works across localhost ports (same registered domain).
    Prod (FRONTEND_URL starts with https://): Secure=True, SameSite=none —
      required for cross-site cookies between Vercel and Render.
    """
    is_https = settings.FRONTEND_URL.startswith("https://")
    response.set_cookie(
        key="sentineliq_token",
        value=token,
        httponly=True,
        secure=is_https,
        samesite="none" if is_https else "lax",
        max_age=settings.ACCESS_TOKEN_EXPIRE_MINUTES * 60,
        path="/",
    )


async def _revoke_token(db: AsyncSession, payload: dict) -> None:
    jti = payload.get("jti")
    exp = payload.get("exp")
    if not jti or not exp:
        return

    stmt = pg_insert(RevokedToken).values(
        jti=jti,
        expires_at=datetime.fromtimestamp(exp, tz=timezone.utc).replace(tzinfo=None),
    ).on_conflict_do_nothing(index_elements=[RevokedToken.jti])
    await db.execute(stmt)
    # Keep the blocklist bounded by pruning tokens JWT validation already rejects.
    await db.execute(
        delete(RevokedToken).where(RevokedToken.expires_at < datetime.now(timezone.utc).replace(tzinfo=None))
    )


def _current_token_payload(request: Request, sentineliq_token: Optional[str]) -> dict:
    token = get_request_token(request, sentineliq_token)
    try:
        if token:
            return jwt.decode(token, settings.SECRET_KEY, algorithms=["HS256"])
    except jwt.PyJWTError:
        pass
    raise HTTPException(
        status_code=status.HTTP_401_UNAUTHORIZED,
        detail={"error": {"code": "UNAUTHORIZED", "message": "Could not validate credentials"}},
        headers={"WWW-Authenticate": "Bearer"},
    )


async def _confirm_current_password(db: AsyncSession, user_id: uuid.UUID, password: str) -> User:
    # Reload under a row lock so concurrent changes verify against the latest hash.
    user = await db.get(User, user_id, populate_existing=True, with_for_update=True)
    if (
        user is None
        or len(password.encode("utf-8")) > MAX_PASSWORD_BYTES
        or not verify_password(password, user.hashed_pw)
    ):
        raise HTTPException(
            status_code=400,
            detail={"error": {"code": "INCORRECT_PASSWORD", "message": "Current password is incorrect."}},
        )
    return user


@router.post("/register", dependencies=[Depends(rate_limit("register", 5))])
async def register(user_in: UserCreate, request: Request, response: Response, db: AsyncSession = Depends(get_db)):
    result = await db.execute(select(User).where(func.lower(User.email) == user_in.email))
    user = result.scalars().first()
    if user:
        raise HTTPException(status_code=400, detail=REGISTRATION_UNAVAILABLE)
    # E-1 scaffolding: every user gets exactly one personal org, whose id
    # matches their own user id (see the 0008 migration's backfill for why
    # this 1:1 shape avoids needing a temporary id-correlation step).
    new_id = uuid.uuid4()
    suffix = "'s Organization"
    owner_name = user_in.full_name or user_in.email[:255 - len(suffix)]
    org = Organization(id=new_id, name=owner_name + suffix)
    user = User(
        id=new_id,
        email=user_in.email,
        hashed_pw=get_password_hash(user_in.password),
        full_name=user_in.full_name,
        org_id=new_id,
        role="owner",
    )
    db.add(org)
    db.add(user)
    try:
        await db.commit()
    except IntegrityError:
        await db.rollback()
        raise HTTPException(status_code=400, detail=REGISTRATION_UNAVAILABLE) from None
    await db.refresh(user)

    token = create_access_token(
        user.id, expires_delta=timedelta(minutes=settings.ACCESS_TOKEN_EXPIRE_MINUTES)
    )
    _set_auth_cookie(response, token)
    log_action(db, user.id, "register", ip_address=client_ip(request))
    await db.commit()
    return {"status": "ok"}


@router.post("/login", dependencies=[Depends(rate_limit("login", 10))])
async def login(request: Request, response: Response, db: AsyncSession = Depends(get_db), form_data: OAuth2PasswordRequestForm = Depends()):
    username = form_data.username.strip()
    result = await db.execute(
        select(User)
        .where(func.lower(User.email) == username.lower())
        .order_by((User.email == username).desc(), User.created_at)
    )
    user = result.scalars().first()
    if not user or not verify_password(form_data.password, user.hashed_pw):
        raise HTTPException(status_code=400, detail="Incorrect email or password")
    elif not user.is_active:
        raise HTTPException(status_code=400, detail="Inactive user")

    token = create_access_token(
        user.id, expires_delta=timedelta(minutes=settings.ACCESS_TOKEN_EXPIRE_MINUTES)
    )
    _set_auth_cookie(response, token)
    log_action(db, user.id, "login", ip_address=client_ip(request))
    await db.commit()
    return {"status": "ok"}


@router.post("/logout")
async def logout(
    request: Request,
    response: Response,
    db: AsyncSession = Depends(get_db),
    sentineliq_token: Optional[str] = Cookie(None),
):
    # Best-effort: revoke + log who logged out if the token is still
    # decodable, but never let a missing/expired/invalid token block
    # clearing the cookie -- logout must stay idempotent regardless of
    # session state (unlike get_current_user, which intentionally raises
    # 401 for every other route).
    if sentineliq_token:
        try:
            payload = jwt.decode(sentineliq_token, settings.SECRET_KEY, algorithms=["HS256"])
            user_id = payload.get("sub")
            await _revoke_token(db, payload)
            if user_id:
                log_action(db, user_id, "logout", ip_address=client_ip(request))
            await db.commit()
        except jwt.PyJWTError:
            pass

    response.delete_cookie(key="sentineliq_token", path="/")
    return {"status": "ok"}


@router.get("/me", response_model=UserResponse)
async def read_user_me(current_user: User = Depends(get_current_user)):
    return current_user


@router.patch("/me", response_model=UserResponse)
async def update_user_me(
    user_in: UserUpdate,
    db: AsyncSession = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    current_user.full_name = user_in.full_name
    await db.commit()
    return current_user


@router.post("/change-password", dependencies=[Depends(rate_limit("change_password", 5))])
async def change_password(
    password_in: PasswordChange,
    request: Request,
    response: Response,
    db: AsyncSession = Depends(get_db),
    current_user: User = Depends(get_current_user),
    sentineliq_token: Optional[str] = Cookie(None),
):
    payload = _current_token_payload(request, sentineliq_token)
    user = await _confirm_current_password(db, current_user.id, password_in.current_password)
    if password_in.new_password == password_in.current_password:
        raise HTTPException(
            status_code=400,
            detail={"error": {
                "code": "PASSWORD_UNCHANGED",
                "message": "New password must be different from the current one.",
            }},
        )

    user.hashed_pw = get_password_hash(password_in.new_password)
    await _revoke_token(db, payload)
    log_action(db, user.id, "password_change", ip_address=client_ip(request))
    await db.commit()

    token = create_access_token(user.id, expires_delta=timedelta(minutes=settings.ACCESS_TOKEN_EXPIRE_MINUTES))
    _set_auth_cookie(response, token)
    return {"status": "ok"}


@router.delete("/me", dependencies=[Depends(rate_limit("delete_account", 5))])
async def delete_account(
    account_in: AccountDelete,
    request: Request,
    response: Response,
    db: AsyncSession = Depends(get_db),
    current_user: User = Depends(get_current_user),
    sentineliq_token: Optional[str] = Cookie(None),
):
    payload = _current_token_payload(request, sentineliq_token)
    user = await _confirm_current_password(db, current_user.id, account_in.password)
    user_id, org_id = user.id, user.org_id
    # Serialize membership checks if users from the same organization delete their accounts.
    await db.execute(select(Organization.id).where(Organization.id == org_id).with_for_update())
    for model in (WatchlistAlert, WatchlistItem, AnalysisRun, AuditLog):
        await db.execute(delete(model).where(model.user_id == user_id))
    await db.execute(delete(User).where(User.id == user_id))
    await db.execute(
        delete(Organization).where(
            Organization.id == org_id,
            ~select(User.id).where(User.org_id == org_id).exists(),
        )
    )
    await _revoke_token(db, payload)
    await db.commit()

    response.delete_cookie(key="sentineliq_token", path="/")
    return {"status": "ok"}


@router.post("/recovery-code", dependencies=[Depends(rate_limit("recovery_code", 5))])
async def create_recovery_code(
    body: RecoveryCodeRequest,
    request: Request,
    db: AsyncSession = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    """Creates or replaces the one-time code. Only its hash is stored."""
    user = await _confirm_current_password(db, current_user.id, body.current_password)
    code = new_recovery_code()
    user.recovery_code_hash = get_password_hash(normalize_recovery_code(code))
    log_action(db, user.id, "recovery_code_created", ip_address=client_ip(request))
    await db.commit()
    return {"recovery_code": code}


@router.post("/recover", dependencies=[Depends(rate_limit("recover", 5))])
async def recover_account(body: RecoverRequest, request: Request, db: AsyncSession = Depends(get_db)):
    # The row lock makes a second concurrent use wait, then find the code gone.
    result = await db.execute(
        select(User)
        .where(func.lower(User.email) == body.email)
        .order_by((User.email == body.email).desc(), User.created_at)
        .limit(1)
        .with_for_update()
    )
    user = result.scalars().first()
    stored = user.recovery_code_hash if user else None
    matches = verify_password(normalize_recovery_code(body.recovery_code), stored or _NO_CODE_HASH)
    if not (matches and stored and user.is_active):
        raise HTTPException(
            status_code=400,
            detail={"error": {"code": "RECOVERY_FAILED", "message": "That email and recovery code don't match."}},
        )

    user.hashed_pw = get_password_hash(body.new_password)
    user.recovery_code_hash = None
    log_action(db, user.id, "password_recovery", ip_address=client_ip(request))
    await db.commit()
    return {"status": "ok"}

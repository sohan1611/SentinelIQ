from typing import AsyncGenerator, Optional

from fastapi import Depends, HTTPException, Request, status, Cookie
import jwt
from sqlalchemy.ext.asyncio import AsyncSession
from sqlalchemy.future import select

from app.database import get_db
from app.config import settings
from app.models.revoked_token import RevokedToken
from app.models.user import User
from app.schemas.user import TokenData


def get_request_token(request: Request, sentineliq_token: Optional[str]) -> Optional[str]:
    # Cookie takes precedence. Bearer auth supports clients without cookies.
    if sentineliq_token:
        return sentineliq_token
    auth_header = request.headers.get("Authorization", "")
    if auth_header.startswith("Bearer "):
        return auth_header[7:]
    return None


async def get_current_user(
    request: Request,
    db: AsyncSession = Depends(get_db),
    sentineliq_token: Optional[str] = Cookie(None),
) -> User:
    credentials_exception = HTTPException(
        status_code=status.HTTP_401_UNAUTHORIZED,
        detail="Could not validate credentials",
        headers={"WWW-Authenticate": "Bearer"},
    )

    token = get_request_token(request, sentineliq_token)
    if not token:
        raise credentials_exception

    try:
        payload = jwt.decode(token, settings.SECRET_KEY, algorithms=["HS256"])
        user_id: str = payload.get("sub")
        if user_id is None:
            raise credentials_exception
        token_data = TokenData(email=user_id)
    except jwt.PyJWTError:
        raise credentials_exception

    # Phase 53 (E-2 free scaffolding): a token revoked via /auth/logout is
    # rejected here even though its signature/exp are otherwise still valid
    # -- this is the actual kill switch a leaked token previously had none of.
    # Checked in the same query as the user lookup to save a round trip.
    query = select(User).where(User.id == user_id)
    jti = payload.get("jti")
    if jti:
        query = query.where(~select(RevokedToken.jti).where(RevokedToken.jti == jti).exists())
    result = await db.execute(query)
    user = result.scalars().first()

    if user is None:
        raise credentials_exception
    return user

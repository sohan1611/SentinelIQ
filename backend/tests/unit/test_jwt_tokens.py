"""Login tokens: only unexpired HS256 tokens signed with our key are accepted."""
import base64
import json
import uuid
from datetime import timedelta
from unittest.mock import AsyncMock, MagicMock

import jwt
import pytest
from fastapi import HTTPException

from app.api.deps import get_current_user
from app.api.v1.routes.auth import _current_token_payload, create_access_token
from app.config import settings

SUBJECT = str(uuid.uuid4())


def _segment(value: dict) -> str:
    return base64.urlsafe_b64encode(json.dumps(value).encode()).rstrip(b"=").decode()


def _valid_token() -> str:
    return create_access_token(SUBJECT, timedelta(minutes=5))


def _rejected_tokens() -> dict[str, str]:
    header, _, signature = _valid_token().split(".")
    claims = {"sub": SUBJECT, "exp": 4102444800, "jti": "forged"}
    return {
        "expired": create_access_token(SUBJECT, timedelta(minutes=-1)),
        "wrong key": jwt.encode(claims, "x" * 64, algorithm="HS256"),
        "other algorithm": jwt.encode(claims, settings.SECRET_KEY.ljust(64, "x"), algorithm="HS512"),
        "unsigned": f"{_segment({'alg': 'none', 'typ': 'JWT'})}.{_segment(claims)}.",
        "tampered claims": f"{header}.{_segment(claims)}.{signature}",
        "garbage": "not-a-token",
        "non-ascii": "é.é.é",
    }


def test_valid_token_round_trips():
    payload = _current_token_payload(MagicMock(), _valid_token())
    assert payload["sub"] == SUBJECT
    assert payload["jti"]


@pytest.mark.parametrize("case", list(_rejected_tokens()))
async def test_invalid_tokens_are_rejected_with_401(case):
    token = _rejected_tokens()[case]
    db = AsyncMock()

    with pytest.raises(HTTPException) as payload_error:
        _current_token_payload(MagicMock(), token)
    with pytest.raises(HTTPException) as user_error:
        await get_current_user(request=MagicMock(), db=db, sentineliq_token=token)

    assert payload_error.value.status_code == 401
    assert user_error.value.status_code == 401
    db.execute.assert_not_called()

from unittest.mock import AsyncMock, MagicMock, patch

import pytest
from fastapi import HTTPException
from pydantic import ValidationError
from sqlalchemy import func, select
from sqlalchemy.exc import IntegrityError

from app.api.v1.routes.auth import login, register, verify_password
from app.database import engine
from app.models.organization import Organization
from app.models.user import User
from app.schemas.user import UserCreate


def _db(existing_user=None):
    result = MagicMock()
    result.scalars.return_value.first.return_value = existing_user
    db = AsyncMock()
    db.execute.return_value = result
    db.add = MagicMock()
    return db


def test_pool_checks_and_recycles_idle_connections():
    assert engine.pool._pre_ping is True
    assert engine.pool._recycle == 300


@pytest.mark.parametrize("name, expected", [(None, None), ("  ", None), (" A ", "A"),
                                            (" " + "a" * 100 + " ", "a" * 100)])
def test_registration_normalizes_email_and_name(name, expected):
    user = UserCreate(email="  New.User@Example.COM ", password="secret123", full_name=name)
    assert user.email == "new.user@example.com"
    assert user.full_name == expected


def test_registration_rejects_long_name():
    with pytest.raises(ValidationError):
        UserCreate(email="new@example.com", password="secret123", full_name="a" * 101)


async def test_long_email_keeps_org_name_within_column_limit():
    email = "a" * 64 + "@" + ("b" * 60 + ".") * 3 + "com"
    user = UserCreate(email=email, password="secret123")
    db = _db()
    await register(user, MagicMock(), MagicMock(), db)
    org = next(call.args[0] for call in db.add.call_args_list if isinstance(call.args[0], Organization))
    assert len(org.name) == 255
    assert org.name.endswith("'s Organization")


async def test_registration_race_matches_duplicate_response():
    user = UserCreate(email="New@Example.com", password="secret123")
    duplicate = _db(User(email="NEW@example.com"))
    with pytest.raises(HTTPException) as existing:
        await register(user, MagicMock(), MagicMock(), duplicate)
    query = duplicate.execute.await_args.args[0]
    assert query.compare(select(User).where(func.lower(User.email) == "new@example.com"))

    db = _db()
    db.commit.side_effect = IntegrityError("insert", {}, Exception())
    response = MagicMock()
    with pytest.raises(HTTPException) as race:
        await register(user, MagicMock(), response, db)
    db.rollback.assert_awaited_once()
    db.refresh.assert_not_awaited()
    response.set_cookie.assert_not_called()
    assert race.value.status_code == existing.value.status_code == 400
    assert race.value.detail == existing.value.detail == "Registration unavailable for this email address."


def test_verify_password_checks_utf8_bytes_before_bcrypt():
    with patch("app.api.v1.routes.auth.bcrypt.checkpw", return_value=True) as check:
        assert not verify_password("é" * 37, "hash")
        check.assert_not_called()
        assert verify_password("é" * 36, "hash")
        check.assert_called_once()


async def test_login_prefers_exact_then_oldest_and_rejects_overlong_password():
    db = _db(User(hashed_pw="unused"))
    form = MagicMock(username="  New@Example.com ", password="é" * 37)
    with pytest.raises(HTTPException) as exc:
        await login(MagicMock(), MagicMock(), db, form)
    assert exc.value.status_code == 400
    assert exc.value.detail == "Incorrect email or password"
    query = db.execute.await_args.args[0]
    expected = (
        select(User)
        .where(func.lower(User.email) == "new@example.com")
        .order_by((User.email == "New@Example.com").desc(), User.created_at)
    )
    assert query.compare(expected)
    db.execute.return_value.scalars.return_value.first.assert_called_once()

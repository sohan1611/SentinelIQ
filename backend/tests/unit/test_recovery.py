"""Account recovery codes (audit #37)."""
import uuid
from collections import OrderedDict
from datetime import datetime, timedelta
from unittest.mock import AsyncMock, MagicMock

import bcrypt
import pytest
from fastapi.testclient import TestClient
from sqlalchemy.dialects import postgresql

import app.api.middleware.rate_limit as rate_limit_module
from app.api.deps import get_current_user, get_db
from app.api.v1.routes import auth
from app.api.v1.routes.auth import new_recovery_code, normalize_recovery_code, verify_password
from app.main import app
from app.models.user import User

PASSWORD = "existing-password"


@pytest.fixture
def account(monkeypatch):
    user = User(
        id=uuid.uuid4(), org_id=uuid.uuid4(), email="account@example.com", tier="free",
        hashed_pw=bcrypt.hashpw(PASSWORD.encode(), bcrypt.gensalt(rounds=4)).decode(),
        created_at=datetime(2026, 12, 1), is_active=True, role="owner",
    )
    result = MagicMock()
    result.scalars.return_value.first.return_value = user
    db = MagicMock(get=AsyncMock(return_value=user), execute=AsyncMock(return_value=result), commit=AsyncMock())

    async def fake_db():
        yield db

    monkeypatch.setitem(app.dependency_overrides, get_db, fake_db)
    monkeypatch.setitem(app.dependency_overrides, get_current_user, lambda: user)
    monkeypatch.setattr(rate_limit_module, "_windows", OrderedDict())
    with_client = TestClient(app, base_url="https://testserver")
    yield with_client, user, db, result
    with_client.close()


def _recover(client, code, email=" Account@Example.com "):
    return client.post("/api/v1/auth/recover", json={
        "email": email, "recovery_code": code, "new_password": "replacement-password",
    })


def test_code_is_long_grouped_and_normalised():
    code = new_recovery_code()

    assert len(normalize_recovery_code(code)) == 32  # 160 bits in base32
    assert all(len(group) == 4 for group in code.split("-"))
    assert normalize_recovery_code(f"  {code.lower().replace('-', ' ')} ") == code.replace("-", "")


def test_create_then_recover_once(account):
    client, user, db, _ = account
    assert client.get("/api/v1/auth/me").json()["has_recovery_code"] is False

    created = client.post("/api/v1/auth/recovery-code", json={"current_password": PASSWORD})
    code = created.json()["recovery_code"]

    assert created.status_code == 200
    assert code not in user.recovery_code_hash and user.has_recovery_code
    assert db.add.call_args.args[0].action == "recovery_code_created"
    assert client.get("/api/v1/auth/me").json()["has_recovery_code"] is True

    response = _recover(client, code.lower().replace("-", " "))

    assert (response.status_code, response.json()) == (200, {"status": "ok"})
    assert verify_password("replacement-password", user.hashed_pw)
    assert user.recovery_code_hash is None
    assert db.add.call_args.args[0].action == "password_recovery"
    assert all(code not in str(call) for call in db.add.call_args_list)
    lookup = db.execute.await_args.args[0].compile(dialect=postgresql.dialect())
    assert "FOR UPDATE" in str(lookup)
    assert lookup.params["lower_1"] == "account@example.com"
    assert _recover(client, code).status_code == 400  # single use


def test_unknown_email_no_code_and_wrong_code_look_the_same(account, monkeypatch):
    client, user, db, result = account
    checked = []
    real = auth.verify_password
    monkeypatch.setattr(auth, "verify_password", lambda p, h: checked.append(h) or real(p, h))

    no_code = _recover(client, "AAAA")
    user.recovery_code_hash = auth.get_password_hash("BBBB")
    wrong = _recover(client, "AAAA")
    result.scalars.return_value.first.return_value = None
    unknown = _recover(client, "AAAA", email="not-an-email")

    expected = {"error": {"code": "RECOVERY_FAILED", "message": "That email and recovery code don't match."}}
    for response in (no_code, wrong, unknown):
        assert (response.status_code, response.json()) == (400, expected)
    assert len(checked) == 3  # a hash is checked every time
    db.commit.assert_not_awaited()


def test_wrong_current_password_creates_no_code(account):
    client, user, db, _ = account

    response = client.post("/api/v1/auth/recovery-code", json={"current_password": "nope"})

    assert response.status_code == 400
    assert user.recovery_code_hash is None
    db.commit.assert_not_awaited()


def test_recover_applies_password_policy_and_rate_limit(account):
    client, _, _, _ = account
    short = client.post("/api/v1/auth/recover", json={"email": "a@b.co", "recovery_code": "x", "new_password": "short"})
    assert short.status_code == 422

    statuses = [_recover(client, "AAAA").status_code for _ in range(6)]

    assert statuses[-1] == 429

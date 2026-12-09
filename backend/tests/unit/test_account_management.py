import uuid
from collections import OrderedDict
from datetime import datetime, timedelta
from http.cookies import SimpleCookie
from unittest.mock import AsyncMock, MagicMock

import bcrypt
import pytest
from fastapi.testclient import TestClient
from jose import jwt
from sqlalchemy.dialects import postgresql

import app.api.middleware.rate_limit as rate_limit_module
from app.api.deps import get_current_user, get_db
from app.api.v1.routes.auth import create_access_token, verify_password
from app.config import settings
from app.main import app
from app.models.user import User

CURRENT_PASSWORD = "existing-password"
NEW_PASSWORD = "replacement-password"


@pytest.fixture
def account(monkeypatch):
    user = User(
        id=uuid.uuid4(),
        org_id=uuid.uuid4(),
        email="account@example.com",
        full_name="Original Name",
        hashed_pw=bcrypt.hashpw(CURRENT_PASSWORD.encode(), bcrypt.gensalt(rounds=4)).decode(),
        tier="free",
        created_at=datetime(2026, 12, 1),
        is_active=True,
        role="owner",
    )
    db = MagicMock()
    db.get = AsyncMock(return_value=user)
    db.execute = AsyncMock()
    db.commit = AsyncMock()

    async def fake_db():
        yield db

    monkeypatch.setitem(app.dependency_overrides, get_db, fake_db)
    monkeypatch.setitem(app.dependency_overrides, get_current_user, lambda: user)
    monkeypatch.setattr(rate_limit_module, "_windows", OrderedDict())
    token = create_access_token(user.id, timedelta(hours=1))
    client = TestClient(app, base_url="https://testserver")
    client.cookies.set("sentineliq_token", token)
    yield client, user, db, token
    client.close()


def _decode(token):
    return jwt.decode(token, settings.SECRET_KEY, algorithms=["HS256"])


@pytest.mark.parametrize("full_name", ["New Name", "X" * 100])
def test_patch_me_trims_and_updates_profile(account, full_name):
    client, user, db, _ = account
    response = client.patch("/api/v1/auth/me", json={"full_name": f"  {full_name}  "})

    assert response.status_code == 200
    assert response.json()["full_name"] == user.full_name == full_name
    assert response.json()["id"] == str(user.id)
    assert "hashed_pw" not in response.json()
    db.commit.assert_awaited_once()


@pytest.mark.parametrize("body", [{}, {"full_name": "   "}, {"full_name": "X" * 101}])
def test_patch_me_rejects_invalid_names(account, body):
    client, user, db, _ = account
    response = client.patch("/api/v1/auth/me", json=body)

    assert response.status_code == 422
    assert response.json()["error"]["code"] == "VALIDATION_ERROR"
    assert user.full_name == "Original Name"
    db.commit.assert_not_awaited()


@pytest.mark.parametrize("new_password", ["short", "é" * 37])
def test_password_change_applies_registration_policy(account, new_password):
    client, _, db, _ = account
    response = client.post("/api/v1/auth/change-password", json={
        "current_password": CURRENT_PASSWORD, "new_password": new_password,
    })

    assert response.status_code == 422
    assert "body.new_password" in response.json()["error"]["message"]
    db.commit.assert_not_awaited()


@pytest.mark.parametrize(("current_password", "new_password", "message"), [
    ("incorrect", NEW_PASSWORD, "Current password is incorrect."),
    ("é" * 37, NEW_PASSWORD, "Current password is incorrect."),
    (CURRENT_PASSWORD, CURRENT_PASSWORD, "New password must be different from the current one."),
])
def test_password_change_rejects_wrong_current_or_identical_new_password(account, current_password, new_password, message):
    client, user, db, _ = account
    old_hash = user.hashed_pw
    response = client.post("/api/v1/auth/change-password", json={
        "current_password": current_password, "new_password": new_password,
    })

    assert response.status_code == 400
    assert response.json()["error"]["message"] == message
    assert user.hashed_pw == old_hash
    assert "set-cookie" not in response.headers
    db.execute.assert_not_awaited()
    db.commit.assert_not_awaited()


@pytest.mark.parametrize("use_cookie", [True, False])
def test_password_change_updates_hash_revokes_original_token_and_sets_fresh_cookie(account, use_cookie):
    client, user, db, token = account
    headers = {}
    if not use_cookie:
        client.cookies.clear()
        headers["Authorization"] = f"Bearer {token}"
    response = client.post("/api/v1/auth/change-password", headers=headers, json={
        "current_password": CURRENT_PASSWORD, "new_password": NEW_PASSWORD,
    })

    assert response.status_code == 200
    assert response.json() == {"status": "ok"}
    assert verify_password(NEW_PASSWORD, user.hashed_pw)
    assert not verify_password(CURRENT_PASSWORD, user.hashed_pw)
    cookie = SimpleCookie(response.headers["set-cookie"])["sentineliq_token"]
    new_claims = _decode(cookie.value)
    assert new_claims["sub"] == str(user.id)
    assert new_claims["jti"] != _decode(token)["jti"]
    assert cookie["httponly"]
    revoke = db.execute.await_args_list[0].args[0].compile(dialect=postgresql.dialect())
    assert "INSERT INTO revoked_tokens" in str(revoke)
    assert revoke.params["jti"] == _decode(token)["jti"]
    audit = db.add.call_args.args[0]
    assert audit.action == "password_change"
    assert audit.user_id == user.id
    db.commit.assert_awaited_once()


def test_delete_account_rejects_wrong_password(account):
    client, _, db, _ = account
    response = client.request("DELETE", "/api/v1/auth/me", json={"password": "incorrect"})

    assert response.status_code == 400
    assert response.json()["error"]["message"] == "Current password is incorrect."
    assert "set-cookie" not in response.headers
    db.execute.assert_not_awaited()
    db.commit.assert_not_awaited()


def test_delete_account_deletes_user_data_and_only_unreferenced_org(account):
    client, user, db, token = account
    response = client.request("DELETE", "/api/v1/auth/me", json={"password": CURRENT_PASSWORD})

    assert response.status_code == 200
    assert response.json() == {"status": "ok"}
    cookie = SimpleCookie(response.headers["set-cookie"])["sentineliq_token"]
    assert cookie.value == ""
    assert cookie["max-age"] == "0"

    statements = [call.args[0].compile(dialect=postgresql.dialect()) for call in db.execute.await_args_list]
    lock, *deletes, org_delete, revoke, prune = statements
    assert "FROM organizations" in str(lock) and "FOR UPDATE" in str(lock)
    assert len(deletes) == 5
    for stmt, table in zip(deletes, ("watchlist_alerts", "watchlist", "analysis_runs", "audit_logs", "users")):
        column = "id" if table == "users" else "user_id"
        assert f"DELETE FROM {table} WHERE {table}.{column} =" in str(stmt)
        assert list(stmt.params.values()) == [user.id]
    assert "DELETE FROM organizations WHERE organizations.id =" in str(org_delete)
    assert "NOT (EXISTS" in str(org_delete)
    assert "FROM users" in str(org_delete) and "WHERE users.org_id =" in str(org_delete)
    assert list(org_delete.params.values()) == [user.org_id, user.org_id]
    assert "INSERT INTO revoked_tokens" in str(revoke)
    assert revoke.params["jti"] == _decode(token)["jti"]
    assert "DELETE FROM revoked_tokens" in str(prune)
    db.commit.assert_awaited_once()


@pytest.mark.parametrize(("method", "path", "body"), [
    ("POST", "/api/v1/auth/change-password", {"current_password": "incorrect", "new_password": NEW_PASSWORD}),
    ("DELETE", "/api/v1/auth/me", {"password": "incorrect"}),
])
def test_password_confirmed_actions_are_rate_limited(account, method, path, body):
    client, _, db, _ = account
    for _ in range(5):
        assert client.request(method, path, json=body).status_code == 400

    response = client.request(method, path, json=body)

    assert response.status_code == 429
    assert response.json()["error"]["code"] == "RATE_LIMITED"
    assert db.get.await_count == 5

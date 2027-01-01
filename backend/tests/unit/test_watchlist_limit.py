import uuid
from unittest.mock import AsyncMock, MagicMock

import pytest
from fastapi import HTTPException

from app.api.v1.routes.watchlist import WATCHLIST_LIMIT, add_to_watchlist
from app.models.company import Company
from app.models.user import User
from app.models.watchlist import WatchlistItem
from app.schemas.watchlist import WatchlistRequest


@pytest.fixture
def watchlist():
    user = User(id=uuid.uuid4(), tier="free")
    company = Company(id=uuid.uuid4(), ticker="AAPL")
    company_result = MagicMock()
    company_result.scalars.return_value.first.return_value = company
    duplicate_result = MagicMock()
    duplicate_result.scalars.return_value.first.return_value = None
    count_result = MagicMock()
    lock_result = MagicMock()
    db = MagicMock(execute=AsyncMock(), commit=AsyncMock())
    db.execute.side_effect = [company_result, lock_result, duplicate_result, count_result]
    return db, user, company, company_result, duplicate_result, count_result


async def _add(db, user):
    return await add_to_watchlist(WatchlistRequest(ticker="aapl"), MagicMock(headers={}, client=None), db, user)


@pytest.mark.parametrize("count", [WATCHLIST_LIMIT, WATCHLIST_LIMIT + 1])
async def test_free_watchlist_rejects_new_company_at_or_above_limit(watchlist, count):
    db, user, _, _, _, count_result = watchlist
    count_result.scalar.return_value = count

    with pytest.raises(HTTPException) as exc_info:
        await _add(db, user)

    assert exc_info.value.status_code == 403
    assert exc_info.value.detail == {"error": {
        "code": "WATCHLIST_LIMIT",
        "message": "Free accounts can watch up to 10 companies. Remove one to add another.",
    }}
    lock_query = db.execute.await_args_list[1].args[0].compile()
    assert "FOR UPDATE" in str(lock_query)
    assert list(lock_query.params.values()) == [user.id]
    count_query = db.execute.await_args.args[0].compile()
    assert "WHERE watchlist.user_id =" in str(count_query)
    assert list(count_query.params.values()) == [user.id]
    db.add.assert_not_called()
    db.commit.assert_not_awaited()


async def test_free_watchlist_allows_tenth_company(watchlist):
    db, user, company, _, _, count_result = watchlist
    count_result.scalar.return_value = WATCHLIST_LIMIT - 1

    assert await _add(db, user) == {"message": "Added to watchlist"}

    item = db.add.call_args_list[0].args[0]
    assert isinstance(item, WatchlistItem)
    assert (item.user_id, item.company_id) == (user.id, company.id)
    db.commit.assert_awaited_once()


async def test_duplicate_watchlist_company_still_returns_conflict(watchlist):
    db, user, company, _, duplicate_result, count_result = watchlist
    duplicate_result.scalars.return_value.first.return_value = WatchlistItem(user_id=user.id, company_id=company.id)

    with pytest.raises(HTTPException) as exc_info:
        await _add(db, user)

    assert exc_info.value.status_code == 409
    assert exc_info.value.detail == "Company already in watchlist"
    count_result.scalar.assert_not_called()
    db.commit.assert_not_awaited()


async def test_non_free_watchlist_does_not_enforce_cap(watchlist):
    db, user, _, company_result, duplicate_result, _ = watchlist
    user.tier = "paid"
    db.execute.side_effect = [company_result, duplicate_result]

    assert await _add(db, user) == {"message": "Added to watchlist"}

    db.commit.assert_awaited_once()

from collections import OrderedDict
from types import SimpleNamespace
from unittest.mock import Mock

import pytest

from app.services import cache, yahoo_finance


@pytest.fixture(autouse=True)
def search_cache(monkeypatch):
    monkeypatch.setattr(cache, "_cache", OrderedDict())


async def test_yahoo_search_filters_deduplicates_normalizes_and_caches(monkeypatch):
    search = Mock(return_value=SimpleNamespace(quotes=[
        {"quoteType": "ETF", "symbol": "APPLE", "shortname": "Apple ETF"},
        {"quoteType": "EQUITY", "symbol": "AAPL", "longname": " Apple Inc. ", "exchange": "NMS"},
        {"quoteType": "EQUITY", "symbol": "aapl", "shortname": "Duplicate"},
        {"quoteType": "EQUITY", "symbol": "BRK-B", "longname": " ", "shortname": " Berkshire ", "exchange": "NYQ"},
        {"quoteType": "EQUITY", "symbol": "EMPTY"},
    ]))
    monkeypatch.setattr(yahoo_finance.yf, "Search", search)
    cache_set = Mock(wraps=cache.set)
    monkeypatch.setattr(cache, "set", cache_set)

    results = await yahoo_finance.search_tickers(" Apple ")

    assert results == [
        {"ticker": "AAPL", "name": "Apple Inc.", "exchange": "NASDAQ"},
        {"ticker": "BRK-B", "name": "Berkshire", "exchange": "NYSE"},
    ]
    assert await yahoo_finance.search_tickers("APPLE", limit=1) == results[:1]
    search.assert_called_once_with("Apple", max_results=8, news_count=0)
    cache_set.assert_called_once_with("company:search:apple", (8, results), ttl_seconds=21600)


async def test_yahoo_search_caches_empty_results(monkeypatch):
    search = Mock(return_value=SimpleNamespace(quotes=[]))
    monkeypatch.setattr(yahoo_finance.yf, "Search", search)

    assert await yahoo_finance.search_tickers("unmatched") == []
    assert await yahoo_finance.search_tickers("UNMATCHED") == []

    search.assert_called_once()


async def test_yahoo_search_logs_provider_failure_and_returns_empty(monkeypatch, caplog):
    monkeypatch.setattr(yahoo_finance.yf, "Search", Mock(side_effect=RuntimeError("unavailable")))

    assert await yahoo_finance.search_tickers("Nvidia") == []

    assert "Yahoo ticker search failed" in caplog.text
    assert cache.get("company:search:nvidia") is None


async def test_yahoo_search_times_out(monkeypatch, caplog):
    monkeypatch.setattr(yahoo_finance.yf, "Search", Mock(return_value=SimpleNamespace(quotes=[])))
    monkeypatch.setattr(yahoo_finance, "SEARCH_TIMEOUT_SECONDS", 0)

    assert await yahoo_finance.search_tickers("Nvidia") == []

    assert "TimeoutError" in caplog.text

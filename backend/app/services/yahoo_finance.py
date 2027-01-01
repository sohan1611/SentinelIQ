import asyncio
import logging
import yfinance as yf

logger = logging.getLogger(__name__)
from fastapi import HTTPException
from app.services import cache
from app.services.exchanges import normalize_exchange

YFINANCE_TIMEOUT_SECONDS = 20.0
SEARCH_TIMEOUT_SECONDS = 6.0
SEARCH_CACHE_TTL_SECONDS = 6 * 60 * 60

# curl_cffi impersonates Chrome at the TLS layer (JA3/JA4 fingerprint), which is
# what Yahoo Finance's Cloudflare protection checks. A plain requests.Session with
# browser headers is not enough — the TLS fingerprint still identifies python-requests.
try:
    from curl_cffi import requests as _cffi_requests
    _YF_SESSION = _cffi_requests.Session(impersonate="chrome120")
except ImportError:
    import requests as _requests
    _YF_SESSION = _requests.Session()
    _YF_SESSION.headers.update({
        "User-Agent": (
            "Mozilla/5.0 (Windows NT 10.0; Win64; x64) "
            "AppleWebKit/537.36 (KHTML, like Gecko) "
            "Chrome/125.0.0.0 Safari/537.36"
        ),
    })


def _ticker(symbol: str) -> yf.Ticker:
    return yf.Ticker(symbol, session=_YF_SESSION)


async def search_tickers(query: str, limit: int = 8) -> list[dict]:
    query = query.strip()
    if not query or limit <= 0:
        return []
    cache_key = f"company:search:{query.lower()}"

    def _search():
        return yf.Search(query, max_results=limit, news_count=0).quotes

    try:
        cached = cache.get(cache_key)
        if cached is not None:
            cached_limit, cached_results = cached
            if cached_limit >= limit:
                return cached_results[:limit]

        quotes = await asyncio.wait_for(asyncio.to_thread(_search), timeout=SEARCH_TIMEOUT_SECONDS)
        results = []
        seen = set()
        for quote in quotes:
            if quote.get("quoteType") != "EQUITY":
                continue
            ticker = (quote.get("symbol") or "").strip().upper()
            name = (quote.get("longname") or "").strip() or (quote.get("shortname") or "").strip()
            if not ticker or not name or ticker in seen:
                continue
            seen.add(ticker)
            result = {
                "ticker": ticker,
                "name": name,
                "exchange": normalize_exchange(quote.get("exchange") or quote.get("exchDisp")),
            }
            if quote.get("sector"):
                result["sector"] = quote["sector"]
            results.append(result)
            if len(results) == limit:
                break

        cache.set(cache_key, (limit, results), ttl_seconds=SEARCH_CACHE_TTL_SECONDS)
        return results
    except Exception as exc:
        logger.warning("Yahoo ticker search failed: %s", type(exc).__name__)
        return []


async def fetch_company_info(ticker: str) -> dict:
    cache_key = f"company:{ticker}:info"
    cached = cache.get(cache_key)
    if cached:
        return cached

    def _fetch():
        t = _ticker(ticker)
        info = t.info
        if not info or 'longName' not in info:
            # t.info swallows its own HTTP errors and returns an empty/partial
            # dict instead of raising on a Yahoo Finance rate-limit/block --
            # indistinguishable here from a genuinely unknown ticker. Default
            # to retriable (503), matching fetch_financials' convention below,
            # rather than falsely claiming the company doesn't exist.
            raise HTTPException(
                status_code=503,
                detail="FINANCIAL_DATA_UNAVAILABLE",
                headers={"Retry-After": "120"},
            )
        return {
            "longName": info.get("longName") or info.get("shortName"),
            "sector": info.get("sector"),
            "exchange": info.get("exchange"),
            "marketCap": info.get("marketCap")
        }

    try:
        data = await asyncio.wait_for(asyncio.to_thread(_fetch), timeout=YFINANCE_TIMEOUT_SECONDS)
    except asyncio.TimeoutError:
        raise HTTPException(status_code=503, detail="Financial data timed out. Please try again.")
    except HTTPException:
        raise
    except Exception:
        # yfinance's underlying client can raise unexpected errors (confirmed live:
        # a cookie/crumb AttributeError unrelated to whether the ticker is real)
        # that don't reliably signal "ticker doesn't exist" -- treat as retriable
        # rather than falsely claiming the company is invalid.
        raise HTTPException(
            status_code=503,
            detail="FINANCIAL_DATA_UNAVAILABLE",
            headers={"Retry-After": "120"},
        )
    cache.set(cache_key, data, ttl_seconds=86400)
    return data


async def fetch_financials(ticker: str) -> list[dict]:
    cache_key = f"company:{ticker}:financials"
    cached = cache.get(cache_key)
    if cached:
        return cached

    def _fetch():
        import pandas as pd
        t = _ticker(ticker)
        try:
            inc = t.financials
            bs = t.balance_sheet
            cf = t.cashflow

            if inc.empty and bs.empty and cf.empty:
                # All sheets empty from a known-valid ticker most likely indicates a
                # transient rate-limit (HTTP 429) rather than genuine no-data. The
                # Company record was already validated by fetch_company_info so the
                # ticker is real. Raise 503 (retriable) not 404 (permanent no-data).
                raise HTTPException(
                    status_code=503,
                    detail="FINANCIAL_DATA_UNAVAILABLE",
                    headers={"Retry-After": "120"},
                )

            periods = set()
            for df in [inc, bs, cf]:
                periods.update(df.columns)

            periods = sorted(list(periods), reverse=True)
            results = []

            for p in periods:
                period_str = str(p.year)

                def get_val(df, row_names):
                    # A period present in one statement is not guaranteed to be present in
                    # the others: Yahoo returns ragged column sets (live example -- KO's
                    # cash-flow sheet has 4 periods while its income statement and balance
                    # sheet have 5). `periods` is the UNION, so indexing a statement by a
                    # period it lacks raises KeyError, which the broad handler below turned
                    # into a 404 that discarded the company's entire financial history and
                    # silently killed the financial/cashflow/earnings modules (0.7222 of
                    # the weight vector). A field the source does not cover for a period is
                    # simply absent -- return None and let the forensic modules skip it,
                    # per ADR-005's "absence is not neutral" rule.
                    if p not in df.columns:
                        return None
                    for r in row_names:
                        if r in df.index:
                            val = df.loc[r, p]
                            if not pd.isna(val):
                                return float(val)
                    return None

                rev = get_val(inc, ["Total Revenue", "Operating Revenue"])
                net_inc = get_val(inc, ["Net Income", "Net Income Common Stockholders"])
                ocf = get_val(cf, ["Operating Cash Flow", "Total Cash From Operating Activities"])
                fcf = get_val(cf, ["Free Cash Flow"])
                debt = get_val(bs, ["Total Debt"])
                assets = get_val(bs, ["Total Assets"])
                recv = get_val(bs, ["Accounts Receivable", "Net Receivables"])

                gross_profit = get_val(inc, ["Gross Profit"])
                gm = (gross_profit / rev) if rev and gross_profit else None

                results.append({
                    "period": period_str,
                    "period_end": p.date().isoformat(),
                    "period_type": "annual",
                    "revenue": rev,
                    "net_income": net_inc,
                    "operating_cf": ocf,
                    "free_cf": fcf,
                    "total_debt": debt,
                    "total_assets": assets,
                    "accounts_recv": recv,
                    "gross_margin": gm
                })

            return results
        except Exception as e:
            if isinstance(e, HTTPException):
                raise e
            # Detect Yahoo Finance 429 / rate-limit. yfinance surfaces these as
            # various exception types (requests.HTTPError, curl_cffi errors, etc.)
            # with the status code or phrase in the message string.
            err_str = str(e).lower()
            if any(kw in err_str for kw in ("429", "too many requests", "rate limit", "rate-limit", "ratelimit")):
                raise HTTPException(
                    status_code=503,
                    detail="FINANCIAL_DATA_UNAVAILABLE",
                    headers={"Retry-After": "120"},
                )
            logger.warning(
                "fetch_financials falling back to 404 for %s: %s: %s",
                ticker, type(e).__name__, e,
            )
            raise HTTPException(status_code=404, detail="No financial data available for this ticker.")

    try:
        data = await asyncio.wait_for(asyncio.to_thread(_fetch), timeout=YFINANCE_TIMEOUT_SECONDS)
    except asyncio.TimeoutError:
        raise HTTPException(status_code=503, detail="Financial data timed out. Please try again.")
    cache.set(cache_key, data, ttl_seconds=43200)
    return data

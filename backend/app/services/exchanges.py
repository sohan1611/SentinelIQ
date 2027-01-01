_EXCHANGE_NAMES = {
    "NMS": "NASDAQ",
    "NGM": "NASDAQ",
    "NCM": "NASDAQ",
    "NAS": "NASDAQ",
    "NASDAQ": "NASDAQ",
    "NYQ": "NYSE",
    "NYSE": "NYSE",
    "ASE": "NYSE American",
    "AMEX": "NYSE American",
    "PCX": "NYSE Arca",
    "BTS": "Cboe BZX",
    "OQB": "OTC",
    "PNK": "OTC",
    "OTC": "OTC",
    "OQX": "OTC",
}


def normalize_exchange(exchange: str | None) -> str | None:
    if exchange is None:
        return None
    return _EXCHANGE_NAMES.get(exchange.upper(), exchange)

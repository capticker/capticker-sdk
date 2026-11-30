"""CapTicker API client for Python 3.8+. Standard library only.

    from capticker import CapTicker
    cp = CapTicker(api_key="cp_...")
    sol = cp.coin("SOL")
"""
from __future__ import annotations

import json
import time
import urllib.error
import urllib.parse
import urllib.request
from dataclasses import dataclass
from typing import Any, Dict, List, Optional

__all__ = ["CapTicker", "CapTickerError", "RateLimit"]


class CapTickerError(Exception):
    def __init__(self, status: int, code: str, message: str):
        super().__init__(f"{status} {code}: {message}")
        self.status, self.code, self.message = status, code, message


@dataclass
class RateLimit:
    limit: int
    remaining: int
    reset_at: float  # unix seconds


class CapTicker:
    def __init__(self, api_key: Optional[str] = None, base_url: str = "https://capticker.com", max_retries: int = 2, timeout: float = 30):
        self.api_key = api_key
        self.base_url = base_url.rstrip("/")
        self.max_retries = max_retries
        self.timeout = timeout
        self.rate_limit: Optional[RateLimit] = None

    def _request(self, method: str, path: str, params: Optional[Dict[str, Any]] = None, body: Any = None) -> Any:
        query = urllib.parse.urlencode({k: v for k, v in (params or {}).items() if v is not None})
        url = f"{self.base_url}{path}{'?' + query if query else ''}"
        headers = {"Accept": "application/json", "User-Agent": "capticker-python/0.1"}
        if self.api_key:
            headers["X-API-Key"] = self.api_key
        data = None
        if body is not None:
            data = json.dumps(body).encode()
            headers["Content-Type"] = "application/json"
        attempt = 0
        while True:
            req = urllib.request.Request(url, data=data, headers=headers, method=method)
            try:
                with urllib.request.urlopen(req, timeout=self.timeout) as res:
                    self._read_limits(res.headers)
                    payload = json.loads(res.read().decode() or "{}")
                    return payload.get("data", payload)
            except urllib.error.HTTPError as err:
                self._read_limits(err.headers)
                if (err.code == 429 or err.code >= 500) and attempt < self.max_retries:
                    wait = max(0.5, (self.rate_limit.reset_at - time.time())) if err.code == 429 and self.rate_limit else 0.5 * 2 ** attempt
                    time.sleep(min(wait, 60))
                    attempt += 1
                    continue
                try:
                    payload = json.loads(err.read().decode() or "{}")
                except ValueError:
                    payload = {}
                raise CapTickerError(err.code, payload.get("error", "http_error"), payload.get("message", err.reason)) from None

    def _read_limits(self, headers: Any) -> None:
        if headers and headers.get("X-RateLimit-Limit"):
            self.rate_limit = RateLimit(int(headers["X-RateLimit-Limit"]), int(headers.get("X-RateLimit-Remaining", 0)), float(headers.get("X-RateLimit-Reset", 0)))

    def coins(self, limit: int = 100, sort: str = "market_cap", category: str = "crypto") -> List[Dict[str, Any]]:
        """Coins ranked by market cap (or 'volume' / 'change_24h')."""
        return self._request("GET", "/v1/coins", {"limit": limit, "sort": sort, "category": category})

    def coin(self, symbol: str) -> Dict[str, Any]:
        """One coin with every aggregated market and its supply record."""
        return self._request("GET", f"/v1/coins/{urllib.parse.quote(symbol)}")

    def candles(self, symbol: str, interval: str = "1d", limit: int = 365) -> List[Dict[str, Any]]:
        return self._request("GET", f"/v1/coins/{urllib.parse.quote(symbol)}/candles", {"interval": interval, "limit": limit})

    def compare(self, symbol: str, window: str = "24h") -> Dict[str, Any]:
        """How a coin moved vs its sector, similar-sized coins, the top 100 and BTC."""
        return self._request("GET", f"/v1/coins/{urllib.parse.quote(symbol)}/compare", {"window": window})

    def market(self) -> Dict[str, Any]:
        return self._request("GET", "/v1/market")

    def fear_greed(self) -> Dict[str, Any]:
        return self._request("GET", "/v1/fear-greed")

    def etf(self, coin: str = "BTC") -> Dict[str, Any]:
        return self._request("GET", f"/v1/etf/{coin}")

    def funding(self) -> Dict[str, Any]:
        """Funding on 8 venues, annualised so hourly and 8-hourly venues compare."""
        return self._request("GET", "/v1/funding")

    def liquidations(self) -> Dict[str, Any]:
        return self._request("GET", "/v1/liquidations")

    def tokenized(self) -> Dict[str, Any]:
        """Tokenized stocks and gold vs the real asset they track."""
        return self._request("GET", "/v1/tokenized")

    def market_view(self) -> Dict[str, Any]:
        """The market decision framework: regime, five answers, signals, track record."""
        return self._request("GET", "/v1/market-view")

    def why(self, symbol: str) -> Dict[str, Any]:
        """Why a coin moved today, and its 52-week performance."""
        return self._request("GET", f"/v1/coins/{urllib.parse.quote(symbol)}/why")

    def leaderboard(self) -> List[Dict[str, Any]]:
        return self._request("GET", "/v1/community/leaderboard")

    def run_question(self, spec: Dict[str, Any]) -> Dict[str, Any]:
        """Run one of the five calculations: reconstruct, compare, peers, breadth, event."""
        return self._request("POST", "/v1/questions/run", body=spec)

    def question(self, question_id: str) -> Dict[str, Any]:
        return self._request("GET", f"/v1/questions/{urllib.parse.quote(question_id)}")

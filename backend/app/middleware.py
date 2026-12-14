"""Lightweight production hardening middleware.

Two independent concerns live here:

1. ``SecurityHeadersMiddleware`` adds conservative response headers.
2. ``RateLimitMiddleware`` applies per-IP sliding-window limits to a small set
   of expensive or abuse-prone endpoints (login, OTP/token issuance, bulk
   imports and SMS execution). It is deliberately process-local: the cPanel
   deployment is single-process, and the Docker deployment can be scaled behind
   a proxy that enforces its own limits. State is bounded and self-cleaning so
   it cannot grow without limit.
"""

from __future__ import annotations

import re
import logging
import threading
import time
import uuid
from collections import defaultdict, deque

from starlette.middleware.base import BaseHTTPMiddleware
from starlette.requests import Request
from starlette.responses import JSONResponse, Response

logger = logging.getLogger("app.request_timing")


class RequestTimingMiddleware(BaseHTTPMiddleware):
    """Expose request latency and correlate server-side failures safely."""

    async def dispatch(self, request: Request, call_next):  # type: ignore[no-untyped-def]
        started = time.perf_counter()
        request_id = uuid.uuid4().hex
        request.state.request_id = request_id
        try:
            response: Response = await call_next(request)
        except Exception as exc:
            elapsed_ms = (time.perf_counter() - started) * 1000
            logger.error(
                "request_exception id=%s method=%s path=%s duration_ms=%.1f error_type=%s",
                request_id, request.method, request.url.path, elapsed_ms, type(exc).__name__,
            )
            raise
        elapsed_ms = (time.perf_counter() - started) * 1000
        response.headers.setdefault("X-Request-ID", request_id)
        response.headers.setdefault("Server-Timing", f"app;dur={elapsed_ms:.1f}")
        if response.status_code >= 500 or elapsed_ms >= 2000:
            logger.warning(
                "request_slow_or_failed id=%s method=%s path=%s status=%s duration_ms=%.1f",
                request_id, request.method, request.url.path, response.status_code, elapsed_ms,
            )
        return response

# (path regex, method set, max requests, window seconds)
_RULES: list[tuple[re.Pattern[str], set[str], int, int]] = [
    (re.compile(r"^/api/v1/auth/(login|register)$"), {"POST"}, 12, 60),
    (re.compile(r"^/api/v1/public/contact$"), {"POST"}, 5, 300),
    (re.compile(r"^/api/v1/auth/(verify|reset|resend)"), {"POST"}, 8, 300),
    (re.compile(r"^/api/v1/auth/request-(password-reset|email-verification)$"), {"POST"}, 5, 300),
    (re.compile(r"^/api/v1/(client|admin)/.*/import"), {"POST"}, 20, 60),
    (re.compile(r"^/api/v1/client/sms/.*"), {"POST"}, 30, 60),
    (re.compile(r"^/api/v1/admin/sms-campaigns/\d+/execute$"), {"POST"}, 5, 60),
    (re.compile(r"^/api/v1/client/files$"), {"POST"}, 60, 60),
]


class SecurityHeadersMiddleware(BaseHTTPMiddleware):
    async def dispatch(self, request: Request, call_next):  # type: ignore[no-untyped-def]
        response: Response = await call_next(request)
        response.headers.setdefault("X-Content-Type-Options", "nosniff")
        response.headers.setdefault("X-Frame-Options", "DENY")
        response.headers.setdefault("Referrer-Policy", "no-referrer")
        # Microphone allowed same-origin (voice input / browser speech APIs).
        # Camera and geolocation remain denied; no feature uses them.
        response.headers.setdefault(
            "Permissions-Policy", "geolocation=(), microphone=(self), camera=()"
        )
        # The SPA calls a same-origin API under /api; a strict policy is safe.
        response.headers.setdefault(
            "Content-Security-Policy",
            "default-src 'self'; img-src 'self' data: blob:; "
            "style-src 'self' 'unsafe-inline'; "
            "script-src 'self'; connect-src 'self'; font-src 'self' data:; "
            "frame-ancestors 'none'; base-uri 'self'; form-action 'self'",
        )
        if request.url.scheme == "https":
            response.headers.setdefault(
                "Strict-Transport-Security", "max-age=31536000; includeSubDomains"
            )
        return response


class RateLimitMiddleware(BaseHTTPMiddleware):
    """Bounded per-IP sliding window. Cleanup runs on each request."""

    def __init__(self, app, enabled: bool = True) -> None:  # type: ignore[no-untyped-def]
        super().__init__(app)
        self.enabled = enabled
        self._hits: dict[tuple[str, str], deque[float]] = defaultdict(deque)
        self._lock = threading.Lock()
        self._last_cleanup = 0.0

    def _client_ip(self, request: Request) -> str:
        # Only trust the forwarded header behind a known proxy; otherwise use
        # the direct peer so a client cannot spoof its way out of a limit.
        forwarded = request.headers.get("x-forwarded-for")
        if forwarded and getattr(request.app.state, "trust_proxy_headers", False):
            return forwarded.split(",", 1)[0].strip()
        return request.client.host if request.client else "unknown"

    def _cleanup(self, now: float) -> None:
        for key, hits in list(self._hits.items()):
            window = _RULES[int(key[1])][3]
            while hits and hits[0] <= now - window:
                hits.popleft()
            if not hits:
                self._hits.pop(key, None)

    async def dispatch(self, request: Request, call_next):  # type: ignore[no-untyped-def]
        if not self.enabled:
            return await call_next(request)

        now = time.monotonic()
        rule_index = None
        for index, (pattern, methods, _limit, _window) in enumerate(_RULES):
            if request.method in methods and pattern.match(request.url.path):
                rule_index = index
                break
        if rule_index is None:
            return await call_next(request)

        with self._lock:
            if now - self._last_cleanup > 60:
                self._cleanup(now)
                self._last_cleanup = now
            _pattern, _methods, limit, window = _RULES[rule_index]
            key = (self._client_ip(request), str(rule_index))
            bucket = self._hits[key]
            while bucket and bucket[0] <= now - window:
                bucket.popleft()
            if len(bucket) >= limit:
                retry_after = max(1, int(bucket[0] + window - now) + 1)
                return JSONResponse(
                    status_code=429,
                    content={"detail": "Too many requests. Try again shortly."},
                    headers={"Retry-After": str(retry_after)},
                )
            bucket.append(now)

        return await call_next(request)

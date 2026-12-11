"""Hosted-demo protection (Render). Everything here is OFF unless the environment turns it on, so local development is unchanged.

1. Access protection: HTTP Basic authentication checked on the SERVER for every request (frontend and API) except GET /api/health.
   Enabled when CAREERIDIAN_ACCESS_PASSWORD is set. With CAREERIDIAN_REQUIRE_AUTH=1 (set in the Dockerfile) a missing or short
   password fails CLOSED: every request except the health check gets 503, so a misconfigured deploy is never left open.
   Wrong passwords are slowed down GLOBALLY: each one waits in a single queue (default 1 s apart), so guesses cannot be run in
   parallel and the rate is bounded for the whole service. There is no lockout, so nobody can lock reviewers out, and a
   correct password never waits.
2. Live-AI rate limits: global caps (and an optional per-client cap) on LIVE provider calls; cache hits are free. Enforced inside
   AIService.run right before the provider call; a blocked call becomes the normal rule-based fallback. Each limit is 0 (= off) unless set.

Client address: only the TCP peer address (ASGI scope["client"]) is used. Forwarding headers such as X-Forwarded-For can be forged
by the caller and are never trusted here (the container runs Uvicorn with --no-proxy-headers). Behind Render's proxy every request
therefore shares one or a few peer addresses, so the per-client AI cap is off in the hosted image and the GLOBAL caps are the enforcement.

The demo identities inside the app (X-User-Id) are still NOT per-user authentication: the shared password is the access control.
"""
from __future__ import annotations

import asyncio
import base64
import binascii
import contextvars
import os
import secrets
import threading
import time
from collections import defaultdict, deque
from typing import Optional

MIN_PASSWORD_LEN = 12
EXEMPT = {("GET", "/api/health"), ("HEAD", "/api/health")}

# Client address of the current request (set by the middleware; None outside HTTP, e.g. evaluation scripts or tests).
client_ip: contextvars.ContextVar[Optional[str]] = contextvars.ContextVar("careeridian_client_ip", default=None)


def _int(name: str, default: int) -> int:
    try:
        return max(0, int(os.environ.get(name, default)))
    except ValueError:
        return default


class _Window:
    """Sliding-window counters keyed by an arbitrary string. In memory: resets when the process restarts."""

    def __init__(self) -> None:
        self._lock = threading.Lock()
        self._hits: dict[str, deque] = defaultdict(deque)

    def count(self, key: str, window_s: float, now: float) -> int:
        q = self._hits[key]
        while q and q[0] <= now - window_s:
            q.popleft()
        return len(q)

    def add(self, key: str, now: float) -> None:
        self._hits[key].append(now)

    def reset(self) -> None:
        with self._lock:
            self._hits.clear()


_ai = _Window()
_fail_next = [0.0]   # monotonic time at which the next failed sign-in may be answered (single global queue)


def reset_limits() -> None:
    """Tests only."""
    _ai.reset()
    _fail_next[0] = 0.0


def _f(name: str, default: float) -> float:
    try:
        return max(0.0, float(os.environ.get(name, default)))
    except ValueError:
        return default


async def _slow_failure() -> bool:
    """Queue one failed sign-in behind all earlier ones. Returns False (answer 429 at once) when the queue is already full.
    The slot is reserved synchronously, so concurrent failures are spaced out even though they run on the same event loop."""
    delay = _f("CAREERIDIAN_AUTH_FAIL_DELAY_S", 1.0)
    if delay <= 0:
        return True
    now = time.monotonic()
    slot = max(now, _fail_next[0]) + delay
    if slot - now > delay * max(1, _int("CAREERIDIAN_AUTH_FAIL_QUEUE", 30)):
        return False
    _fail_next[0] = slot
    await asyncio.sleep(slot - now)
    return True


def ai_limits() -> dict:
    return {"perClientHour": _int("CAREERIDIAN_AI_RATE_PER_CLIENT_HOUR", 0), "globalHour": _int("CAREERIDIAN_AI_RATE_GLOBAL_HOUR", 0),
            "globalDay": _int("CAREERIDIAN_AI_RATE_GLOBAL_DAY", 0)}


def take_ai_call() -> bool:
    """Reserve one LIVE AI call. Returns False when any configured limit is reached (nothing is reserved then)."""
    lim = ai_limits()
    ip = client_ip.get() or "local"
    now = time.time()
    with _ai._lock:
        checks = [(f"ip:{ip}", 3600, lim["perClientHour"]), ("all:h", 3600, lim["globalHour"]), ("all:d", 86400, lim["globalDay"])]
        for key, win, cap in checks:
            if cap and _ai.count(key, win, now) >= cap:
                return False
        for key, win, cap in checks:
            if cap:
                _ai.add(key, now)
    return True


# ------------------------------------------------------------------ access protection (pure ASGI middleware)

def _auth_settings() -> tuple[bool, str, str]:
    pw = os.environ.get("CAREERIDIAN_ACCESS_PASSWORD", "")
    user = os.environ.get("CAREERIDIAN_ACCESS_USER", "demo") or "demo"
    required = os.environ.get("CAREERIDIAN_REQUIRE_AUTH", "0") == "1"
    return required, user, pw


def _credentials(headers: list) -> Optional[tuple[str, str]]:
    for k, v in headers:
        if k == b"authorization":
            scheme, _, token = v.decode("latin-1").partition(" ")
            if scheme.lower() != "basic":
                return None
            try:
                user, sep, pw = base64.b64decode(token.strip(), validate=True).decode("utf-8").partition(":")
            except (binascii.Error, UnicodeDecodeError, ValueError):
                return None
            return (user, pw) if sep else None
    return None


async def _send(send, status: int, body: bytes, extra: Optional[list] = None) -> None:
    headers = [(b"content-type", b"text/plain; charset=utf-8"), (b"cache-control", b"no-store")] + (extra or [])
    await send({"type": "http.response.start", "status": status, "headers": headers})
    await send({"type": "http.response.body", "body": body})


class AccessMiddleware:
    def __init__(self, app) -> None:
        self.app = app

    async def __call__(self, scope, receive, send):
        if scope["type"] != "http":
            return await self.app(scope, receive, send)
        ip = (scope.get("client") or ("unknown", 0))[0]
        token = client_ip.set(ip)
        try:
            required, user, pw = _auth_settings()
            if (scope["method"], scope["path"]) in EXEMPT or not (pw or required):
                return await self.app(scope, receive, send)
            if len(pw) < MIN_PASSWORD_LEN:
                return await _send(send, 503, b"Access protection is not configured on this server (set CAREERIDIAN_ACCESS_PASSWORD, 12+ characters).")
            got = _credentials(scope.get("headers") or [])
            ok = got is not None and secrets.compare_digest(got[0].encode(), user.encode()) & secrets.compare_digest(got[1].encode(), pw.encode())
            if ok:
                return await self.app(scope, receive, send)
            if got is not None and not await _slow_failure():   # a wrong password (not a first visit without credentials)
                return await _send(send, 429, b"Too many sign-in attempts right now. Try again shortly.", [(b"retry-after", b"30")])
            return await _send(send, 401, b"Authentication required.", [(b"www-authenticate", b'Basic realm="Careeridian demo", charset="UTF-8"')])
        finally:
            client_ip.reset(token)

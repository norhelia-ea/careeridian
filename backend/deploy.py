"""Hosted-demo protection (Render). Everything here is OFF unless the environment turns it on, so local development is unchanged.

1. Optional access protection: HTTP Basic authentication checked on the SERVER for every request (frontend and API) except
   GET /api/health. Enabled only when CAREERIDIAN_ACCESS_PASSWORD is set; the public demo image leaves it unset (open access).
   With CAREERIDIAN_REQUIRE_AUTH=1 a missing or short password fails CLOSED (503 for everything but the health check).
   Wrong passwords are slowed down GLOBALLY: each one waits in a single queue (default 1 s apart), so guesses cannot be run in
   parallel and the rate is bounded for the whole service. There is no lockout, so nobody can lock reviewers out, and a
   correct password never waits.
2. Live-AI rate limits: global caps (and an optional per-client cap) on LIVE provider calls; cache hits are free. Enforced inside
   AIService.run right before the provider call; a blocked call becomes the normal rule-based fallback. Each limit is 0 (= off) unless set.
   An optional per-identity cap (X-User-Id of matching/coach calls) stops one demo identity from using up the global allowance.
3. Public hardening (CAREERIDIAN_PUBLIC_HARDENING=1, set in the Dockerfile): server-wide request budgets per kind of write
   (registrations, uploads, AI requests, name look-ups, other writes), request size limits, browser security headers. A request
   over a budget gets 429 with a JSON {"detail": ...} that the UI shows as an error message; reads (GET) are never budgeted.

Client address: only the TCP peer address (ASGI scope["client"]) is used. Forwarding headers such as X-Forwarded-For can be forged
by the caller and are never trusted here (the container runs Uvicorn with --no-proxy-headers). Behind Render's proxy every request
therefore shares one or a few peer addresses, so the per-client AI cap is off in the hosted image and the GLOBAL caps are the enforcement.

The demo identities inside the app (X-User-Id) are NOT authentication: anyone can act as any demo identity.
"""
from __future__ import annotations

import asyncio
import base64
import binascii
import contextvars
import json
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
    _req.reset()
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
    return {"perClientHour": _int("CAREERIDIAN_AI_RATE_PER_CLIENT_HOUR", 0), "perUserHour": _int("CAREERIDIAN_AI_RATE_PER_USER_HOUR", 0),
            "globalHour": _int("CAREERIDIAN_AI_RATE_GLOBAL_HOUR", 0), "globalDay": _int("CAREERIDIAN_AI_RATE_GLOBAL_DAY", 0)}


def take_ai_call(user_id: Optional[str] = None) -> bool:
    """Reserve one LIVE AI call. Returns False when any configured limit is reached (nothing is reserved then)."""
    lim = ai_limits()
    ip = client_ip.get() or "local"
    now = time.time()
    with _ai._lock:
        checks = [(f"ip:{ip}", 3600, lim["perClientHour"]), ("all:h", 3600, lim["globalHour"]), ("all:d", 86400, lim["globalDay"])]
        if user_id:
            checks.append((f"user:{user_id}", 3600, lim["perUserHour"]))
        for key, win, cap in checks:
            if cap and _ai.count(key, win, now) >= cap:
                return False
        for key, win, cap in checks:
            if cap:
                _ai.add(key, now)
    return True


# ------------------------------------------------------------------ public hardening: request budgets, size limits, headers

def hardening() -> bool:
    return os.environ.get("CAREERIDIAN_PUBLIC_HARDENING", "0") == "1"


UPLOAD_PATHS = {"/api/profile/photo", "/api/ai/resume/upload"}
AI_PATHS = {"/api/ai/profile/suggest", "/api/ai/matching/rank", "/api/ai/coach/generate"}
# kind -> (env var with the per-hour cap, default cap when hardening is on, message)
BUDGETS = {
    "register": ("CAREERIDIAN_LIMIT_REGISTER_HOUR", 60, "Too many new registrations on this demo right now. Please try again later."),
    "upload": ("CAREERIDIAN_LIMIT_UPLOAD_HOUR", 60, "Too many uploads on this demo right now. Please try again later."),
    "ai": ("CAREERIDIAN_LIMIT_AI_REQUESTS_HOUR", 600, "Too many AI requests on this demo right now. Please try again later."),
    "lookup": ("CAREERIDIAN_LIMIT_SIGNIN_LOOKUP_HOUR", 300, "Too many sign-in look-ups on this demo right now. Please try again later."),
    "write": ("CAREERIDIAN_LIMIT_WRITE_HOUR", 5000, "This demo is receiving too many changes right now. Please try again later."),
}
_req = _Window()


def _kind(method: str, path: str) -> Optional[str]:
    if method in ("GET", "HEAD", "OPTIONS") or not path.startswith("/api/"):
        return None
    if path.startswith("/api/register/"):
        return "register"
    if path in UPLOAD_PATHS and method == "POST":
        return "upload"
    if path in AI_PATHS:
        return "ai"
    if path == "/api/signin/lookup":
        return "lookup"
    return "write"


def take_request(kind: str) -> bool:
    env, default, _ = BUDGETS[kind]
    cap = _int(env, default)
    if not cap:
        return True
    now = time.time()
    with _req._lock:
        if _req.count(kind, 3600, now) >= cap:
            return False
        _req.add(kind, now)
    return True


def max_registered_users() -> int:
    """Cap on REGISTERED (non-synthetic) profiles while hardening is on (the database is ephemeral anyway). 0 = no cap."""
    return _int("CAREERIDIAN_MAX_REGISTERED_USERS", 300) if hardening() else 0


SECURITY_HEADERS = [
    (b"x-content-type-options", b"nosniff"),
    (b"referrer-policy", b"no-referrer"),
    (b"x-frame-options", b"DENY"),
    (b"permissions-policy", b"camera=(), microphone=(), geolocation=(), payment=()"),
    (b"content-security-policy", b"frame-ancestors 'none'; object-src 'none'; base-uri 'self'; form-action 'self'"),
]


def _header(scope, name: bytes) -> Optional[str]:
    for k, v in scope.get("headers") or []:
        if k == name:
            return v.decode("latin-1")
    return None


async def _json(send, status: int, detail: str, extra: Optional[list] = None) -> None:
    headers = [(b"content-type", b"application/json"), (b"cache-control", b"no-store")] + SECURITY_HEADERS + (extra or [])
    await send({"type": "http.response.start", "status": status, "headers": headers})
    await send({"type": "http.response.body", "body": json.dumps({"detail": detail}).encode()})


async def _guard(scope, send) -> bool:
    """Returns True when the request may proceed; otherwise it has already been answered."""
    method, path = scope["method"], scope["path"]
    kind = _kind(method, path)
    if kind is None:
        return True
    if _header(scope, b"transfer-encoding") is not None and _header(scope, b"content-length") is None:
        await _json(send, 411, "A Content-Length header is required.")
        return False
    length = _header(scope, b"content-length")
    limit = (6 if kind == "upload" else 0.25) * 1024 * 1024
    if length is not None and (not length.isdigit() or int(length) > limit):
        await _json(send, 413, "Request too large.")
        return False
    if not take_request(kind):
        await _json(send, 429, BUDGETS[kind][2], [(b"retry-after", b"600")])
        return False
    return True


def _with_headers(send):
    async def wrapped(message):
        if message["type"] == "http.response.start":
            names = {k.lower() for k, _ in message.get("headers", [])}
            message = {**message, "headers": list(message.get("headers", [])) + [h for h in SECURITY_HEADERS if h[0] not in names]}
        await send(message)
    return wrapped


async def _pass(app, scope, receive, send):
    if not hardening():
        return await app(scope, receive, send)
    if not await _guard(scope, send):
        return
    return await app(scope, receive, _with_headers(send))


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
                return await _pass(self.app, scope, receive, send)
            if len(pw) < MIN_PASSWORD_LEN:
                return await _send(send, 503, b"Access protection is not configured on this server (set CAREERIDIAN_ACCESS_PASSWORD, 12+ characters).")
            got = _credentials(scope.get("headers") or [])
            ok = got is not None and secrets.compare_digest(got[0].encode(), user.encode()) & secrets.compare_digest(got[1].encode(), pw.encode())
            if ok:
                return await _pass(self.app, scope, receive, send)
            if got is not None and not await _slow_failure():   # a wrong password (not a first visit without credentials)
                return await _send(send, 429, b"Too many sign-in attempts right now. Try again shortly.", [(b"retry-after", b"30")])
            return await _send(send, 401, b"Authentication required.", [(b"www-authenticate", b'Basic realm="Careeridian demo", charset="UTF-8"')])
        finally:
            client_ip.reset(token)

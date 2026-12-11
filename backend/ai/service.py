"""Reusable AI service: provider call (Anthropic SDK), structured validation, bounded retries, timeouts, usage + cost ledger,
budget guard, result cache, de-duplication of concurrent identical requests, and capability status.

Privacy: the ledger stores metadata only (feature, model, tokens, latency, cost, status). Prompts, resumes and profile text are never logged.
The API key is read from the environment inside AnthropicProvider and never leaves it."""
from __future__ import annotations

import logging

import hashlib
import json
import sqlite3
import threading
import time
from dataclasses import dataclass, field
from typing import Any, Callable, Optional, Protocol, Type

from pydantic import BaseModel, ValidationError

from ..db import connect, new_id, now_ms
from .config import AIConfig, FEATURES, MAX_OUTPUT_TOKENS, PROMPT_VERSIONS, get_config


class AIUnavailable(Exception):
    """Raised when live AI cannot serve a request. `kind` is a stable code the UI maps to a friendly message; callers fall back to rules."""
    def __init__(self, kind: str, message: str = ""):
        super().__init__(message or kind)
        self.kind = kind


USER_MESSAGES = {
    "not_configured": "Live AI is not set up on this computer, so rule-based suggestions are shown instead.",
    "disabled": "Live AI is turned off, so rule-based suggestions are shown instead.",
    "auth": "The AI provider rejected the configured key. Rule-based suggestions are shown instead.",
    "credits": "The AI provider reports insufficient credits. Rule-based suggestions are shown instead.",
    "rate_limit": "The AI provider is busy right now. Rule-based suggestions are shown instead; you can try again in a minute.",
    "timeout": "The AI took too long to answer. Rule-based suggestions are shown instead.",
    "network": "Could not reach the AI provider. Rule-based suggestions are shown instead.",
    "invalid_response": "The AI returned something we could not safely use. Rule-based suggestions are shown instead.",
    "budget": "The prototype's AI budget for this feature has been used up. Rule-based suggestions are shown instead.",
    "provider": "The AI provider had a problem. Rule-based suggestions are shown instead.",
    "demo_limit": "This demo's live-AI usage limit has been reached for now. Rule-based suggestions are shown instead; try again later.",
}


@dataclass
class ProviderResult:
    data: dict
    input_tokens: int
    output_tokens: int


class Provider(Protocol):
    def complete(self, *, model: str, system: str, user: str, tool_name: str, tool_description: str, schema: dict, max_tokens: int, timeout: float) -> ProviderResult: ...


class AnthropicProvider:
    """Official Anthropic SDK. Structured output is obtained by forcing one tool call whose input_schema is the response schema."""

    def __init__(self, cfg: AIConfig):
        self.cfg = cfg
        self._client = None

    def _get(self):
        if self._client is None:
            import anthropic  # lazy: the rest of the app (and the tests) work without the SDK installed
            self._client = anthropic.Anthropic(max_retries=self.cfg.max_retries, timeout=self.cfg.timeout_s)  # key: ANTHROPIC_API_KEY from the environment
        return self._client

    def complete(self, *, model, system, user, tool_name, tool_description, schema, max_tokens, timeout) -> ProviderResult:
        try:
            import anthropic
        except ImportError as e:
            raise AIUnavailable("not_configured", "anthropic package not installed") from e
        try:
            r = self._get().messages.create(
                model=model, max_tokens=max_tokens, timeout=timeout,
                system=system + f"\n\nRespond ONLY by calling the `{tool_name}` tool exactly once with the complete result. Do not write any other text.",
                messages=[{"role": "user", "content": user}],
                tools=[{"name": tool_name, "description": tool_description, "input_schema": schema}],
                tool_choice={"type": "auto"},  # claude-sonnet-5-5 rejects forced tool_choice (HTTP 400); one tool + instruction + pydantic validation instead
            )
        except anthropic.AuthenticationError as e:
            raise AIUnavailable("auth") from e
        except anthropic.PermissionDeniedError as e:
            raise AIUnavailable("auth") from e
        except anthropic.RateLimitError as e:
            raise AIUnavailable("rate_limit") from e
        except anthropic.APITimeoutError as e:
            raise AIUnavailable("timeout") from e
        except anthropic.APIConnectionError as e:
            raise AIUnavailable("network") from e
        except anthropic.BadRequestError as e:
            raise AIUnavailable("credits" if "credit" in str(e).lower() else "provider", _diag(e)) from e
        except anthropic.APIStatusError as e:
            raise AIUnavailable("provider", _diag(e)) from e
        if getattr(r, "stop_reason", "") == "max_tokens":      # cut off mid-answer: never trust a partial structured result
            raise _Invalid(r.usage.input_tokens, r.usage.output_tokens, f"truncated at max_tokens ({max_tokens})")
        block = next((b for b in r.content if getattr(b, "type", "") == "tool_use"), None)
        if block is None or not isinstance(block.input, dict):
            raise _Invalid(r.usage.input_tokens, r.usage.output_tokens, f"no tool call returned: stop_reason={getattr(r, 'stop_reason', '?')} content_types={[getattr(b, 'type', '?') for b in r.content]}")
        return ProviderResult(dict(block.input), r.usage.input_tokens, r.usage.output_tokens)


def _diag(e) -> str:
    """Safe diagnostic for the owner: HTTP status and the provider's own error message (never contains the key). Not returned to browsers."""
    return f"HTTP {getattr(e, 'status_code', '?')} {type(e).__name__}: {str(getattr(e, 'message', e))[:300]}"


class _Invalid(Exception):
    def __init__(self, i: int = 0, o: int = 0, detail: str = ""):
        self.i, self.o, self.detail = i, o, detail


@dataclass
class AIResult:
    data: Any                     # validated pydantic model
    source: str                   # "live" | "cache"
    usage: dict = field(default_factory=dict)  # {inputTokens, outputTokens, costUsd, latencyMs, model}


def _canon(x: Any) -> str:
    return json.dumps(x, sort_keys=True, ensure_ascii=False, separators=(",", ":"))


def cache_key(feature: str, prompt_version: str, model: str, lang: str, inputs: Any) -> str:
    return hashlib.sha256(_canon([feature, prompt_version, model, lang, inputs]).encode()).hexdigest()


class AIService:
    def __init__(self, provider: Optional[Provider] = None, cfg_fn: Callable[[], AIConfig] = get_config):
        self._provider = provider
        self._cfg_fn = cfg_fn
        self._gate = threading.Lock()
        self._inflight: dict[str, threading.Lock] = {}
        self._sem: Optional[threading.Semaphore] = None
        self.last_detail = ""      # safe owner diagnostics for the last invalid response (field/rule names only)

    # ------------------------------------------------------------ status / budget
    def cfg(self) -> AIConfig:
        return self._cfg_fn()

    def spent(self, feature: Optional[str] = None, con: Optional[sqlite3.Connection] = None) -> float:
        c = con or connect()
        try:
            q, a = ("SELECT COALESCE(SUM(cost_usd),0) FROM ai_usage", ())
            if feature:
                q, a = (q + " WHERE feature = ?", (feature,))
            return float(c.execute(q, a).fetchone()[0])
        finally:
            if con is None:
                c.close()

    def status(self) -> dict:
        cfg = self.cfg()
        reason = "ok" if cfg.configured else ("disabled" if not cfg.enabled else "not_configured")
        con = connect()
        try:
            total = self.spent(None, con)
            feats = {}
            for f in ("profile", "matching", "coach"):
                s = self.spent(f, con)
                blocked = s >= cfg.feature_budget[f] or total >= cfg.total_budget
                feats[f] = {"available": cfg.configured and not blocked, "reason": reason if not cfg.configured else ("budget" if blocked else "ok"),
                            "spentUsd": round(s, 4), "budgetUsd": cfg.feature_budget[f]}
            return {"configured": cfg.configured, "model": cfg.model, "features": feats, "totalSpentUsd": round(total, 4),
                    "totalBudgetUsd": cfg.total_budget, "remainingUsd": round(max(0.0, cfg.total_budget - total), 4)}
        finally:
            con.close()

    def _cost(self, cfg: AIConfig, i: int, o: int) -> float:
        return (i * cfg.price_in + o * cfg.price_out) / 1_000_000

    def _log(self, feature, model, pv, status, cache_status, i=0, o=0, latency=0, cost=0.0, user_id=None, synthetic=False):
        con = connect()
        try:
            con.execute("INSERT INTO ai_usage (id, feature, model, prompt_version, status, cache_status, input_tokens, output_tokens, latency_ms, cost_usd, user_id, synthetic, created_at)"
                        " VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?)", (new_id("ai"), feature, model, pv, status, cache_status, i, o, latency, cost, user_id, int(synthetic), now_ms()))
        finally:
            con.close()

    def _cache_get(self, key: str) -> Optional[dict]:
        con = connect()
        try:
            r = con.execute("SELECT value FROM ai_cache WHERE cache_key = ?", (key,)).fetchone()
            return json.loads(r[0]) if r else None
        finally:
            con.close()

    def _cache_put(self, key, feature, model, pv, value: dict) -> None:
        con = connect()
        try:
            con.execute("INSERT OR REPLACE INTO ai_cache (cache_key, feature, model, prompt_version, value, created_at) VALUES (?,?,?,?,?,?)", (key, feature, model, pv, _canon(value), now_ms()))
        finally:
            con.close()

    def invalidate(self, feature: str) -> int:
        con = connect()
        try:
            return con.execute("DELETE FROM ai_cache WHERE feature = ?", (feature,)).rowcount
        finally:
            con.close()

    # ------------------------------------------------------------ main entry
    def run(self, *, feature: str, lang: str, cache_inputs: Any, system: str, user: str, schema_model: Type[BaseModel], tool_name: str,
            tool_description: str, user_id: Optional[str] = None, synthetic: bool = False, force_refresh: bool = False, cacheable: bool = True,
            post_validate: Optional[Callable[[BaseModel], None]] = None) -> AIResult:
        """post_validate runs BEFORE anything is cached; it must raise ValueError when the (schema-valid) output is semantically unusable."""
        if feature not in FEATURES and feature != "smoke":
            raise ValueError(f"unknown AI feature {feature}")
        cfg = self.cfg()
        pv = PROMPT_VERSIONS.get(feature, feature + "-v1")
        key = cache_key(feature, pv, cfg.model, lang, cache_inputs)
        if cacheable and not force_refresh:
            hit = self._cache_get(key)
            if hit is not None:
                try:
                    data = schema_model.model_validate(hit)
                    if post_validate:
                        post_validate(data)
                    self._log(feature, cfg.model, pv, "cache_hit", "hit", user_id=user_id, synthetic=synthetic)
                    return AIResult(data, "cache", {"model": cfg.model, "costUsd": 0.0, "inputTokens": 0, "outputTokens": 0, "latencyMs": 0})
                except (ValidationError, ValueError):
                    pass  # stale schema: treat as a miss
        if not cfg.enabled:
            self._log(feature, cfg.model, pv, "not_configured", "n/a", user_id=user_id, synthetic=synthetic)
            raise AIUnavailable("disabled")
        if not cfg.api_key_present and self._provider is None:
            self._log(feature, cfg.model, pv, "not_configured", "n/a", user_id=user_id, synthetic=synthetic)
            raise AIUnavailable("not_configured")
        with self._gate:                                  # identical concurrent requests share one lock → one live call
            lock = self._inflight.setdefault(key, threading.Lock())
            if self._sem is None:
                self._sem = threading.Semaphore(cfg.max_parallel)
        with lock:
            try:
                if cacheable and not force_refresh:      # a concurrent twin may have filled the cache while we waited
                    hit = self._cache_get(key)
                    if hit is not None:
                        try:
                            data = schema_model.model_validate(hit)
                            if post_validate:
                                post_validate(data)
                            self._log(feature, cfg.model, pv, "cache_hit", "hit", user_id=user_id, synthetic=synthetic)
                            return AIResult(data, "cache", {"model": cfg.model, "costUsd": 0.0, "inputTokens": 0, "outputTokens": 0, "latencyMs": 0})
                        except (ValidationError, ValueError):
                            pass
                max_out = MAX_OUTPUT_TOKENS.get(feature, 1000)
                worst = self._cost(cfg, int((len(system) + len(user)) / 2.5) + 400, max_out)   # pessimistic estimate, blocks before spending
                con = connect()
                try:
                    total, feat = self.spent(None, con), self.spent(feature, con)
                finally:
                    con.close()
                fb = cfg.feature_budget.get(feature, cfg.feature_budget["evaluation"])
                if total + worst > cfg.total_budget or feat + worst > fb:
                    self._log(feature, cfg.model, pv, "budget_blocked", "n/a", user_id=user_id, synthetic=synthetic)
                    raise AIUnavailable("budget")
                from .. import deploy                     # hosted-demo rate limits (all off unless configured)
                if not deploy.take_ai_call(user_id):
                    self._log(feature, cfg.model, pv, "rate_limited", "n/a", user_id=user_id, synthetic=synthetic)
                    raise AIUnavailable("demo_limit")
                provider = self._provider or AnthropicProvider(cfg)
                t0 = time.time()
                with self._sem:
                    try:
                        res = provider.complete(model=cfg.model, system=system, user=user, tool_name=tool_name, tool_description=tool_description,
                                                schema=schema_model.model_json_schema(), max_tokens=max_out, timeout=cfg.timeout_s)
                    except _Invalid as e:
                        lat = int((time.time() - t0) * 1000)
                        self._log(feature, cfg.model, pv, "invalid_response", "miss", e.i, e.o, lat, self._cost(cfg, e.i, e.o), user_id, synthetic)
                        self.last_detail = e.detail
                        logging.getLogger("careeridian.ai").warning("invalid_response feature=%s detail=%s", feature, e.detail)
                        raise AIUnavailable("invalid_response")
                    except AIUnavailable as e:
                        self._log(feature, cfg.model, pv, f"error:{e.kind}", "miss", latency=int((time.time() - t0) * 1000), user_id=user_id, synthetic=synthetic)
                        raise
                lat = int((time.time() - t0) * 1000)
                cost = self._cost(cfg, res.input_tokens, res.output_tokens)
                try:
                    data = schema_model.model_validate(res.data)
                    if post_validate:
                        post_validate(data)
                except (ValidationError, ValueError) as ve:
                    self._log(feature, cfg.model, pv, "invalid_response", "miss", res.input_tokens, res.output_tokens, lat, cost, user_id, synthetic)
                    # Owner diagnostics only: which field/rule failed. Never the model's text or any profile content.
                    self.last_detail = ("; ".join(f"{'.'.join(map(str, x['loc']))}:{x['type']}" for x in ve.errors()) if isinstance(ve, ValidationError) else f"rule:{ve}")[:300]
                    logging.getLogger("careeridian.ai").warning("invalid_response feature=%s detail=%s", feature, self.last_detail)
                    raise AIUnavailable("invalid_response")
                self._log(feature, cfg.model, pv, "ok", "miss", res.input_tokens, res.output_tokens, lat, cost, user_id, synthetic)
                if cacheable:
                    self._cache_put(key, feature, cfg.model, pv, data.model_dump())
                return AIResult(data, "live", {"model": cfg.model, "costUsd": round(cost, 6), "inputTokens": res.input_tokens, "outputTokens": res.output_tokens, "latencyMs": lat})
            finally:
                with self._gate:
                    if not lock.locked():
                        self._inflight.pop(key, None)


_service = AIService()


def get_service() -> AIService:
    return _service


def set_service(s: AIService) -> None:
    """Tests inject a service with a fake provider."""
    global _service
    _service = s

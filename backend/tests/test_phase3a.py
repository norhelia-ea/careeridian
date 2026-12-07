"""Phase 3A: AI service tests. ALL provider responses here are MOCKED; nothing in this file is a live AI result."""
import threading
import time

import pytest
from pydantic import BaseModel

from backend.ai.service import AIService, AIUnavailable, ProviderResult, _Invalid, set_service
from backend.tests.test_api import c, dbfile  # noqa: F401


class Out(BaseModel):
    answer: str


class Fake:
    def __init__(self, data=None, i=1000, o=100, exc=None, delay=0.0):
        self.calls, self.data, self.i, self.o, self.exc, self.delay = 0, data or {"answer": "hi"}, i, o, exc, delay

    def complete(self, **kw):
        self.calls += 1
        assert kw["model"] == "claude-sonnet-5-5" and kw["max_tokens"] <= 3600
        if self.delay:
            time.sleep(self.delay)
        if self.exc:
            raise self.exc
        return ProviderResult(self.data, self.i, self.o)


def svc(monkeypatch, fake, key=True):
    if key:
        monkeypatch.setenv("ANTHROPIC_API_KEY", "test-not-a-real-key")
    s = AIService(provider=fake)
    set_service(s)
    return s


def run(s, **kw):
    base = dict(feature="coach", lang="en", cache_inputs={"a": 1}, system="sys", user="usr", schema_model=Out, tool_name="t", tool_description="d")
    return s.run(**{**base, **kw})


def test_missing_key_is_not_configured_and_never_calls_provider(c, monkeypatch):
    f = Fake(); s = AIService(provider=None); set_service(s)
    with pytest.raises(AIUnavailable) as e:
        run(s)
    assert e.value.kind == "not_configured"
    st = c.get("/api/ai/status").json()
    assert st["configured"] is False and st["features"]["coach"]["reason"] == "not_configured"
    assert c.get("/api/health").json()["liveAI"] is False and f.calls == 0


def test_status_never_exposes_the_key(c, monkeypatch):
    monkeypatch.setenv("ANTHROPIC_API_KEY", "sk-ant-SECRET-VALUE")
    body = c.get("/api/ai/status").text + c.get("/api/health").text
    assert "SECRET" not in body and "sk-ant" not in body
    assert c.get("/api/ai/status").json()["model"] == "claude-sonnet-5-5"


def test_live_call_validates_logs_usage_and_cost(c, monkeypatch):
    f = Fake(i=2000, o=300); s = svc(monkeypatch, f)
    r = run(s)
    assert r.source == "live" and r.data.answer == "hi"
    assert r.usage["inputTokens"] == 2000 and r.usage["outputTokens"] == 300
    assert r.usage["costUsd"] == pytest.approx((2000 * 2 + 300 * 10) / 1e6)
    st = c.get("/api/ai/status").json()
    assert st["totalSpentUsd"] == pytest.approx(0.007, abs=1e-6)


def test_cache_hit_costs_nothing_and_skips_provider(c, monkeypatch):
    f = Fake(); s = svc(monkeypatch, f)
    run(s); r2 = run(s)
    assert r2.source == "cache" and f.calls == 1 and r2.usage["costUsd"] == 0
    run(s, cache_inputs={"a": 2}); assert f.calls == 2                      # different inputs -> new call
    run(s, lang="es"); assert f.calls == 3                                  # language is part of the key
    run(s, force_refresh=True); assert f.calls == 4                         # explicit refresh bypasses cache


def test_model_change_invalidates_cache(c, monkeypatch):
    f = Fake(); s = svc(monkeypatch, f); run(s)
    monkeypatch.setenv("CAREERIDIAN_AI_MODEL", "claude-haiku-5-5")
    f2 = Fake.__new__(Fake); Fake.__init__(f2)
    f2.complete = lambda **kw: (setattr(f2, "calls", f2.calls + 1), ProviderResult({"answer": "x"}, 10, 10))[1]
    s2 = AIService(provider=f2); set_service(s2); run(s2); assert f2.calls == 1


def test_concurrent_identical_requests_make_one_call(c, monkeypatch):
    f = Fake(delay=0.4); s = svc(monkeypatch, f); out = []
    ts = [threading.Thread(target=lambda: out.append(run(s).source)) for _ in range(5)]
    [t.start() for t in ts]; [t.join() for t in ts]
    assert f.calls == 1 and sorted(out) == ["cache"] * 4 + ["live"]


@pytest.mark.parametrize("kind", ["auth", "credits", "rate_limit", "timeout", "network", "provider"])
def test_provider_failures_become_stable_unavailable_codes(c, monkeypatch, kind):
    s = svc(monkeypatch, Fake(exc=AIUnavailable(kind)))
    with pytest.raises(AIUnavailable) as e:
        run(s)
    assert e.value.kind == kind
    assert c.get("/api/ai/status").json()["totalSpentUsd"] == 0


def test_invalid_structured_response_is_rejected_but_cost_is_recorded(c, monkeypatch):
    s = svc(monkeypatch, Fake(data={"wrong": 1}))
    with pytest.raises(AIUnavailable) as e:
        run(s)
    assert e.value.kind == "invalid_response" and c.get("/api/ai/status").json()["totalSpentUsd"] > 0
    s2 = svc(monkeypatch, Fake(exc=_Invalid(50, 5)))
    with pytest.raises(AIUnavailable) as e2:
        run(s2, cache_inputs={"b": 1})
    assert e2.value.kind == "invalid_response"


def test_budget_blocks_before_spending(c, monkeypatch):
    monkeypatch.setenv("CAREERIDIAN_AI_BUDGET_TOTAL_USD", "0.004")
    f = Fake(); s = svc(monkeypatch, f)
    with pytest.raises(AIUnavailable) as e:
        run(s)
    assert e.value.kind == "budget" and f.calls == 0


def test_total_cap_can_never_exceed_five_dollars(monkeypatch):
    monkeypatch.setenv("CAREERIDIAN_AI_BUDGET_TOTAL_USD", "50")
    from backend.ai.config import get_config
    assert get_config().total_budget == 5.0


def test_ledger_stores_metadata_only(c, monkeypatch):
    s = svc(monkeypatch, Fake()); run(s, system="SECRET-SYSTEM", user="PRIVATE RESUME TEXT")
    import sqlite3, os
    con = sqlite3.connect(os.environ["CIRCL_DB"])
    dump = " ".join(str(r) for t in ("ai_usage", "ai_cache") for r in con.execute(f"select * from {t}"))
    assert "PRIVATE" not in dump and "SECRET" not in dump


def test_disabled_flag(c, monkeypatch):
    monkeypatch.setenv("CAREERIDIAN_AI_ENABLED", "0")
    s = svc(monkeypatch, Fake())
    with pytest.raises(AIUnavailable) as e:
        run(s)
    assert e.value.kind == "disabled"


def test_dotenv_never_overrides_existing_env(tmp_path, monkeypatch):
    from backend.ai.config import load_dotenv
    p = tmp_path / ".env"; p.write_text("ANTHROPIC_API_KEY=from-file\nCAREERIDIAN_AI_MODEL=m-from-file\n")
    monkeypatch.setenv("CAREERIDIAN_LOAD_DOTENV", "1"); monkeypatch.setenv("ANTHROPIC_API_KEY", "from-shell"); monkeypatch.delenv("CAREERIDIAN_AI_MODEL", raising=False)
    load_dotenv(p)
    import os
    assert os.environ["ANTHROPIC_API_KEY"] == "from-shell" and os.environ["CAREERIDIAN_AI_MODEL"] == "m-from-file"
    monkeypatch.delenv("CAREERIDIAN_AI_MODEL", raising=False)


def test_env_is_gitignored_and_example_has_no_secret():
    from pathlib import Path
    root = Path(__file__).resolve().parents[2]
    assert ".env" in (root / ".gitignore").read_text().splitlines()
    ex = (root / ".env.example").read_text()
    assert "ANTHROPIC_API_KEY=\n" in ex and "sk-ant" not in ex

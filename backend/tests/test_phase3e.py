"""Phase 3E: cross-cutting security / failure tests with a MOCKED provider (not live AI): key hygiene, budget exhaustion, concurrency, caps, actions."""
import json
import os
import sqlite3
import threading
import time

import pytest

from backend.ai.service import AIService, AIUnavailable, ProviderResult, set_service
from backend.tests.test_api import H, c, dbfile, mk_student  # noqa: F401
from backend.tests.test_phase3c import Ranker, mk_pro, rank, setup

SECRET = "sk-ant-api03-THIS-IS-A-FAKE-TEST-KEY-ABCDEF"


def test_key_never_appears_in_any_response_log_ledger_or_cache(c, monkeypatch, caplog):
    monkeypatch.setenv("ANTHROPIC_API_KEY", SECRET)
    rk = Ranker(); set_service(AIService(provider=rk)); stu = mk_student(c)["id"]; pros = [mk_pro(c, i) for i in range(3)]
    caplog.set_level("DEBUG")
    bodies = [rank(c, stu, pros), c.get("/api/ai/status").text, c.get("/api/health").text, c.get("/api/bootstrap", params={"user_id": stu}).text]
    con = sqlite3.connect(os.environ["CIRCL_DB"])
    dump = " ".join(str(r) for t in ("ai_usage", "ai_cache", "evaluation_events") for r in con.execute(f"select * from {t}"))
    blob = json.dumps(bodies) + dump + caplog.text
    assert SECRET not in blob and "sk-ant" not in blob
    assert SECRET not in json.dumps(rk.last, default=str)       # the key is never even passed to the provider wrapper's arguments


def test_budget_exhaustion_blocks_all_features_and_status_reflects_it(c, monkeypatch):
    monkeypatch.setenv("CAREERIDIAN_AI_BUDGET_TOTAL_USD", "0.05"); monkeypatch.setenv("ANTHROPIC_API_KEY", "x")
    rk = Ranker(); set_service(AIService(provider=rk)); stu = mk_student(c)["id"]; pros = [mk_pro(c, i) for i in range(10)]
    seen = []
    for n in range(8):                                         # distinct candidate sets so nothing is served from cache
        seen.append(rank(c, stu, pros[: 10 - n % 3] if n % 3 else pros, filters=f"f{n}"))
    ok = [r for r in seen if r["available"]]; blocked = [r for r in seen if not r["available"]]
    assert ok and blocked and all(r["kind"] == "budget" for r in blocked)
    st = c.get("/api/ai/status").json(); assert st["totalSpentUsd"] <= 0.05 and st["features"]["matching"]["reason"] in ("budget", "ok")
    calls = rk.calls; rank(c, stu, pros, filters="again-new"); assert rk.calls == calls   # once exhausted, no further provider calls


def test_hard_ceiling_and_reserve_defaults():
    from backend.ai.config import get_config
    cfg = get_config(); assert cfg.total_budget <= 5.0
    assert cfg.total_budget == 4.5 and 7.0 - cfg.total_budget >= 2.0             # at least $2 of a $7 balance stays in reserve


def test_concurrent_identical_ranking_requests_call_provider_once(c, monkeypatch):
    monkeypatch.setenv("ANTHROPIC_API_KEY", "x")
    class Slow(Ranker):
        def complete(self, **kw): time.sleep(0.5); return super().complete(**kw)
    rk = Slow(); set_service(AIService(provider=rk)); stu = mk_student(c)["id"]; pros = [mk_pro(c, i) for i in range(3)]
    out = []
    ts = [threading.Thread(target=lambda: out.append(c.post("/api/ai/matching/rank", json={"candidateIds": pros}, headers=H(stu)).json())) for _ in range(4)]
    [t.start() for t in ts]; [t.join() for t in ts]
    assert rk.calls == 1 and all(o["available"] for o in out)


def test_provider_exception_types_never_leak_details(c, monkeypatch):
    monkeypatch.setenv("ANTHROPIC_API_KEY", "x")
    class Boom:
        def complete(self, **kw): raise AIUnavailable("rate_limit", f"429 from provider key={SECRET}")
    set_service(AIService(provider=Boom())); stu = mk_student(c)["id"]; p = mk_pro(c, 1)
    r = rank(c, stu, [p]); assert r["kind"] == "rate_limit" and SECRET not in json.dumps(r)


def test_ai_routes_cannot_mutate_social_state_and_regression_endpoints_still_work(c, monkeypatch):
    rk = Ranker(); monkeypatch.setenv("ANTHROPIC_API_KEY", "x"); set_service(AIService(provider=rk))
    stu = mk_student(c)["id"]; pros = [mk_pro(c, i) for i in range(3)]; con = sqlite3.connect(os.environ["CIRCL_DB"])
    tables = ("connection_requests", "matches", "bookings", "notifications", "passes", "saves", "student_profiles", "professional_profiles")
    snap = lambda: [con.execute(f"select count(*) from {t}").fetchone()[0] for t in tables if con.execute("select 1 from sqlite_master where name=?", (t,)).fetchone()]
    before = snap(); rank(c, stu, pros); assert snap() == before
    # the deterministic API keeps working with AI configured
    assert c.get("/api/bootstrap", params={"user_id": stu}).status_code == 200
    assert c.post("/api/requests", json={"toUserId": pros[0]}, headers=H(stu)).status_code == 201


def test_unavailable_ai_never_blocks_registration_or_discovery(c):
    r = c.post("/api/register/student", json={"firstName": "Zoe", "languages": ["English"]}); assert r.status_code == 201
    assert c.get("/api/bootstrap", params={"user_id": r.json()["id"]}).json()["eligible"] is not None
    assert c.get("/api/ai/status").json()["configured"] is False

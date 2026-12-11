"""Hosted-demo protection (backend/deploy.py): server-side access control and live-AI rate limits. Provider output is MOCKED."""
import base64

import pytest

from backend import deploy
from backend.ai.service import AIService, set_service
from backend.tests.test_api import H, c, dbfile  # noqa: F401
from backend.tests.test_phase3d import Coach, gen, match

PW = "correct-horse-battery"


def basic(user, pw):
    return {"Authorization": "Basic " + base64.b64encode(f"{user}:{pw}".encode()).decode()}


@pytest.fixture(autouse=True)
def _clean(monkeypatch):
    monkeypatch.setenv("CAREERIDIAN_AUTH_FAIL_DELAY_S", "0")                        # no waiting in tests unless a test asks for it
    for k in ("CAREERIDIAN_ACCESS_PASSWORD", "CAREERIDIAN_ACCESS_USER", "CAREERIDIAN_REQUIRE_AUTH", "CAREERIDIAN_AUTH_FAIL_QUEUE", "CAREERIDIAN_DEMO_MAINTENANCE",
              "CAREERIDIAN_AI_RATE_PER_CLIENT_HOUR", "CAREERIDIAN_AI_RATE_GLOBAL_HOUR", "CAREERIDIAN_AI_RATE_GLOBAL_DAY"):
        monkeypatch.delenv(k, raising=False)
    deploy.reset_limits()
    yield
    deploy.reset_limits()


def test_off_by_default_local_workflow_unchanged(c):
    assert c.get("/api/identities").status_code == 200


def test_required_without_password_fails_closed(c, monkeypatch):
    monkeypatch.setenv("CAREERIDIAN_REQUIRE_AUTH", "1")
    assert c.get("/api/identities").status_code == 503
    monkeypatch.setenv("CAREERIDIAN_ACCESS_PASSWORD", "short")                      # under 12 characters: still closed
    assert c.get("/api/identities", headers=basic("demo", "short")).status_code == 503
    assert c.get("/api/health").status_code == 200                                  # Render health check stays reachable


def test_basic_auth(c, monkeypatch):
    monkeypatch.setenv("CAREERIDIAN_REQUIRE_AUTH", "1"); monkeypatch.setenv("CAREERIDIAN_ACCESS_PASSWORD", PW)
    r = c.get("/api/identities")
    assert r.status_code == 401 and r.headers["www-authenticate"].startswith("Basic")
    assert c.get("/api/identities", headers=basic("demo", "wrong-password-xx")).status_code == 401
    assert c.get("/api/identities", headers=basic("other", PW)).status_code == 401
    assert c.get("/api/identities", headers={"Authorization": "Basic !!notbase64"}).status_code == 401
    assert c.get("/api/identities", headers=basic("demo", PW)).status_code == 200
    assert c.get("/api/health").json()["ok"] is True


def test_failed_attempts_are_slowed_globally_without_lockout(c, monkeypatch):
    import time
    monkeypatch.setenv("CAREERIDIAN_ACCESS_PASSWORD", PW); monkeypatch.setenv("CAREERIDIAN_AUTH_FAIL_DELAY_S", "0.3")
    t0 = time.monotonic()
    for _ in range(3):
        assert c.get("/api/identities", headers=basic("demo", "nope-nope-nope")).status_code == 401
    assert time.monotonic() - t0 >= 0.85                                            # each wrong password waited its turn
    t0 = time.monotonic()
    assert c.get("/api/identities", headers=basic("demo", PW)).status_code == 200   # the right password is never delayed or locked out
    assert c.get("/api/identities").status_code == 401                              # first visit (no credentials) is answered at once
    assert time.monotonic() - t0 < 0.25


def test_forged_forwarded_for_is_ignored(c, monkeypatch):
    monkeypatch.setenv("ANTHROPIC_API_KEY", "x"); monkeypatch.setenv("CAREERIDIAN_AI_RATE_PER_CLIENT_HOUR", "1")
    k = Coach(); set_service(AIService(provider=k)); stu, pro, mid = match(c)
    assert gen(c, stu, mid)["label"] == "live_ai"
    r = c.post("/api/ai/coach/generate", json={"matchId": mid, "lang": "en"}, headers={**H(pro), "X-Forwarded-For": "203.0.113.9"}).json()
    assert r["kind"] == "demo_limit" and k.calls == 1                              # a made-up client address does not buy a new quota


def test_destructive_demo_maintenance_can_be_disabled(c, monkeypatch):
    import backend.app as A
    from backend.tests.test_api import mk_student
    uid = mk_student(c)["id"]
    monkeypatch.setattr(A, "DEMO_MAINTENANCE", False)
    assert c.post("/api/demo/reset-activity", json={"confirm": True}).status_code == 403
    assert c.post("/api/demo/delete-registered", json={"confirm": True}).status_code == 403
    assert c.get("/api/bootstrap", params={"user_id": uid}).json()["demoMaintenance"] is False
    assert any(i["id"] == uid for i in c.get("/api/identities").json())             # nothing was deleted
    monkeypatch.setattr(A, "DEMO_MAINTENANCE", True)                                # local default: still available
    assert c.post("/api/demo/reset-activity", json={"confirm": True}).status_code == 200


def test_ai_rate_limit_falls_back_and_cache_stays_free(c, monkeypatch):
    monkeypatch.setenv("ANTHROPIC_API_KEY", "x"); monkeypatch.setenv("CAREERIDIAN_AI_RATE_PER_CLIENT_HOUR", "1")
    k = Coach(); set_service(AIService(provider=k)); stu, pro, mid = match(c)
    assert gen(c, stu, mid)["label"] == "live_ai"
    assert gen(c, stu, mid)["label"] == "cached_ai"                                 # cache hits do not count
    r = gen(c, pro, mid)                                                            # a new live call: over the limit
    assert r["available"] is False and r["kind"] == "demo_limit" and r["label"] == "rule_based_fallback" and k.calls == 1


def test_ai_global_limit(c, monkeypatch):
    monkeypatch.setenv("ANTHROPIC_API_KEY", "x"); monkeypatch.setenv("CAREERIDIAN_AI_RATE_GLOBAL_DAY", "1")
    k = Coach(); set_service(AIService(provider=k)); stu, pro, mid = match(c)
    assert gen(c, stu, mid)["available"] and gen(c, pro, mid)["kind"] == "demo_limit" and k.calls == 1

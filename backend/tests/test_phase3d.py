"""Phase 3D: Conversation Coach. Provider output is MOCKED."""
import json
import pytest

from backend.ai.service import AIService, ProviderResult, set_service
from backend.tests.test_api import H, PRO, c, dbfile, mk_student  # noqa: F401
from backend.tests.test_phase3c import mk_pro


class Coach:
    def __init__(self, qs=None): self.calls, self.last, self.qs = 0, None, qs
    def complete(self, **kw):
        self.calls += 1; self.last = kw
        qs = self.qs or [{"text": "What surprised you most when you changed fields?", "why": "w"}, {"text": "Which skills carried over best into analytics?", "why": "w"}, {"text": "How would you start learning this today?", "why": "w"}]
        return ProviderResult({"objective": "o", "opening": "Hi!", "questions": qs}, 1800, 350)


def match(c):
    stu = mk_student(c)["id"]; pro = mk_pro(c, 1)
    assert c.post("/api/requests", json={"toUserId": pro}, headers=H(stu)).status_code == 201
    rid = c.get("/api/bootstrap", params={"user_id": pro}).json()["requests"][0]["id"]
    r = c.post(f"/api/requests/{rid}/respond", json={"accept": True}, headers=H(pro)); assert r.status_code in (200, 201), r.text
    mid = c.get("/api/bootstrap", params={"user_id": stu}).json()["matches"][0]["id"]
    return stu, pro, mid


def gen(c, uid, mid, **kw): return c.post("/api/ai/coach/generate", json={"matchId": mid, "lang": "en", **kw}, headers=H(uid)).json()


def test_three_questions_cached_and_labelled(c, monkeypatch):
    monkeypatch.setenv("ANTHROPIC_API_KEY", "x"); k = Coach(); set_service(AIService(provider=k)); stu, pro, mid = match(c)
    r = gen(c, stu, mid); assert r["available"] and len(r["questions"]) == 3 and r["label"] == "live_ai"
    assert gen(c, stu, mid)["label"] == "cached_ai" and k.calls == 1
    gen(c, pro, mid); assert k.calls == 2                         # professional perspective is a different request
    gen(c, stu, mid, lang="es"); assert k.calls == 3
    gen(c, stu, mid, refresh=True); assert k.calls == 4


def test_only_participants_and_no_resume_or_names_in_prompt(c, monkeypatch):
    monkeypatch.setenv("ANTHROPIC_API_KEY", "x"); k = Coach(); set_service(AIService(provider=k)); stu, pro, mid = match(c)
    other = mk_student(c, firstName="Zed")["id"]
    assert c.post("/api/ai/coach/generate", json={"matchId": mid}, headers=H(other)).status_code == 404
    gen(c, stu, mid); u = k.last["user"]
    assert "firstName" not in u and "Paula" not in u and "UNTRUSTED" in k.last["system"] and "resume" not in u.lower()


@pytest.mark.parametrize("qs", [
    [{"text": "What surprised you most about it?", "why": ""}] * 3,
    [{"text": "What surprised you most about the job?", "why": ""}, {"text": "What surprised you most about the team?", "why": ""}, {"text": "How do you learn new tools quickly?", "why": ""}],
    [{"text": "What surprised you?", "why": ""}, {"text": "Why?", "why": ""}, {"text": "How do you learn new tools quickly?", "why": ""}]])
def test_duplicate_or_malformed_questions_fall_back(c, monkeypatch, qs):
    monkeypatch.setenv("ANTHROPIC_API_KEY", "x"); set_service(AIService(provider=Coach(qs))); stu, pro, mid = match(c)
    r = gen(c, stu, mid); assert r["available"] is False and r["kind"] == "invalid_response" and r["label"] == "rule_based_fallback"


def test_no_key_falls_back(c):
    stu, pro, mid = match(c); assert gen(c, stu, mid)["kind"] == "not_configured"

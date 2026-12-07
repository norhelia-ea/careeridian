"""Phase 3B: Smart Profile Builder backend. Resumes are SYNTHETIC. Provider responses are MOCKED (no live AI)."""
import io
import os
import sqlite3
from datetime import date

import pytest

from backend.ai import resume as rs
from backend.ai.profile import Job, years_of_experience
from backend.ai.service import AIService, AIUnavailable, ProviderResult, set_service
from backend.tests.synthetic_resumes import SCENARIOS, blank_pdf, make_docx, make_pdf
from backend.tests.test_api import c, dbfile  # noqa: F401

DRAFT = {"facts": {"currentRole": "Senior Risk Manager", "currentOrg": "Northbridge Capital", "jobs": [{"title": "a", "org": "b", "start": "2012", "end": "2016"}, {"title": "c", "org": "d", "start": "2016", "end": "present"}],
                   "education": [{"school": "Fictional State University", "program": "MBA"}], "skills": ["Python"], "languages": ["English", "Spanish"]},
         "inferred": {"industry": "Financial services", "functionalArea": "Risk management", "seniority": "senior"},
         "suggestions": {"specialties": ["Risk Management"], "bio": "I work in risk.", "learn": ["Generative AI"], "helpWith": ["Career paths in risk"]},
         "missing": ["availability"], "ambiguous": [], "excerpts": []}


class Spy:
    def __init__(self, data=DRAFT): self.calls, self.data, self.last = 0, data, None
    def complete(self, **kw):
        self.calls += 1; self.last = kw; return ProviderResult(self.data, 3000, 700)


def up(c, data, name="r.pdf", consent="yes"):
    return c.post("/api/ai/resume/upload", files={"file": (name, io.BytesIO(data))}, data={"consent": consent})


def with_ai(monkeypatch, spy):
    monkeypatch.setenv("ANTHROPIC_API_KEY", "test-not-real"); set_service(AIService(provider=spy))


@pytest.mark.parametrize("name", list(SCENARIOS))
@pytest.mark.parametrize("fmt", ["pdf", "docx"])
def test_synthetic_files_parse_and_contact_data_is_redacted(c, name, fmt):
    lines = SCENARIOS[name][1]
    r = up(c, (make_pdf if fmt == "pdf" else make_docx)(lines), f"x.{fmt}")
    assert r.status_code in (200, 400)
    assert r.status_code == 200
    if True:
        j = r.json(); assert j["fileType"] == fmt and "text" not in j
        text = rs.get(j["resumeId"]).text
        for leak in ("@example.test", "555-0", "Imaginary Street", "X1234567", "123-45-6789", "linkedin.com", "github.com", "mail.example"):
            assert leak not in text, leak
        assert name == "ambiguous_dates" or any(y in text for y in ("2016", "2019", "2020", "2023", "2018", "2026"))   # employment/education dates are kept


def test_dates_survive_redaction():
    t, n = rs.redact("Analyst 2016 - 2020 and 2021-Present. Call +1 (202) 555-0147.")
    assert "2016 - 2020" in t and "2021-Present" in t and "[phone removed]" in t and n["phone"] == 1


@pytest.mark.parametrize("data,code", [(b"", "empty"), (b"hello world not a pdf", "unsupported_type"), (b"%PDF-1.4 garbage", "corrupt"), (b"PK\x03\x04bad", "unsupported_type"),
                                         (blank_pdf(), "no_text"), (b"%PDF-" + b"0" * (5 * 1024 * 1024 + 10), "too_large")])
def test_unreadable_files_return_clear_codes(c, data, code):
    r = up(c, data)
    assert r.status_code == 400 and r.json()["detail"]["code"] == code


def test_extension_is_not_trusted(c):
    r = up(c, b"MZ\x90\x00 fake exe", "resume.pdf"); assert r.json()["detail"]["code"] == "unsupported_type"


def test_consent_is_required_for_upload_and_for_ai(c, monkeypatch):
    assert up(c, make_pdf(SCENARIOS["finance_pro"][1]), consent="").json()["detail"]["code"] == "consent_required"
    spy = Spy(); with_ai(monkeypatch, spy)
    rid = up(c, make_pdf(SCENARIOS["finance_pro"][1])).json()["resumeId"]
    r = c.post("/api/ai/profile/suggest", json={"resumeId": rid, "role": "professional", "consent": False})
    assert r.status_code == 400 and spy.calls == 0


def test_suggest_single_call_cached_and_labelled(c, monkeypatch):
    spy = Spy(); with_ai(monkeypatch, spy)
    rid = up(c, make_pdf(SCENARIOS["finance_pro"][1])).json()["resumeId"]
    body = {"resumeId": rid, "role": "professional", "intents": ["Share experience"], "lang": "en", "consent": True}
    a = c.post("/api/ai/profile/suggest", json=body).json()
    assert a["available"] and a["label"] == "live_ai" and a["computed"]["backgroundField"] == "Finance" and spy.calls == 1
    b = c.post("/api/ai/profile/suggest", json=body).json()
    assert b["label"] == "cached_ai" and spy.calls == 1                        # unchanged inputs: no second call
    rid2 = up(c, make_pdf(SCENARIOS["finance_pro"][1])).json()["resumeId"]       # same content re-uploaded: still cached
    assert c.post("/api/ai/profile/suggest", json={**body, "resumeId": rid2}).json()["label"] == "cached_ai" and spy.calls == 1
    c.post("/api/ai/profile/suggest", json={**body, "intents": ["Expand network"]}); assert spy.calls == 2   # intent changed substantially
    c.post("/api/ai/profile/suggest", json={**body, "refresh": True}); assert spy.calls == 3                  # explicit refresh only


def test_prompt_treats_resume_as_data_and_injection_cannot_change_output_shape(c, monkeypatch):
    spy = Spy(); with_ai(monkeypatch, spy)
    rid = up(c, make_docx(SCENARIOS["malicious"][1]), "m.docx").json()["resumeId"]
    r = c.post("/api/ai/profile/suggest", json={"resumeId": rid, "role": "student", "consent": True}).json()
    assert "UNTRUSTED DATA" in spy.last["system"] and "<resume_text>" in spy.last["user"] and "</resume_text>" in spy.last["user"]
    assert set(r["draft"]) == {"facts", "inferred", "suggestions", "missing", "ambiguous", "excerpts"}
    assert "user_id" not in spy.last["user"] and "@example" not in spy.last["user"]


def test_malformed_or_extra_output_falls_back_without_breaking(c, monkeypatch):
    spy = Spy({"facts": "not-an-object"}); with_ai(monkeypatch, spy)
    rid = up(c, make_pdf(SCENARIOS["finance_pro"][1])).json()["resumeId"]
    r = c.post("/api/ai/profile/suggest", json={"resumeId": rid, "role": "professional", "consent": True}).json()
    assert r["available"] is False and r["kind"] == "invalid_response" and r["label"] == "rule_based_fallback"


def test_no_key_returns_fallback_not_error(c):
    rid = up(c, make_pdf(SCENARIOS["finance_pro"][1])).json()["resumeId"]
    r = c.post("/api/ai/profile/suggest", json={"resumeId": rid, "role": "professional", "consent": True})
    assert r.status_code == 200 and r.json()["kind"] == "not_configured"


def test_expired_or_unknown_resume_id(c):
    r = c.post("/api/ai/profile/suggest", json={"resumeId": "rs_nope", "role": "student", "consent": True}); assert r.status_code == 410


def test_files_and_text_are_never_persisted(c, monkeypatch):
    spy = Spy(); with_ai(monkeypatch, spy)
    rid = up(c, make_pdf(SCENARIOS["finance_pro"][1])).json()["resumeId"]
    c.post("/api/ai/profile/suggest", json={"resumeId": rid, "role": "professional", "consent": True})
    con = sqlite3.connect(os.environ["CIRCL_DB"]); dump = " ".join(str(r) for t in ("ai_usage", "ai_cache") for r in con.execute(f"select * from {t}"))
    assert "Risk Analyst" not in dump and "Harbor" not in dump          # resume text never stored (only the model's structured draft is cached)
    c.delete(f"/api/ai/resume/{rid}"); assert c.post("/api/ai/profile/suggest", json={"resumeId": rid, "role": "professional", "consent": True}).status_code == 410


def test_years_without_double_counting_and_ambiguous_dates():
    J = lambda s, e: Job(start=s, end=e)
    r = years_of_experience([J("2012", "2016"), J("2014", "2018"), J("2020-01", "present"), J(None, None), J("2019", "2015")], date(2026, 12, 6))
    assert r["jobsCounted"] == 3 and r["jobsSkipped"] == 2 and r["years"] == 13 and r["months"] == 156 and r["approximate"]   # mid-2012..mid-2018 (72m, overlap once) + 2020-01..2026-12 (84m)


def test_onboarding_events_whitelist_blocks_resume_content(c):
    r = c.post("/api/onboarding/events", json={"type": "resume_extraction_succeeded", "payload": {"attempt": "abc123", "source": "live", "resumeText": "SECRET", "accepted": 3}})
    assert r.status_code == 201
    con = sqlite3.connect(os.environ["CIRCL_DB"]); rows = " ".join(str(x) for x in con.execute("select * from evaluation_events"))
    assert "SECRET" not in rows


def test_year_only_ranges_use_year_difference_not_inclusive_span():
    # Found in the live evaluation: "2019 - 2024" was counted as 6 years. Convention: 5.
    J = lambda s, e: Job(start=s, end=e)
    for s, e, want in [("2019", "2024", 5), ("2020", "2024", 4), ("2018", "2025", 7), ("2014", "2026", 12)]:
        assert years_of_experience([J(s, e)], date(2026, 12, 6))["years"] == want
    assert years_of_experience([J("2012", "2016"), J("2016", "present")], date(2026, 12, 6))["years"] == 14
    assert years_of_experience([J("2023-06", "2023-08")], date(2026, 12, 6))["months"] == 3
    assert years_of_experience([J("2020-01", "2024-12")], date(2026, 12, 6))["approximate"] is False

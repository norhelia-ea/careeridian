"""Phase 3.1 regression tests: resume -> profile data flow. Resumes are SYNTHETIC; provider responses are MOCKED (no live AI)."""
import copy
import io
import sqlite3
from datetime import date

from backend.ai import matching as mt
from backend.ai.profile import Job, ProfileDraft, date_status, fallback_background, is_student_title, reconcile
from backend.ai_routes import split_interests
from backend.ai.service import AIService, ProviderResult, set_service
from backend.tests.synthetic_resumes import SCENARIOS, make_pdf
from backend.tests.test_api import c, dbfile  # noqa: F401

TODAY = date(2026, 12, 7)
DRAFT = {"facts": {"currentRole": "Student, M.S. in Business Analytics (STEM)", "currentOrg": "Fictional State University",
                   "jobs": [{"title": "Student", "org": "Fictional State University", "start": "2025", "end": "present"},
                            {"title": "Senior Regulatory Analyst", "org": "Imaginary Securities Authority", "start": "2016", "end": "2023"}],
                   "education": [{"school": "Fictional State University", "program": "M.S. in Business Analytics", "end": "2026-12", "status": "completed"}],
                   "skills": ["SQL", "Power BI"], "languages": ["English", "Spanish"]},
         "inferred": {"industry": "Financial regulation", "functionalArea": "Regulatory data and reporting", "seniority": "senior"},
         "suggestions": {"specialties": ["Data quality"], "interests": ["Business Intelligence", "Regulatory analytics", "Marketing"], "bio": "", "professionalSummary": "",
                         "learn": ["How U.S. employers hire analytics talent"], "networkingObjectives": ["Understand the U.S. job market for analytics", "Understand the U.S. job market"],
                         "peopleToMeet": ["Analytics leaders in fintech"]},
         "missing": ["work authorization", "availability"], "ambiguous": ["A 2025 project date may be in the future", "Two dates are unreadable in the education section"], "excerpts": []}


class Spy:
    def __init__(self, data=DRAFT): self.calls, self.data = 0, data
    def complete(self, **kw): self.calls += 1; return ProviderResult(self.data, 3000, 700)


def _suggest(c, monkeypatch, data=DRAFT, role="student"):
    monkeypatch.setenv("ANTHROPIC_API_KEY", "test-not-real"); set_service(AIService(provider=Spy(data)))
    up = c.post("/api/ai/resume/upload", files={"file": ("r.pdf", io.BytesIO(make_pdf(SCENARIOS["finance_pro"][1])))}, data={"consent": "yes"}).json()
    return c.post("/api/ai/profile/suggest", json={"resumeId": up["resumeId"], "role": role, "firstName": "Test", "intents": ["Explore a career transition"], "target": "Analytics", "lang": "en", "consent": True}).json()


def test_student_status_is_not_employment_or_current_role(c, monkeypatch):
    r = _suggest(c, monkeypatch)
    assert r["available"] and r["draft"]["facts"]["currentRole"] == "" and r["draft"]["facts"]["currentOrg"] == ""
    assert [j["title"] for j in r["draft"]["facts"]["jobs"]] == ["Senior Regulatory Analyst"]
    assert r["computed"]["years"] == 7 and r["computed"]["approximate"] is True      # 2016 -> 2023 only; the student status adds nothing


def test_professional_summary_is_built_from_jobs_when_model_gives_none(c, monkeypatch):
    r = _suggest(c, monkeypatch)
    s = r["draft"]["suggestions"]["professionalSummary"]
    assert "Senior Regulatory Analyst" in s and "7 years" in s and "Student" not in s


def test_past_dates_are_not_called_future_and_admin_items_are_dropped(c, monkeypatch):
    r = _suggest(c, monkeypatch)
    assert not any("future" in a.lower() for a in r["draft"]["ambiguous"])
    assert any("unreadable" in a for a in r["draft"]["ambiguous"])                 # a real ambiguity stays
    assert not any("authorization" in m.lower() for m in r["draft"]["missing"]) and "availability" in r["draft"]["missing"]


def test_cached_object_is_not_mutated_by_reconcile(c, monkeypatch):
    a = _suggest(c, monkeypatch)
    b = _suggest(c, monkeypatch)   # second call: cached draft must give the same reconciled result, not a double-edited one
    assert a["draft"]["facts"]["jobs"] == b["draft"]["facts"]["jobs"] and b["label"] in ("cached_ai", "live_ai")


def test_interests_map_to_closed_categories_and_custom_wording_is_kept():
    mapped, custom = split_interests(["Business Intelligence", "Regulatory analytics", "Marketing", "Quantum gardening"])
    assert "Business Intelligence" in mapped and "Marketing" in mapped
    assert "Regulatory analytics" in custom and "Quantum gardening" in custom        # nothing silently dropped


def test_date_status_and_student_title_edge_cases():
    assert date_status("2025", TODAY) == "past" and date_status("2026", TODAY) == "current" and date_status("2027", TODAY) == "future"
    assert date_status("2026-12", TODAY) == "current" and date_status("2026-06", TODAY) == "past" and date_status("2027-05", TODAY) == "future"
    assert date_status("present") == "current" and date_status(None) == "unknown" and date_status("Spring") == "unknown"
    assert is_student_title("Graduate Student") and is_student_title("Estudiante de maestría") and not is_student_title("Student Assistant") and not is_student_title("Risk Analyst")


def test_expected_graduation_is_not_marked_completed():
    from backend.ai.profile import Edu
    d = ProfileDraft(); d.facts.education = [Edu(school="S", program="P", end="2027-05", status="completed")]
    reconcile(d, TODAY); assert d.facts.education[0].status == "expected"


def test_fallback_background_uses_only_stated_jobs():
    assert fallback_background([], 0) == ""
    s = fallback_background([Job(title="Analyst", org="Org", start="2016", end="2023")], 7)
    assert s.startswith("About 7 years") and "Analyst @ Org (2016-2023)" in s


def _student(**kw):
    b = {"firstName": "Ana", "languages": ["English"], "level": "Master's", "fieldOfStudy": "Business Analytics"}; b.update(kw); return b


def test_people_to_meet_persists_updates_and_reaches_matching(c):
    r = c.post("/api/register/student", json=_student(peopleToMeet=["Analytics leaders in fintech", "Hiring managers for analytics roles"], background="Seven years in regulation"))
    assert r.status_code == 201 and r.json()["peopleToMeet"] == ["Analytics leaders in fintech", "Hiring managers for analytics roles"]
    uid = r.json()["id"]
    assert c.put("/api/profile", json={"peopleToMeet": ["University alumni in analytics"]}, headers={"X-User-Id": uid}).status_code == 200
    me = [s for s in c.get(f"/api/bootstrap?user_id={uid}").json()["students"] if s["id"] == uid][0]
    assert me["peopleToMeet"] == ["University alumni in analytics"] and me["background"] == "Seven years in regulation"   # partial update kept the rest
    assert "peopleToMeet" in mt.compact({**me, "role": "student"})


def test_partial_update_does_not_overwrite_other_fields(c):
    uid = c.post("/api/register/student", json=_student(background="B", specialties=["Data quality"], learnTopics=["How U.S. employers hire analytics talent"])).json()["id"]
    c.put("/api/profile", json={"fieldOfStudy": "Data Science"}, headers={"X-User-Id": uid})
    me = [s for s in c.get(f"/api/bootstrap?user_id={uid}").json()["students"] if s["id"] == uid][0]
    assert me["background"] == "B" and me["specialties"] == ["Data quality"] and me["learnTopics"] == ["How U.S. employers hire analytics talent"] and me["fieldOfStudy"] == "Data Science"


def test_migration_adds_people_to_meet_to_an_old_database(tmp_path):
    from backend import db
    p = tmp_path / "old.db"; con = sqlite3.connect(p); con.row_factory = sqlite3.Row
    con.execute("CREATE TABLE users (id TEXT)"); con.execute("CREATE TABLE student_profiles (user_id TEXT, specialties TEXT, learn_topics TEXT)")
    con.execute("CREATE TABLE professional_profiles (user_id TEXT, specialties TEXT)"); con.execute("CREATE TABLE bookings (id TEXT)")
    con.execute("CREATE TABLE connection_requests (id TEXT)"); con.execute("CREATE TABLE evaluation_events (id TEXT)")
    con.execute("INSERT INTO student_profiles VALUES ('u1','[]','[]')")
    first = db.migrate(con); second = db.migrate(con)
    assert "student_profiles.people_to_meet" in first and second == []
    assert con.execute("SELECT people_to_meet FROM student_profiles").fetchone()[0] == "[]" and con.execute("SELECT COUNT(*) FROM student_profiles").fetchone()[0] == 1


def test_prompt_date_is_explicit_and_discloses_student_vs_work_rules():
    from backend.ai.profile import SYSTEM, build_user
    assert "TODAY'S DATE: 2026-12-07" in build_user("x", role="student", intents=[], target="", lang="en", today=TODAY)
    assert "never degrees or student status" in SYSTEM and "TODAY'S DATE" in SYSTEM


def test_cache_key_changes_with_relevant_profile_fields_only():
    base = {"role": "student", "firstName": "Ana", "lastName": "X", "background": "B", "peopleToMeet": ["A"], "goals": ["Explore career paths"]}
    h = mt.profile_hash(base)
    assert mt.profile_hash({**base, "peopleToMeet": ["B"]}) != h and mt.profile_hash({**base, "background": "C"}) != h
    assert mt.profile_hash({**base, "firstName": "Zed", "lastName": "Y"}) == h          # identity fields are never sent and never change the key


def test_ai_prompt_never_contains_identifiers_or_contact_data():
    me = {"role": "student", "firstName": "Quincy", "lastName": "Secret", "id": "u_123", "background": "B", "email": "a@b.c"}
    cand = {"role": "professional", "firstName": "Zed", "lastName": "Q", "id": "u_999", "title": "Analyst"}
    body = mt.build_user(me, [("c1", cand)], "en")
    for leak in ("Quincy", "Secret", "u_123", "u_999", "Zed", "a@b.c"):
        assert leak not in body


def test_background_field_prefers_industry_over_functional_area():
    import inspect, backend.ai_routes as r
    src = inspect.getsource(r)
    assert "map_field(d.inferred.industry), map_field(d.inferred.functionalArea)" in src   # prior experience field = where the person worked, not the skill area


def test_long_skill_and_job_lists_are_trimmed_not_rejected():
    from backend.ai.profile import ProfileDraft
    d = ProfileDraft.model_validate({"facts": {"skills": [f"s{i}" for i in range(40)], "jobs": [{"title": "t"}] * 20, "education": [{"school": "x"}] * 9},
                                     "suggestions": {"specialties": [f"x{i}" for i in range(15)], "interests": ["a"] * 9}, "missing": ["m"] * 14})
    assert len(d.facts.skills) == 20 and len(d.facts.jobs) == 12 and len(d.facts.education) == 6
    assert len(d.suggestions.specialties) == 8 and len(d.suggestions.interests) == 6 and len(d.missing) == 10


def test_year_before_next_line_is_not_redacted_as_address():
    from backend.ai import resume as R
    txt = "Bachelor of Science in Systems (GPA 3.7) December 2017\n\nTechnical Skills PL/SQL, SQL, R"
    red, counts = R.redact(txt)
    assert "December 2017" in red and counts["address"] == 0
    red2, c2 = R.redact("Lives at 1600 Pennsylvania Avenue, Apt 4 today")
    assert c2["address"] == 1 and "Pennsylvania" not in red2


def test_identifier_redaction_needs_a_digit():
    from backend.ai import resume as R
    red, c = R.redact("Visa sponsorship required; Passport No. X1234567 held; ID verification systems")
    assert "X1234567" not in red and c["id"] == 1 and "sponsorship" in red and "verification" in red


def test_phone_pattern_keeps_runs_of_years():
    from backend.ai import resume as R
    red, c = R.redact("Projects 2019 - 2021 2022 - 2023 and Capstone 2025 2026; call (202) 555-0147")
    assert "2019 - 2021 2022 - 2023" in red and "2025 2026" in red and c["phone"] == 1


def test_future_claim_is_month_aware_for_the_current_year():
    from datetime import date
    from backend.ai.profile import ProfileDraft, reconcile
    d = ProfileDraft.model_validate({"facts": {}, "inferred": {}, "suggestions": {}, "ambiguous": [
        "Project dated May 2026 appears to be in the future", "Capstone from November 2026 is a future date",
        "Course in January 2027 is a future date", "2026 project may be in the future"], "missing": []})
    reconcile(d, date(2026, 12, 7))
    assert d.ambiguous == ["Course in January 2027 is a future date", "2026 project may be in the future"]


def test_summary_is_built_from_jobs_when_model_leaves_it_empty():
    from backend.ai.profile import Job, fallback_background
    jobs = [Job(title="Analyst", org="Org A", start="2020-01", end="present"), Job(title="Intern", org="Org B", start="2019-01", end="2019-06")]
    out = fallback_background(jobs, 2)
    assert "Analyst @ Org A" in out and "Intern @ Org B" in out and out.startswith("About 2 years")


def test_health_reports_build_and_prompt_version():
    from fastapi.testclient import TestClient
    from backend.app import app
    h = TestClient(app).get("/api/health").json()
    assert h["promptVersion"] == "3.1.1" and h["build"]


def test_coach_prompt_addresses_the_user_directly():
    from backend.ai import coach
    assert "directly as \"you\"" in coach.SYSTEM and "the student" in coach.SYSTEM


def test_uat2_synthetic_resume_keeps_dates_and_plain_words():
    """Synthetic equivalent of the founder's second UAT: the old filters produced [address removed] and [id removed] and erased the Bachelor's date."""
    from backend.ai import resume as R
    from backend.tests.synthetic_resumes import UAT2, make_pdf
    p = R.parse(make_pdf(UAT2[1]))
    assert "December 2017" in p.text and "May 2026" in p.text and "November 2026" in p.text
    assert p.redactions["address"] == 0 and p.redactions["id"] == 0
    assert p.redactions["email"] == 1 and p.redactions["phone"] == 1 and p.redactions["url"] == 1   # privacy safeguards still work

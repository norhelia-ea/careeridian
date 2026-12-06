"""Phase 2.2 backend tests: returning-user lookup, idempotent registration, learn topics, onboarding events, i18n parity.
Every test runs on its own temporary database; the owner's real database is never opened."""
import json
import re
from pathlib import Path

from backend.tests.test_api import H, PRO, STU, c, dbfile, mk_pro, mk_student  # noqa: F401

ROOT = Path(__file__).resolve().parents[2]


# ------------------------------------------------------------ sign-in lookup (no listing of personal profiles)
def test_lookup_exact_first_name_registered_only(c):
    a = mk_student(c, firstName="Norhelia", lastName="Echevarria")
    mk_pro(c, firstName="Milena", lastName="Angeles")
    r = c.post("/api/signin/lookup", json={"firstName": "norhelia"}).json()["matches"]
    assert [m["id"] for m in r] == [a["id"]] and r[0]["role"] == "student" and set(r[0]) == {"id", "role", "name"}
    assert c.post("/api/signin/lookup", json={"firstName": "Norhel"}).json()["matches"] == []      # no prefix/fuzzy matching
    assert c.post("/api/signin/lookup", json={"firstName": "Milena", "lastName": "Angeles"}).json()["matches"][0]["role"] == "professional"
    assert c.post("/api/signin/lookup", json={"firstName": "Milena", "lastName": "Other"}).json()["matches"] == []


def test_lookup_never_returns_synthetic_people(c):
    synth = [i for i in c.get("/api/identities").json() if i["synthetic"]]
    assert synth
    for i in synth[:5]:
        assert c.post("/api/signin/lookup", json={"firstName": i["name"]}).json()["matches"] == []


def test_lookup_requires_a_name_and_does_not_leak_last_names(c):
    mk_student(c, firstName="Ana", lastName="Secret")
    assert c.post("/api/signin/lookup", json={"firstName": " "}).status_code in (200, 422)
    assert c.post("/api/signin/lookup", json={"firstName": " "}).json().get("matches", []) == []  # blank never lists anyone
    m = c.post("/api/signin/lookup", json={"firstName": "Ana"}).json()["matches"][0]
    assert "Secret" not in json.dumps(m)


def test_signin_lookup_modifies_nothing(c):
    mk_student(c, firstName="Ana")
    before = c.get("/api/bootstrap", params={"user_id": c.get("/api/identities").json()[0]["id"]}).json()
    c.post("/api/signin/lookup", json={"firstName": "Ana"})
    after = c.get("/api/bootstrap", params={"user_id": c.get("/api/identities").json()[0]["id"]}).json()
    assert before["students"] == after["students"] and len(before["events"]) == len(after["events"])


# ------------------------------------------------------------ sign out semantics: server keeps everything, same profile reachable
def test_profile_still_reachable_after_session_ends(c):
    s = mk_student(c, firstName="Ana", lastName="Lopez")
    p = mk_pro(c)
    # "sign out" is client-side only; the data and the lookup path remain
    assert c.get("/api/bootstrap", params={"user_id": s["id"]}).json()["me"]["id"] == s["id"]
    again = c.post("/api/signin/lookup", json={"firstName": "Ana", "lastName": "Lopez"}).json()["matches"]
    assert again[0]["id"] == s["id"]
    assert c.get("/api/bootstrap", params={"user_id": p["id"]}).json()["me"]["role"] == "professional"


# ------------------------------------------------------------ idempotent registration
def test_same_key_returns_same_profile_not_a_duplicate(c):
    key = "ob_testkey12345"
    n0 = len(c.get("/api/identities").json())
    a = c.post("/api/register/student", json=STU, headers={"X-Idempotency-Key": key})
    b = c.post("/api/register/student", json=STU, headers={"X-Idempotency-Key": key})
    assert a.status_code == 201 and b.status_code == 201 and a.json()["id"] == b.json()["id"]
    assert len(c.get("/api/identities").json()) == n0 + 1


def test_pro_same_key_idempotent_and_role_mismatch_rejected(c):
    key = "ob_prokey123456"
    a = c.post("/api/register/professional", json=PRO, headers={"X-Idempotency-Key": key}).json()
    b = c.post("/api/register/professional", json=PRO, headers={"X-Idempotency-Key": key}).json()
    assert a["id"] == b["id"]
    assert c.post("/api/register/student", json=STU, headers={"X-Idempotency-Key": key}).status_code == 409


def test_different_keys_and_no_key_create_separate_profiles(c):
    n0 = len(c.get("/api/identities").json())
    c.post("/api/register/student", json=STU, headers={"X-Idempotency-Key": "ob_aaaaaaaa1"})
    c.post("/api/register/student", json=STU, headers={"X-Idempotency-Key": "ob_bbbbbbbb2"})
    c.post("/api/register/student", json=STU)
    assert len(c.get("/api/identities").json()) == n0 + 3


def test_invalid_key_rejected(c):
    assert c.post("/api/register/student", json=STU, headers={"X-Idempotency-Key": "bad key!"}).status_code == 422


# ------------------------------------------------------------ learn topics
def test_learn_topics_roundtrip_dedupe_and_update(c):
    s = mk_student(c, learnTopics=["Data storytelling", "data storytelling", "  Interview prep  "])
    me = c.get("/api/bootstrap", params={"user_id": s["id"]}).json()["students"]
    mine = next(x for x in me if x["id"] == s["id"])
    assert mine["learnTopics"] == ["Data storytelling", "Interview prep"]
    assert c.put("/api/profile", json={"learnTopics": ["A", "a", "B"]}, headers=H(s["id"])).status_code == 200
    mine = next(x for x in c.get("/api/bootstrap", params={"user_id": s["id"]}).json()["students"] if x["id"] == s["id"])
    assert mine["learnTopics"] == ["A", "B"]


def test_learn_topics_validation(c):
    assert c.post("/api/register/student", json={**STU, "learnTopics": ["x" * 81]}).status_code == 422
    assert c.post("/api/register/student", json={**STU, "learnTopics": ["<b>"]}).status_code == 422
    assert c.post("/api/register/student", json={**STU, "learnTopics": [f"t{i}" for i in range(13)]}).status_code == 422


def test_existing_profiles_compatible_without_learn_topics(c):
    s = c.post("/api/register/student", json={k: v for k, v in STU.items() if k != "learnTopics"}).json()
    assert s["learnTopics"] == []
    seeded = [x for x in c.get("/api/bootstrap", params={"user_id": s["id"]}).json()["students"] if x["synthetic"]]
    assert seeded and all(x["learnTopics"] == [] for x in seeded)


# ------------------------------------------------------------ onboarding events: counts/enums only, never free text
def _events(c, uid):
    return [e for e in c.get("/api/bootstrap", params={"user_id": uid}).json()["events"] if e["type"].startswith(("onboarding", "profile_method", "topic_", "registration"))]


def test_onboarding_events_store_only_whitelisted_fields(c):
    anchor = c.get("/api/identities").json()[0]["id"]
    r = c.post("/api/onboarding/events", json={"type": "onboarding_started", "payload": {
        "attempt": "ob_attempt12345", "role": "student", "lang": "es", "step": 2, "total": 6, "method": "manual",
        "firstName": "Norhelia", "resumeText": "SECRET RESUME", "freeText": "I work at X", "durationMs": 1234}})
    assert r.status_code == 201
    ev = _events(c, anchor)[-1]
    assert ev["payload"] == {"attempt": "ob_attempt12345", "step": 2, "total": 6, "method": "manual", "role": "student", "durationMs": 1234, "lang": "es"}
    blob = json.dumps(ev)
    assert "Norhelia" not in blob and "SECRET" not in blob and "work at" not in blob
    assert ev["simulated"] is False and ev["userId"] is None


def test_onboarding_event_validation(c):
    assert c.post("/api/onboarding/events", json={"type": "profile_viewed", "payload": {}}).status_code == 422
    assert c.post("/api/onboarding/events", json={"type": "onboarding_started", "payload": {"method": "resume-extraction", "step": -3, "attempt": "bad id"}}).status_code == 201
    anchor = c.get("/api/identities").json()[0]["id"]
    assert _events(c, anchor)[-1]["payload"] == {}


def test_registered_user_events_attributed_synthetic_never(c):
    s = mk_student(c)
    c.post("/api/onboarding/events", json={"type": "registration_completed", "payload": {"method": "manual", "role": "student"}}, headers=H(s["id"]))
    synth = next(i for i in c.get("/api/identities").json() if i["synthetic"])
    c.post("/api/onboarding/events", json={"type": "registration_completed", "payload": {"role": "student"}}, headers=H(synth["id"]))
    evs = _events(c, s["id"])
    assert evs[-2]["userId"] == s["id"] and evs[-1]["userId"] is None  # a synthetic identity is never credited with genuine onboarding


# ------------------------------------------------------------ i18n parity (frontend dictionaries)
def test_english_and_spanish_dictionaries_have_identical_keys_and_placeholders():
    en = json.loads((ROOT / "src/i18n/en.json").read_text(encoding="utf-8"))
    es = json.loads((ROOT / "src/i18n/es.json").read_text(encoding="utf-8"))
    assert set(en) == set(es)
    for k in en:
        assert en[k].strip() and es[k].strip(), k
        assert sorted(re.findall(r"\{\w+\}", en[k])) == sorted(re.findall(r"\{\w+\}", es[k])), k
    topics = json.loads((ROOT / "src/i18n/topics.json").read_text(encoding="utf-8"))
    assert all(v["en"].strip() and v["es"].strip() for v in topics.values())


def test_every_translation_key_used_in_code_exists():
    en = json.loads((ROOT / "src/i18n/en.json").read_text(encoding="utf-8"))
    used = set()
    for f in (ROOT / "src").rglob("*.tsx"):
        used |= set(re.findall(r"""\bt\(\s*["']([\w.]+)["']""", f.read_text(encoding="utf-8")))
    used |= {f"ob.steps.{i}" for i in range(1, 7)}
    missing = sorted(k for k in used if k not in en)
    assert not missing, missing


def test_resume_capability_is_off_and_no_upload_endpoint_exists(c):
    assert "resumeAssisted: false" in (ROOT / "src/lib/capabilities.ts").read_text(encoding="utf-8")
    paths = {r.path for r in c.app.routes}
    assert not any("resume" in p or "extract" in p for p in paths)
    assert c.get("/api/health").json()["liveAI"] is False

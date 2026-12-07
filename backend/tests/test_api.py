"""Backend tests for the Phase 1 API (Circl. at the time; now Careeridian). Each test uses its own temporary SQLite file."""
import os
from datetime import date, timedelta

import pytest
from fastapi.testclient import TestClient


@pytest.fixture()
def dbfile(tmp_path, monkeypatch):
    f = str(tmp_path / "t.db")
    monkeypatch.setenv("CIRCL_DB", f)
    return f


@pytest.fixture()
def c(dbfile):
    from backend.app import app
    with TestClient(app) as client:
        yield client


def H(uid):
    return {"X-User-Id": uid}


STU = dict(firstName="Ana", university="GWU", fieldOfStudy="MS Business Analytics", background="3 years in marketing", backgroundField="Marketing",
           interests=["Marketing", "Data Analytics"], goals=["Explore career paths"], wantsToLearn="Marketing analytics roles",
           languages=["Spanish", "English"], preferredLanguage="Spanish", preferSameLanguage=True, availabilityDays=[2, 4], timeWindows=["evening"], meetingFormat="video")
PRO = dict(firstName="Paula", lastName="Ruiz", title="Analytics Manager", industry="Retail", field="Data Analytics", years=9, background="Moved from marketing",
           bio="Happy to help.", expertise=["Experimentation"], canHelp=["Marketing analytics", "Career transitions"], interestedIn="Students from marketing",
           interests=["Marketing", "Data Analytics"], transitionFrom=["Marketing"], languages=["English", "Spanish"], preferredLanguage="Spanish",
           preferSameLanguage=False, availabilityDays=[1, 3], times=["10:00", "15:00"], monthlyCapacity=3, price=0)


def mk_student(c, **kw):
    r = c.post("/api/register/student", json={**STU, **kw})
    assert r.status_code == 201, r.text
    return r.json()


def mk_pro(c, **kw):
    r = c.post("/api/register/professional", json={**PRO, **kw})
    assert r.status_code == 201, r.text
    return r.json()


def next_date(weekdays):  # JS-style weekday numbers: 0 = Sunday
    d = date.today() + timedelta(days=1)
    while d.isoweekday() % 7 not in weekdays:
        d += timedelta(days=1)
    return d.isoformat()


def connect(c, frm, to):
    return c.post("/api/requests", json={"toUserId": to, "mode": "baseline"}, headers=H(frm))


def match_between(c, s, p):
    assert connect(c, s, p).status_code == 201
    req = c.get("/api/bootstrap", params={"user_id": p}).json()["requests"][-1]
    r = c.post(f"/api/requests/{req['id']}/respond", json={"accept": True}, headers=H(p))
    assert r.status_code == 200, r.text
    return r.json()["match"]


# ------------------------------------------------------------------ registration & seed

def test_health_reports_no_live_ai(c):
    j = c.get("/api/health").json()
    assert j["ok"] and j["liveAI"] is False and "not secure" in j["auth"]


def test_seed_is_synthetic_and_has_no_hardcoded_user(c):
    ids = c.get("/api/identities").json()
    assert len(ids) == 60 and all(i["synthetic"] for i in ids)
    assert "s-norhelia" not in [i["id"] for i in ids]
    assert sum(1 for i in ids if i["role"] == "professional") == 20


def test_two_independent_students_get_unique_records(c):
    a = mk_student(c, firstName="Ana")
    b = mk_student(c, firstName="Beto", interests=["Finance"])
    assert a["id"] != b["id"] and a["synthetic"] is False and b["synthetic"] is False
    snap = c.get("/api/bootstrap", params={"user_id": a["id"]}).json()
    students = {s["id"]: s for s in snap["students"]}
    assert students[a["id"]]["firstName"] == "Ana" and students[b["id"]]["firstName"] == "Beto"
    assert students[b["id"]]["interests"] == ["Finance"] and students[a["id"]]["interests"] == ["Marketing", "Data Analytics"]
    assert len(snap["students"]) == 40 + 2


def test_two_independent_professionals_get_unique_records(c):
    a = mk_pro(c, firstName="Paula")
    b = mk_pro(c, firstName="Quinn", field="Technology")
    assert a["id"] != b["id"] and not a["synthetic"] and not b["synthetic"]
    snap = c.get("/api/bootstrap", params={"user_id": a["id"]}).json()
    assert len(snap["pros"]) == 20 + 2
    assert {p["id"]: p for p in snap["pros"]}[b["id"]]["field"] == "Technology"


def test_registration_never_modifies_seed(c):
    before = c.get("/api/bootstrap", params={"user_id": "p-sarah"}).json()
    seed_pros = sorted([p for p in before["pros"] if p["synthetic"]], key=lambda p: p["id"])
    seed_students = sorted([s for s in before["students"] if s["synthetic"]], key=lambda s: s["id"])
    mk_student(c, firstName="Mateo")  # same first name as a seed student
    mk_pro(c, firstName="Sarah", lastName="Thompson")  # same name as a seed professional
    after = c.get("/api/bootstrap", params={"user_id": "p-sarah"}).json()
    assert sorted([p for p in after["pros"] if p["synthetic"]], key=lambda p: p["id"]) == seed_pros
    assert sorted([s for s in after["students"] if s["synthetic"]], key=lambda s: s["id"]) == seed_students
    assert len([p for p in after["pros"] if p["firstName"] == "Sarah"]) == 2


@pytest.mark.parametrize("patch", [
    {"firstName": "  "}, {"languages": []}, {"interests": ["Underwater basket weaving"]}, {"preferredLanguage": "Korean"},
    {"preferSameLanguage": True, "preferredLanguage": ""}, {"availabilityDays": [9]}, {"meetingFormat": "hologram"},
])
def test_student_validation(c, patch):
    assert c.post("/api/register/student", json={**STU, **patch}).status_code == 422


@pytest.mark.parametrize("patch", [{"title": ""}, {"canHelp": []}, {"monthlyCapacity": 0}, {"monthlyCapacity": 99}, {"times": ["25:00"]}, {"field": "Astrology"}, {"availabilityDays": []}])
def test_pro_validation(c, patch):
    assert c.post("/api/register/professional", json={**PRO, **patch}).status_code == 422


def test_profile_update_own_only_and_validated(c):
    s = mk_student(c)
    assert c.put("/api/profile", json={"wantsToLearn": "Product roles"}, headers=H(s["id"])).status_code == 200
    me = {x["id"]: x for x in c.get("/api/bootstrap", params={"user_id": s["id"]}).json()["students"]}[s["id"]]
    assert me["wantsToLearn"] == "Product roles" and me["interests"] == STU["interests"]
    assert c.put("/api/profile", json={"id": "s-mateo"}, headers=H(s["id"])).status_code == 422
    assert c.put("/api/profile", json={"firstName": "X"}).status_code == 401
    assert c.put("/api/profile", json={"preferredLanguage": "Korean"}, headers=H(s["id"])).status_code == 422


def test_students_last_name_is_private(c):
    s = mk_student(c, lastName="Secreta")
    own = {x["id"]: x for x in c.get("/api/bootstrap", params={"user_id": s["id"]}).json()["students"]}[s["id"]]
    other = {x["id"]: x for x in c.get("/api/bootstrap", params={"user_id": "p-sarah"}).json()["students"]}[s["id"]]
    assert own["lastName"] == "Secreta" and other["lastName"] == ""


def test_auth_header_required(c):
    assert c.get("/api/discover").status_code == 401
    assert c.get("/api/discover", headers=H("nope")).status_code == 401


# ------------------------------------------------------------------ discovery

def test_discovery_from_both_roles(c):
    s, p = mk_student(c), mk_pro(c)
    d_s = c.get("/api/discover", headers=H(s["id"])).json()
    ids = {x["id"] for x in d_s["profiles"]}
    assert d_s["role"] == "professional" and p["id"] in ids and "p-sarah" in ids and s["id"] not in ids and "s-mateo" not in ids
    d_p = c.get("/api/discover", headers=H(p["id"])).json()
    ids = {x["id"] for x in d_p["profiles"]}
    assert d_p["role"] == "student" and s["id"] in ids and "s-mateo" in ids and p["id"] not in ids and "p-sarah" not in ids


def test_discovery_excludes_requested_and_passed(c):
    s, p = mk_student(c), mk_pro(c)
    connect(c, s["id"], "p-sarah")
    c.post("/api/passes/p-carolina", headers=H(s["id"]))
    ids = {x["id"] for x in c.get("/api/discover", headers=H(s["id"])).json()["profiles"]}
    assert "p-sarah" not in ids and "p-carolina" not in ids and p["id"] in ids
    # a professional that was contacted first disappears from that professional's discovery as well
    ids_p = {x["id"] for x in c.get("/api/discover", headers=H("p-sarah")).json()["profiles"]}
    assert s["id"] not in ids_p


# ------------------------------------------------------------------ requests, consent, matches

def test_student_initiates_and_professional_accepts(c):
    s, p = mk_student(c), mk_pro(c)
    r = connect(c, s["id"], p["id"])
    assert r.status_code == 201 and r.json()["match"] is None and r.json()["request"]["initiatedBy"] == "student"
    assert c.get("/api/bootstrap", params={"user_id": s["id"]}).json()["matches"] == []  # no match without consent
    m = match_between_existing = c.post(f"/api/requests/{r.json()['request']['id']}/respond", json={"accept": True}, headers=H(p["id"]))
    assert m.status_code == 200 and m.json()["match"]["studentId"] == s["id"] and m.json()["match"]["proId"] == p["id"]
    for uid in (s["id"], p["id"]):
        snap = c.get("/api/bootstrap", params={"user_id": uid}).json()
        assert len(snap["matches"]) == 1 and snap["requests"][0]["status"] == "accepted"


def test_professional_initiates_and_student_accepts(c):
    s, p = mk_student(c), mk_pro(c)
    r = connect(c, p["id"], s["id"])
    assert r.status_code == 201 and r.json()["request"]["initiatedBy"] == "professional" and r.json()["match"] is None
    assert c.post(f"/api/requests/{r.json()['request']['id']}/respond", json={"accept": True}, headers=H(p["id"])).status_code == 403  # initiator cannot self-accept
    ok = c.post(f"/api/requests/{r.json()['request']['id']}/respond", json={"accept": True}, headers=H(s["id"]))
    assert ok.status_code == 200 and ok.json()["match"]["proId"] == p["id"]


def test_crossed_requests_become_one_mutual_match(c):
    s, p = mk_student(c), mk_pro(c)
    assert connect(c, s["id"], p["id"]).status_code == 201
    r2 = connect(c, p["id"], s["id"])  # the professional "connects back": mutual consent
    assert r2.status_code == 201 and r2.json()["mutual"] is True and r2.json()["match"]["studentId"] == s["id"]
    snap = c.get("/api/bootstrap", params={"user_id": s["id"]}).json()
    assert len(snap["matches"]) == 1 and len(snap["requests"]) == 1


def test_duplicate_prevention(c):
    s, p = mk_student(c), mk_pro(c)
    assert connect(c, s["id"], p["id"]).status_code == 201
    assert connect(c, s["id"], p["id"]).status_code == 409  # duplicate request
    req = c.get("/api/bootstrap", params={"user_id": p["id"]}).json()["requests"][0]
    assert c.post(f"/api/requests/{req['id']}/respond", json={"accept": True}, headers=H(p["id"])).status_code == 200
    assert c.post(f"/api/requests/{req['id']}/respond", json={"accept": True}, headers=H(p["id"])).status_code == 409  # already answered
    assert connect(c, s["id"], p["id"]).status_code == 409 and connect(c, p["id"], s["id"]).status_code == 409  # already matched, both directions
    assert len(c.get("/api/bootstrap", params={"user_id": s["id"]}).json()["matches"]) == 1


def test_no_self_or_same_role_connections(c):
    s, s2, p = mk_student(c), mk_student(c, firstName="Beto"), mk_pro(c)
    assert connect(c, s["id"], s["id"]).status_code == 400
    assert connect(c, p["id"], p["id"]).status_code == 400
    assert connect(c, s["id"], s2["id"]).status_code == 400
    assert connect(c, p["id"], "p-sarah").status_code == 400
    assert connect(c, s["id"], "ghost").status_code == 404


def test_only_recipient_can_respond_and_pass_blocks_rerequest(c):
    s, p, other = mk_student(c), mk_pro(c), mk_pro(c, firstName="Otro")
    rid = connect(c, s["id"], p["id"]).json()["request"]["id"]
    assert c.post(f"/api/requests/{rid}/respond", json={"accept": True}, headers=H(other["id"])).status_code == 403
    assert c.post(f"/api/requests/{rid}/respond", json={"accept": True}, headers=H(s["id"])).status_code == 403
    assert c.post(f"/api/requests/{rid}/respond", json={"accept": False}, headers=H(p["id"])).status_code == 200
    assert c.get("/api/bootstrap", params={"user_id": s["id"]}).json()["matches"] == []
    assert connect(c, s["id"], p["id"]).status_code == 409


def test_monthly_capacity_is_enforced(c):
    p = mk_pro(c, monthlyCapacity=1)
    s1, s2 = mk_student(c, firstName="Uno"), mk_student(c, firstName="Dos")
    r1 = connect(c, s1["id"], p["id"]).json()["request"]["id"]
    r2 = connect(c, s2["id"], p["id"]).json()["request"]["id"]
    assert c.post(f"/api/requests/{r1}/respond", json={"accept": True}, headers=H(p["id"])).status_code == 200
    assert c.post(f"/api/requests/{r2}/respond", json={"accept": True}, headers=H(p["id"])).status_code == 409  # capacity reached
    s3 = mk_student(c, firstName="Tres")
    assert connect(c, s3["id"], p["id"]).status_code == 409
    assert p["id"] not in {x["id"] for x in c.get("/api/discover", headers=H(s3["id"])).json()["profiles"]}
    assert c.get("/api/discover", headers=H(p["id"])).json()["profiles"] == []  # a full professional has nobody left to discover
    assert connect(c, p["id"], s3["id"]).status_code == 409


# ------------------------------------------------------------------ bookings

def test_booking_rules(c):
    s, p, s2 = mk_student(c), mk_pro(c, availabilityDays=[1, 3], times=["10:00", "15:00"]), mk_student(c, firstName="Beto")
    m = match_between(c, s["id"], p["id"])
    m2 = match_between(c, s2["id"], p["id"])
    d = next_date([1, 3])
    bad_day = next_date([2, 4, 5, 6, 0])
    assert c.post("/api/bookings", json={"matchId": m["id"], "date": bad_day, "time": "10:00"}, headers=H(s["id"])).status_code == 422
    assert c.post("/api/bookings", json={"matchId": m["id"], "date": d, "time": "11:00"}, headers=H(s["id"])).status_code == 422
    assert c.post("/api/bookings", json={"matchId": m["id"], "date": __import__("backend.app", fromlist=["_today"])._today().isoformat(), "time": "10:00"}, headers=H(s["id"])).status_code == 422
    assert c.post("/api/bookings", json={"matchId": m["id"], "date": "2026-13-45", "time": "10:00"}, headers=H(s["id"])).status_code == 422
    ok = c.post("/api/bookings", json={"matchId": m["id"], "date": d, "time": "10:00", "tz": "America/New_York"}, headers=H(s["id"]))
    assert ok.status_code == 201 and ok.json()["status"] == "scheduled"
    assert c.post("/api/bookings", json={"matchId": m["id"], "date": d, "time": "15:00"}, headers=H(s["id"])).status_code == 409  # one active booking per match
    assert c.post("/api/bookings", json={"matchId": m2["id"], "date": d, "time": "10:00"}, headers=H(s2["id"])).status_code == 409  # slot taken
    assert c.post("/api/bookings", json={"matchId": m2["id"], "date": d, "time": "15:00"}, headers=H(s2["id"])).status_code == 201
    assert c.post("/api/bookings", json={"matchId": m["id"], "date": d, "time": "15:00"}, headers=H(mk_student(c, firstName="Intruso")["id"])).status_code == 403


def test_reschedule_cancel_complete_and_rebook(c, monkeypatch):
    s, p = mk_student(c), mk_pro(c)
    m = match_between(c, s["id"], p["id"])
    d = next_date([1, 3])
    b = c.post("/api/bookings", json={"matchId": m["id"], "date": d, "time": "10:00"}, headers=H(s["id"])).json()
    assert c.post(f"/api/bookings/{b['id']}/reschedule", json={"date": d, "time": "15:00"}, headers=H(p["id"])).status_code == 200
    assert c.post(f"/api/bookings/{b['id']}/cancel", headers=H(s["id"])).status_code == 200
    assert c.post(f"/api/bookings/{b['id']}/cancel", headers=H(s["id"])).status_code == 409
    b2 = c.post("/api/bookings", json={"matchId": m["id"], "date": d, "time": "15:00"}, headers=H(s["id"]))
    assert b2.status_code == 201  # cancelled slot is free again
    assert c.post(f"/api/bookings/{b2.json()['id']}/complete", json={"notes": "x"}, headers=H(s["id"])).status_code == 409  # Phase 2.1: a future chat cannot be completed
    import backend.app as appmod
    from datetime import datetime, timezone
    monkeypatch.setattr(appmod, "_now", lambda: datetime.fromisoformat(d + "T23:00:00").replace(tzinfo=timezone.utc))  # after the 15:00 ET start
    assert c.post(f"/api/bookings/{b2.json()['id']}/complete", json={"notes": "Great", "reflection": "Learned a lot"}, headers=H(s["id"])).status_code == 200
    assert c.patch(f"/api/bookings/{b2.json()['id']}", json={"followUpDraft": "Hi!", "reminderDate": "2027-01-10", "logFollowUp": True}, headers=H(s["id"])).status_code == 200
    got = [x for x in c.get("/api/bootstrap", params={"user_id": p["id"]}).json()["bookings"] if x["id"] == b2.json()["id"]][0]
    assert got["status"] == "completed" and got["notes"] == "Great" and got["followUpDraft"] == "Hi!" and got["reminderDate"] == "2027-01-10"


# ------------------------------------------------------------------ persistence & maintenance

def test_data_persists_across_app_restart(dbfile):
    from backend.app import app
    with TestClient(app) as c1:
        s, p = mk_student(c1, firstName="Persist"), mk_pro(c1, firstName="Persa")
        m = match_between(c1, s["id"], p["id"])
    with TestClient(app) as c2:  # fresh startup against the same file
        ids = c2.get("/api/identities").json()
        assert len(ids) == 62 and [i for i in ids if i["name"] == "Persist" and not i["synthetic"]]
        snap = c2.get("/api/bootstrap", params={"user_id": s["id"]}).json()
        assert [x["id"] for x in snap["matches"]] == [m["id"]]
        assert len([x for x in snap["pros"] if x["synthetic"]]) == 20  # seed not duplicated


def test_reset_activity_keeps_users(c):
    s, p = mk_student(c), mk_pro(c)
    match_between(c, s["id"], p["id"])
    assert c.post("/api/demo/reset-activity", json={}).status_code == 400
    assert c.post("/api/demo/reset-activity", json={"confirm": True}).status_code == 200
    snap = c.get("/api/bootstrap", params={"user_id": s["id"]}).json()
    assert snap["matches"] == [] and snap["requests"] == []
    assert len(c.get("/api/identities").json()) == 62
    assert len(c.get("/api/bootstrap", params={"user_id": "p-sarah"}).json()["requests"]) == 1  # synthetic demo request restored


def test_delete_registered_only_touches_registered(c):
    s, p = mk_student(c), mk_pro(c)
    match_between(c, s["id"], p["id"])
    assert c.post("/api/demo/delete-registered", json={}).status_code == 400
    assert c.post("/api/demo/delete-registered", json={"confirm": True}).json()["deleted"] == 2
    ids = c.get("/api/identities").json()
    assert len(ids) == 60 and all(i["synthetic"] for i in ids)


def test_events_are_stored_and_whitelisted(c):
    s = mk_student(c)
    assert c.post("/api/events", json={"type": "profile_viewed", "mode": "enhanced", "payload": {"proId": "p-sarah"}}, headers=H(s["id"])).status_code == 201
    assert c.post("/api/events", json={"type": "drop_tables"}, headers=H(s["id"])).status_code == 422
    ev = c.get("/api/bootstrap", params={"user_id": s["id"]}).json()["events"]
    assert ev[-1]["type"] == "profile_viewed" and ev[-1]["mode"] == "enhanced" and ev[-1]["userId"] == s["id"]


def test_today_uses_callers_timezone_and_falls_back_to_utc():
    from backend.app import SLOT_TZ, _today
    from datetime import datetime
    from zoneinfo import ZoneInfo
    slot_today = datetime.now(ZoneInfo(SLOT_TZ)).date()   # default calendar is the slot zone (ET), not UTC; stable at every hour
    assert _today("") == slot_today
    assert _today("Not/AZone") == slot_today
    assert (_today("Pacific/Kiritimati") - _today("Etc/GMT+12")).days in (1, 2)  # UTC+14 vs UTC-12 can differ by up to two calendar days


def test_concurrent_writes_do_not_lock_or_cross_threads(c):
    """The browser fires several writes at once (view event, save, pass...). They must queue, not fail with 'database is locked'."""
    from concurrent.futures import ThreadPoolExecutor
    s = mk_student(c)

    def post(i):
        return c.post("/api/events", json={"type": "profile_viewed", "mode": "baseline", "payload": {"i": i}}, headers=H(s["id"])).status_code
    with ThreadPoolExecutor(max_workers=12) as ex:
        codes = list(ex.map(post, range(48)))
    assert codes == [201] * 48
    ev = [e for e in c.get("/api/bootstrap", params={"user_id": s["id"]}).json()["events"] if e["userId"] == s["id"]]
    assert len(ev) == 48


def test_persistence_across_real_server_restart(tmp_path):
    """Starts the real uvicorn server, registers people, kills the process, starts it again on the same file."""
    import socket, subprocess, sys, time
    import httpx
    root = os.path.dirname(os.path.dirname(os.path.dirname(os.path.abspath(__file__))))
    with socket.socket() as s0:
        s0.bind(("127.0.0.1", 0)); port = s0.getsockname()[1]
    env = {**os.environ, "CIRCL_DB": str(tmp_path / "real.db")}

    def start():
        proc = subprocess.Popen([sys.executable, "-m", "uvicorn", "backend.app:app", "--host", "127.0.0.1", "--port", str(port)], cwd=root, env=env, stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL)
        for _ in range(60):
            try:
                if httpx.get(f"http://127.0.0.1:{port}/api/health", timeout=1).status_code == 200:
                    return proc
            except Exception:
                time.sleep(0.25)
        proc.kill(); raise RuntimeError("server did not start")

    base = f"http://127.0.0.1:{port}"
    p1 = start()
    try:
        s = httpx.post(base + "/api/register/student", json={**STU, "firstName": "Restart"}).json()
        p = httpx.post(base + "/api/register/professional", json={**PRO, "firstName": "Survivor"}).json()
        rid = httpx.post(base + "/api/requests", json={"toUserId": p["id"]}, headers=H(s["id"])).json()["request"]["id"]
    finally:
        p1.kill(); p1.wait()
    p2 = start()
    try:
        snap = httpx.get(base + "/api/bootstrap", params={"user_id": p["id"]}).json()
        assert [r["id"] for r in snap["requests"]] == [rid] and snap["requests"][0]["status"] == "pending"
        assert {x["firstName"] for x in snap["students"] if not x["synthetic"]} == {"Restart"}
        assert {x["firstName"] for x in snap["pros"] if not x["synthetic"]} == {"Survivor"}
        assert len([x for x in snap["pros"] if x["synthetic"]]) == 20  # seed not duplicated by the second startup
    finally:
        p2.kill(); p2.wait()

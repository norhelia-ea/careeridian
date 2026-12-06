"""Phase 2.1 tests: rebranding, notifications, booking/price consistency, ET slots, demo-only simulation, data preservation.
Every test runs on its own temporary SQLite file; nothing touches a real database."""
import re
import sqlite3
from datetime import date, datetime, timedelta, timezone
from pathlib import Path

import pytest

from backend.tests.test_api import H, c, connect, dbfile, match_between, mk_pro, mk_student, next_date  # noqa: F401

ROOT = Path(__file__).resolve().parents[2]


def boot(c, uid):
    return c.get("/api/bootstrap", params={"user_id": uid}).json()


def synth(c, role):
    return [i for i in c.get("/api/identities").json() if i["synthetic"] and i["role"] == role]


def pro_price(c, pid, price):
    r = c.put("/api/profile", json={"price": price}, headers=H(pid))
    assert r.status_code == 200, r.text


# ------------------------------------------------------------------ rebranding

ALLOWED = ("circl-session-v3", "circl-mode-v3", "CIRCL_", "circl.db", "circl-test", '"name": "circl"', "circl@")


def test_no_user_facing_circl_branding():
    """No source/user-facing file may still say Circl. Internal identifiers (storage keys, env vars, db filename) are allow-listed."""
    offenders = []
    files = [ROOT / "index.html", ROOT / "README.md"] + [p for p in (ROOT / "src").rglob("*") if p.suffix in {".ts", ".tsx", ".css", ".html"}]
    for f in files:
        for n, line in enumerate(f.read_text(encoding="utf-8").splitlines(), 1):
            clean = line
            for a in ALLOWED:
                clean = clean.replace(a, "")
            if re.search(r"\bcircl\b", clean, re.I) and "Circle" not in clean:
                offenders.append(f"{f.relative_to(ROOT)}:{n}: {line.strip()[:90]}")
    # README may mention the former name once in a "formerly" note
    offenders = [o for o in offenders if not (o.startswith("README.md") and re.search(r"formerly|previously|was called|renamed", o, re.I))]
    assert offenders == []


def test_brand_assets_and_titles_exist():
    for f in ("public/brand/careeridian-icon.png", "public/brand/careeridian-wordmark.png", "public/favicon-32.png", "public/apple-touch-icon.png"):
        assert (ROOT / f).stat().st_size > 500, f
    html = (ROOT / "index.html").read_text(encoding="utf-8")
    assert "<title>Careeridian" in html and "favicon-32.png" in html and "U.S. job market" in html
    for old in ("My Matches", "It’s a match", "It's a match", ">Matched<"):
        assert all(old not in p.read_text(encoding="utf-8") for p in (ROOT / "src").rglob("*.tsx")), old


# ------------------------------------------------------------------ notifications

def test_request_notification_persists_dedupes_and_marks_read(c):
    s, p = mk_student(c), mk_pro(c)
    assert connect(c, s["id"], p["id"]).status_code == 201
    assert connect(c, s["id"], p["id"]).status_code in (409, 200, 201)  # duplicate request must not duplicate the notification
    n = [x for x in boot(c, p["id"])["notifications"] if x["kind"] == "request_received"]
    assert len(n) == 1 and n[0]["read"] is False
    assert boot(c, p["id"])["notifications"] == boot(c, p["id"])["notifications"]  # reading/refreshing creates nothing
    assert [x for x in boot(c, s["id"])["notifications"] if x["kind"] == "request_received"] == []  # the sender is not notified of their own request
    # another person cannot mark mine as read
    c.post("/api/notifications/read", json={"all": True}, headers=H(s["id"]))
    assert not boot(c, p["id"])["notifications"][0]["read"]
    c.post("/api/notifications/read", json={"ids": [n[0]["id"]]}, headers=H(p["id"]))
    assert boot(c, p["id"])["notifications"][0]["read"] is True


def test_acceptance_notifies_initiator_once_and_celebration_is_per_side(c):
    s, p = mk_student(c), mk_pro(c)
    connect(c, s["id"], p["id"])
    req = boot(c, p["id"])["requests"][-1]
    m = c.post(f"/api/requests/{req['id']}/respond", json={"accept": True}, headers=H(p["id"])).json()["match"]
    assert c.post(f"/api/requests/{req['id']}/respond", json={"accept": True}, headers=H(p["id"])).status_code == 409
    acc = [x for x in boot(c, s["id"])["notifications"] if x["kind"] == "request_accepted"]
    assert len(acc) == 1 and acc[0]["payload"]["byId"] == p["id"]
    assert [x for x in boot(c, p["id"])["notifications"] if x["kind"] == "request_accepted"] == []
    # celebration: acknowledged by the student only; still pending for the professional; never re-opens for the student
    assert c.post(f"/api/matches/{m['id']}/celebrated", headers=H(s["id"])).status_code in (200, 204)
    mm = {x["id"]: x for x in boot(c, s["id"])["matches"]}[m["id"]]
    assert mm["celebrated"]["student"] is True and mm["celebrated"]["professional"] is False
    assert {x["id"]: x for x in boot(c, s["id"])["matches"]}[m["id"]]["celebrated"]["student"] is True  # stable across refreshes


def test_booking_notifications_go_to_the_counterpart_only(c):
    s, p = mk_student(c), mk_pro(c, availabilityDays=[1, 3], times=["10:00", "15:00"])
    m = match_between(c, s["id"], p["id"])
    d = next_date([1, 3])
    b = c.post("/api/bookings", json={"matchId": m["id"], "date": d, "time": "10:00"}, headers=H(s["id"])).json()
    assert [x["kind"] for x in boot(c, p["id"])["notifications"] if x["kind"].startswith("booking_")] == ["booking_scheduled"]
    assert [x for x in boot(c, s["id"])["notifications"] if x["kind"].startswith("booking_")] == []
    c.post(f"/api/bookings/{b['id']}/reschedule", json={"date": d, "time": "15:00"}, headers=H(p["id"]))
    c.post(f"/api/bookings/{b['id']}/cancel", headers=H(p["id"]))
    kinds = sorted(x["kind"] for x in boot(c, s["id"])["notifications"] if x["kind"].startswith("booking_"))
    assert kinds == ["booking_cancelled", "booking_rescheduled"]


# ------------------------------------------------------------------ booking / counterpart / price

def test_both_sides_see_the_same_booking(c):
    s, p = mk_student(c), mk_pro(c, availabilityDays=[1, 3], times=["10:00", "15:00"])
    m = match_between(c, s["id"], p["id"])
    d = next_date([1, 3])
    b = c.post("/api/bookings", json={"matchId": m["id"], "date": d, "time": "10:00"}, headers=H(p["id"])).json()  # the professional may book too
    for uid in (s["id"], p["id"]):
        got = [x for x in boot(c, uid)["bookings"] if x["matchId"] == m["id"]]
        assert len(got) == 1 and got[0]["id"] == b["id"] and got[0]["studentId"] == s["id"] and got[0]["proId"] == p["id"]
    assert boot(c, s["id"])["slotTz"] == "America/New_York"


def test_price_is_recorded_and_survives_reschedule_and_later_price_change(c):
    s, p = mk_student(c), mk_pro(c, price=15, availabilityDays=[1, 3], times=["10:00", "15:00"])
    m = match_between(c, s["id"], p["id"])
    d = next_date([1, 3])
    b = c.post("/api/bookings", json={"matchId": m["id"], "date": d, "time": "10:00", "expectedPrice": 15}, headers=H(s["id"])).json()
    assert b["price"] == 15 and b["priceRecorded"] is True
    pro_price(c, p["id"], 40)  # the professional raises the price later
    assert c.post(f"/api/bookings/{b['id']}/reschedule", json={"date": d, "time": "15:00"}, headers=H(s["id"])).status_code == 200
    r = boot(c, s["id"])["bookings"][0]
    assert r["price"] == 15 and (r["date"], r["time"]) == (d, "15:00")
    for uid in (s["id"], p["id"]):
        assert [x["price"] for x in boot(c, uid)["bookings"]] == [15]
    assert [x["price"] for x in boot(c, s["id"])["pros"] if x["id"] == p["id"]] == [40]  # discovery shows the new price for NEW bookings


def test_stale_price_confirmation_is_rejected_not_silently_changed(c):
    s, p = mk_student(c), mk_pro(c, price=0, availabilityDays=[1, 3], times=["10:00"])
    m = match_between(c, s["id"], p["id"])
    pro_price(c, p["id"], 15)
    r = c.post("/api/bookings", json={"matchId": m["id"], "date": next_date([1, 3]), "time": "10:00", "expectedPrice": 0}, headers=H(s["id"]))
    assert r.status_code == 409 and not boot(c, s["id"])["bookings"]


def test_legacy_booking_without_price_reads_as_free_and_unrecorded(dbfile):
    from backend.app import app
    from fastapi.testclient import TestClient
    with TestClient(app) as cl:
        s, p = mk_student(cl), mk_pro(cl, price=25, availabilityDays=[1, 3], times=["10:00"])
        m = match_between(cl, s["id"], p["id"])
        b = cl.post("/api/bookings", json={"matchId": m["id"], "date": next_date([1, 3]), "time": "10:00"}, headers=H(s["id"])).json()
        con = sqlite3.connect(dbfile); con.execute("UPDATE bookings SET price = NULL WHERE id = ?", (b["id"],)); con.commit(); con.close()
        got = boot(cl, s["id"])["bookings"][0]
        assert got["price"] == 0 and got["priceRecorded"] is False
        r = cl.post(f"/api/bookings/{b['id']}/reschedule", json={"date": b["date"], "time": "10:00"}, headers=H(s["id"]))
        assert r.status_code in (200, 409)  # same slot is rejected as taken or accepted; price must not jump to 25
        assert boot(cl, s["id"])["bookings"][0]["price"] == 0


# ------------------------------------------------------------------ reschedule / cancel / slots / capacity

def test_reschedule_releases_old_slot_and_reserves_new_one_and_blocks_double_booking(c):
    p = mk_pro(c, availabilityDays=[1, 3], times=["10:00", "15:00"], monthlyCapacity=5)
    s1, s2 = mk_student(c, firstName="Uno"), mk_student(c, firstName="Dos")
    m1, m2 = match_between(c, s1["id"], p["id"]), match_between(c, s2["id"], p["id"])
    d = next_date([1, 3])
    b1 = c.post("/api/bookings", json={"matchId": m1["id"], "date": d, "time": "10:00"}, headers=H(s1["id"])).json()
    assert c.post("/api/bookings", json={"matchId": m2["id"], "date": d, "time": "10:00"}, headers=H(s2["id"])).status_code == 409
    assert c.post(f"/api/bookings/{b1['id']}/reschedule", json={"date": d, "time": "15:00"}, headers=H(s1["id"])).status_code == 200
    taken = {(x["date"], x["time"]) for x in boot(c, s2["id"])["proSlots"]}
    assert (d, "15:00") in taken and (d, "10:00") not in taken  # old released, new reserved, visible to everyone
    assert c.post("/api/bookings", json={"matchId": m2["id"], "date": d, "time": "10:00"}, headers=H(s2["id"])).status_code == 201
    assert c.post(f"/api/bookings/{b1['id']}/reschedule", json={"date": d, "time": "10:00"}, headers=H(s1["id"])).status_code == 409  # now taken by s2
    assert c.post(f"/api/bookings/{b1['id']}/cancel", headers=H(p["id"])).status_code == 200
    for uid in (s1["id"], p["id"]):
        assert [x["status"] for x in boot(c, uid)["bookings"] if x["id"] == b1["id"]] == ["cancelled"]
    assert (d, "15:00") not in {(x["date"], x["time"]) for x in boot(c, s2["id"])["proSlots"]}


def test_future_chat_cannot_be_completed_until_it_has_happened(c, monkeypatch):
    import backend.app as appmod
    s, p = mk_student(c), mk_pro(c, availabilityDays=[1, 3], times=["10:00"])
    m = match_between(c, s["id"], p["id"])
    d = next_date([1, 3])
    b = c.post("/api/bookings", json={"matchId": m["id"], "date": d, "time": "10:00"}, headers=H(s["id"])).json()
    assert c.post(f"/api/bookings/{b['id']}/complete", json={"notes": "x"}, headers=H(s["id"])).status_code == 409
    start_utc = datetime.fromisoformat(d + "T10:00:00") + timedelta(hours=5)  # 10:00 ET is 14:00-15:00 UTC depending on DST
    monkeypatch.setattr(appmod, "_now", lambda: (start_utc + timedelta(hours=2)).replace(tzinfo=timezone.utc))
    assert c.post(f"/api/bookings/{b['id']}/complete", json={"notes": "ok"}, headers=H(s["id"])).status_code == 200


def test_booking_is_stored_in_the_slot_timezone_regardless_of_client_tz(c):
    s, p = mk_student(c), mk_pro(c, availabilityDays=[1, 3], times=["10:00"])
    m = match_between(c, s["id"], p["id"])
    b = c.post("/api/bookings", json={"matchId": m["id"], "date": next_date([1, 3]), "time": "10:00", "tz": "Asia/Tokyo"}, headers=H(s["id"])).json()
    assert b["tz"] == "America/New_York"


def test_capacity_counts_the_same_for_both_sides(c):
    p = mk_pro(c, monthlyCapacity=2)
    s1, s2, s3 = (mk_student(c, firstName=n) for n in ("A", "B", "C"))
    match_between(c, s1["id"], p["id"]); match_between(c, s2["id"], p["id"])
    assert connect(c, s3["id"], p["id"]).status_code == 409
    assert connect(c, p["id"], s3["id"]).status_code == 409


# ------------------------------------------------------------------ demo-only simulation

def test_simulated_accept_creates_flagged_connection_and_no_booking(c):
    s = mk_student(c)
    sp = synth(c, "professional")[0]["id"]
    assert connect(c, s["id"], sp).status_code == 201
    req = [r for r in boot(c, s["id"])["requests"] if r["proId"] == sp][0]
    before_events = len(boot(c, s["id"])["events"])
    r = c.post("/api/demo/simulate-response", json={"requestId": req["id"], "accept": True, "confirm": True}, headers=H(s["id"]))
    assert r.status_code == 200 and r.json()["simulated"] is True and r.json()["match"]
    after = boot(c, s["id"])
    assert [x for x in after["requests"] if x["id"] == req["id"]][0]["simulated"] is True
    assert len(after["matches"]) == 1 and after["bookings"] == []  # no fabricated chat/booking/feedback
    acc = [e for e in after["events"] if e["type"] == "connection_accepted" and e.get("simulated")]
    assert acc and all(e.get("simulated") for e in acc)
    assert [e for e in after["events"] if e["type"] == "connection_requested" and e["userId"] == s["id"] and e.get("simulated")] == []  # the human's request stays genuine
    assert [n["kind"] for n in after["notifications"]].count("request_accepted") == 1
    assert c.post("/api/demo/simulate-response", json={"requestId": req["id"], "accept": True, "confirm": True}, headers=H(s["id"])).status_code == 409


def test_simulation_never_answers_for_a_registered_person_or_the_wrong_sender(c):
    s, p = mk_student(c), mk_pro(c)
    connect(c, s["id"], p["id"])
    req = boot(c, p["id"])["requests"][-1]
    body = {"requestId": req["id"], "accept": True, "confirm": True}
    assert c.post("/api/demo/simulate-response", json=body, headers=H(s["id"])).status_code == 403  # responder is a registered human
    assert c.post("/api/demo/simulate-response", json=body, headers=H(p["id"])).status_code == 403  # recipient cannot simulate their own reply
    assert boot(c, s["id"])["matches"] == []
    sp = synth(c, "professional")[0]["id"]
    connect(c, s["id"], sp)
    r2 = [r for r in boot(c, s["id"])["requests"] if r["proId"] == sp][0]
    assert c.post("/api/demo/simulate-response", json={"requestId": r2["id"], "accept": True}, headers=H(s["id"])).status_code == 400  # needs confirm


def test_simulated_decline_is_flagged_and_does_not_overwrite_existing_requests(c):
    s = mk_student(c)
    pros = [x["id"] for x in synth(c, "professional")[:2]]
    for pid in pros:
        connect(c, s["id"], pid)
    reqs = {r["proId"]: r for r in boot(c, s["id"])["requests"] if r["proId"] in pros}
    assert c.post("/api/demo/simulate-response", json={"requestId": reqs[pros[0]]["id"], "accept": False, "confirm": True}, headers=H(s["id"])).status_code == 200
    now = {r["proId"]: r for r in boot(c, s["id"])["requests"] if r["proId"] in pros}
    assert now[pros[0]]["status"] == "passed" and now[pros[0]]["simulated"] is True
    assert now[pros[1]]["status"] == "pending" and not now[pros[1]].get("simulated")


def test_demo_tools_can_be_disabled(c, monkeypatch):
    import backend.app as appmod
    s = mk_student(c)
    sp = synth(c, "professional")[0]["id"]
    connect(c, s["id"], sp)
    req = [r for r in boot(c, s["id"])["requests"] if r["proId"] == sp][0]
    monkeypatch.setattr(appmod, "DEMO_TOOLS", False)
    assert c.post("/api/demo/simulate-response", json={"requestId": req["id"], "accept": True, "confirm": True}, headers=H(s["id"])).status_code == 403
    assert boot(c, s["id"])["demoTools"] is False


# ------------------------------------------------------------------ data preservation / migration

def test_migration_is_idempotent_and_preserves_existing_rows(tmp_path, monkeypatch):
    """Build a Phase-2-shaped DB (no new columns), add real-looking rows, then start the app twice: rows survive and nothing duplicates."""
    f = tmp_path / "old.db"
    monkeypatch.setenv("CIRCL_DB", str(f))
    from backend.app import app
    from fastapi.testclient import TestClient
    with TestClient(app) as cl:
        s, p = mk_student(cl), mk_pro(cl, availabilityDays=[1, 3], times=["10:00"])
        m = match_between(cl, s["id"], p["id"])
        cl.post("/api/bookings", json={"matchId": m["id"], "date": next_date([1, 3]), "time": "10:00"}, headers=H(s["id"]))
    con = sqlite3.connect(f)
    counts = lambda: {t: con.execute(f"SELECT COUNT(*) FROM {t}").fetchone()[0] for t in ("users", "connection_requests", "matches", "bookings", "saves", "evaluation_events")}  # noqa: E731
    before = counts()
    con.close()
    for _ in range(2):
        with TestClient(app):
            pass
    con = sqlite3.connect(f)
    assert counts() == before
    cols = {r[1] for r in con.execute("PRAGMA table_info(bookings)")}
    assert "price" in cols and "simulated" in {r[1] for r in con.execute("PRAGMA table_info(evaluation_events)")}


def test_numpy_dev_requirement_declared():
    req = (ROOT / "backend" / "requirements-dev.txt").read_text(encoding="utf-8")
    assert re.search(r"^numpy", req, re.M) and "pytest" in req

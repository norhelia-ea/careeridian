"""Phase 3 attribution: a connection request records which method ordered the list the sender was looking at.
Backward compatible: omitted -> NULL; unknown values -> NULL; AI claims are verified against the server's own AI ledger."""
import sqlite3

from backend.ai.service import AIService, set_service
from backend.tests.test_api import H, PRO, c, dbfile, mk_student  # noqa: F401
from backend.tests.test_phase3c import Ranker, mk_pro, rank


def row(dbfile, rid):
    con = sqlite3.connect(dbfile); con.row_factory = sqlite3.Row
    try: return con.execute("SELECT rank_method, rank_position FROM connection_requests WHERE id = ?", (rid,)).fetchone()
    finally: con.close()


def test_attribution_values(c, dbfile, monkeypatch):
    monkeypatch.setenv("ANTHROPIC_API_KEY", "test-not-real"); set_service(AIService(provider=Ranker()))
    stu = mk_student(c)["id"]; pros = [mk_pro(c, i) for i in range(5)]
    def go(pro, **body): 
        r = c.post("/api/requests", json={"toUserId": pro, **body}, headers=H(stu)); assert r.status_code == 201, r.text; return r.json()["request"]
    r0 = go(pros[0]);                                                         assert r0["rankMethod"] is None and tuple(row(dbfile, r0["id"])) == (None, None)   # old clients unaffected
    r1 = go(pros[1], rankMethod="baseline", rankPosition=1);                  assert r1["rankMethod"] == "baseline" and r1["rankPosition"] == 1
    r2 = go(pros[2], rankMethod="enhanced", rankPosition=3);                  assert tuple(row(dbfile, r2["id"])) == ("enhanced", 3)
    r3 = go(pros[3], rankMethod="rule_based_fallback");                       assert row(dbfile, r3["id"])["rank_method"] == "rule_based_fallback"
    r4 = go(pros[4], rankMethod="live_ai", rankPosition=1);                   assert row(dbfile, r4["id"])["rank_method"] == "unverified"   # no AI ranking was ever served to this user


def test_live_claim_verified_and_garbage_ignored(c, dbfile, monkeypatch):
    monkeypatch.setenv("ANTHROPIC_API_KEY", "test-not-real"); set_service(AIService(provider=Ranker()))
    stu = mk_student(c)["id"]; pros = [mk_pro(c, i) for i in range(4)]
    res = rank(c, stu, pros); assert res["available"] is True and res["label"] == "live_ai"
    res2 = rank(c, stu, pros); assert res2["label"] == "cached_ai"      # same inputs -> cache (done before any request, which would change who is eligible)
    a = c.post("/api/requests", json={"toUserId": pros[0], "rankMethod": "live_ai", "rankPosition": 1}, headers=H(stu)).json()["request"]
    assert a["rankMethod"] == "live_ai"
    b = c.post("/api/requests", json={"toUserId": pros[1], "rankMethod": "cached_ai", "rankPosition": 2}, headers=H(stu)).json()["request"]
    assert b["rankMethod"] == "cached_ai" and b["rankPosition"] == 2
    g = c.post("/api/requests", json={"toUserId": pros[2], "rankMethod": "DROP TABLE", "rankPosition": 99999}, headers=H(stu)).json()["request"]
    assert g["rankMethod"] is None and g["rankPosition"] is None
    ev = sqlite3.connect(dbfile).execute("SELECT payload FROM evaluation_events WHERE type='connection_requested'").fetchall()
    assert any('"rankMethod": "live_ai"' in e[0] or '"rankMethod":"live_ai"' in e[0] for e in ev)

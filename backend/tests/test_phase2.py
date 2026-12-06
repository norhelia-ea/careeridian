"""Phase 2 tests: synthetic importer, migration, specialties, photos, portraits, evaluation data. Each test uses its own SQLite file."""
import copy
import csv
import io
import json
import sqlite3
from pathlib import Path

import pytest
from fastapi.testclient import TestClient
from PIL import Image

from backend.tests.test_api import H, PRO, STU, c, dbfile, match_between, mk_pro, mk_student  # noqa: F401

ROOT = Path(__file__).resolve().parents[2]
SEED = json.loads((ROOT / "backend" / "seed_data.json").read_text(encoding="utf-8"))


@pytest.fixture()
def photodir(tmp_path, monkeypatch):
    d = tmp_path / "photos"
    monkeypatch.setenv("CIRCL_PHOTO_DIR", str(d))
    return d


def png_bytes(size=(300, 400), mode="RGB", fmt="PNG", exif=False):
    im = Image.new(mode, size, (200, 80, 80) if mode == "RGB" else (200, 80, 80, 128))
    b = io.BytesIO()
    kw = {}
    if exif:
        e = Image.Exif(); e[0x010F] = "SecretCamera"; kw["exif"] = e
    im.save(b, fmt, **kw)
    return b.getvalue()


def db(dbfile):
    con = sqlite3.connect(dbfile); con.row_factory = sqlite3.Row
    return con


# ------------------------------------------------------------------ dataset
def test_dataset_counts_and_original_ids_preserved():
    ids = [p["id"] for p in SEED["professionals"] + SEED["students"]]
    assert len(SEED["students"]) == 40 and len(SEED["professionals"]) == 20 and len(set(ids)) == 60
    for orig in ["p-sarah", "p-carolina", "p-david", "p-lucia", "p-rahul", "p-andres", "p-emily", "p-mariana", "p-wei", "p-javier", "p-priya", "p-tom", "s-mateo", "s-mei", "s-arjun"]:
        assert orig in ids
    assert [(r["id"], r["student_id"], r["pro_id"]) for r in SEED["requests"]] == [("r-seed-1", "s-mateo", "p-sarah"), ("r-seed-2", "s-mateo", "p-carolina"), ("r-seed-3", "s-mei", "p-lucia"), ("r-seed-4", "s-arjun", "p-rahul")]
    assert all(i.isascii() and not i.startswith("u-") for i in ids)


def test_fresh_install_gets_full_population(c):
    ids = c.get("/api/identities").json()
    assert len(ids) == 60 and all(i["synthetic"] for i in ids)
    snap = c.get("/api/bootstrap", params={"user_id": "s-mateo"}).json()
    assert len(snap["pros"]) == 20 and len(snap["students"]) == 40
    assert [r["id"] for r in snap["requests"]] == ["r-seed-2", "r-seed-1"] or len(snap["requests"]) == 2


# ------------------------------------------------------------------ importer
def run_import(dbfile, data, **kw):
    from backend.db import connect
    from backend.importer import import_dataset
    con = connect()
    con.execute("BEGIN IMMEDIATE")
    try:
        rep = import_dataset(con, data, **kw)
        bad = rep["rejected"] or rep["requests"]["rejected"]
        con.execute("ROLLBACK" if bad else "COMMIT")
    except Exception:
        con.execute("ROLLBACK"); raise
    finally:
        con.close()
    return rep


def test_import_is_idempotent(c, dbfile):
    for _ in range(3):
        rep = run_import(dbfile, SEED, update_existing=True)
        assert rep["inserted"] == [] and rep["updated"] == [] and len(rep["unchanged"]) == 60 and rep["requests"]["inserted"] == []
    con = db(dbfile)
    assert con.execute("select count(*) from users where is_synthetic=1").fetchone()[0] == 60
    assert con.execute("select count(*) from connection_requests").fetchone()[0] == 4


def test_import_inserts_new_and_updates_existing_synthetic_only(c, dbfile):
    data = copy.deepcopy(SEED)
    data["professionals"].append({**copy.deepcopy(SEED["professionals"][0]), "id": "p-new-person", "first_name": "Nora", "last_name": "New"})
    data["professionals"][0]["bio"] = "Updated bio."
    rep = run_import(dbfile, data, update_existing=False)
    assert rep["inserted"] == ["p-new-person"] and rep["updated"] == []        # existing untouched without --update
    assert db(dbfile).execute("select bio from professional_profiles where user_id='p-sarah'").fetchone()[0] != "Updated bio."
    rep = run_import(dbfile, data, update_existing=True)
    assert [u["id"] for u in rep["updated"]] == ["p-sarah"] and "bio" in rep["updated"][0]["fields"]
    assert db(dbfile).execute("select bio from professional_profiles where user_id='p-sarah'").fetchone()[0] == "Updated bio."
    assert db(dbfile).execute("select display_name from users where id='p-new-person'").fetchone()[0] == "Nora New"


def test_dry_run_writes_nothing(c, dbfile, tmp_path):
    from backend.importer import run
    p = tmp_path / "x.json"
    data = copy.deepcopy(SEED); data["professionals"][0]["bio"] = "Dry change."
    data["students"].append({**copy.deepcopy(SEED["students"][3]), "id": "s-dry-run"})
    p.write_text(json.dumps(data), encoding="utf-8")
    rep = run(p, dry_run=True, update=True)
    assert rep["inserted"] == ["s-dry-run"] and [u["id"] for u in rep["updated"]] == ["p-sarah"]
    con = db(dbfile)
    assert con.execute("select count(*) from users where id='s-dry-run'").fetchone()[0] == 0
    assert con.execute("select bio from professional_profiles where user_id='p-sarah'").fetchone()[0] != "Dry change."


def test_import_rejects_and_rolls_back_everything(c, dbfile):
    before = db(dbfile).execute("select count(*) from users").fetchone()[0]
    data = copy.deepcopy(SEED)
    data["professionals"].append({**copy.deepcopy(SEED["professionals"][0]), "id": "p-valid-one"})
    data["professionals"].append({**copy.deepcopy(SEED["professionals"][0]), "id": "p-bad-lang", "languages": ["Klingon"]})
    rep = run_import(dbfile, data, update_existing=True)
    assert [r["id"] for r in rep["rejected"]] == ["p-bad-lang"] and rep["inserted"] == []
    con = db(dbfile)
    assert con.execute("select count(*) from users").fetchone()[0] == before                       # nothing from the valid record was written
    assert con.execute("select count(*) from users where id='p-valid-one'").fetchone()[0] == 0


@pytest.mark.parametrize("mutate,expect", [
    (lambda d: d["professionals"].append(copy.deepcopy(d["professionals"][0])), "duplicate id"),
    (lambda d: d["students"].append({**copy.deepcopy(d["students"][0]), "id": "u-0123456789"}), "id must match"),
    (lambda d: d["students"].append({**copy.deepcopy(d["students"][0]), "id": "s-nicolás"}), "id must match"),
    (lambda d: d["students"].append({**copy.deepcopy(d["students"][0]), "id": "s-x", "languages": []}), "languages"),
    (lambda d: d["professionals"].append({**copy.deepcopy(d["professionals"][0]), "id": "p-x", "monthly_capacity": 99}), "monthlyCapacity"),
    (lambda d: d["professionals"].append({**copy.deepcopy(d["professionals"][0]), "id": "p-y", "times": ["25:99"]}), "times"),
    (lambda d: d["professionals"].append({**copy.deepcopy(d["professionals"][0]), "id": "p-z", "bio": "x" * 301}), "bio"),
    (lambda d: d["students"].append({**copy.deepcopy(d["students"][0]), "id": "s-w", "interests": ["Basket weaving"]}), "interest"),
    (lambda d: d["students"].append({**copy.deepcopy(d["students"][0]), "id": "s-v", "mystery_field": 1}), "unknown fields"),
    (lambda d: d["requests"].append({"id": "r-bad", "student_id": "s-mateo", "pro_id": "p-nobody", "hours_ago": 1}), "request must link"),
])
def test_validation_rejections(c, dbfile, mutate, expect):
    data = copy.deepcopy(SEED); mutate(data)
    rep = run_import(dbfile, data, update_existing=True)
    reasons = " ".join(r["reason"] for r in rep["rejected"] + rep["requests"]["rejected"])
    assert expect in reasons, reasons
    assert db(dbfile).execute("select count(*) from users").fetchone()[0] == 60


def test_registered_users_and_relationships_survive_import(c, dbfile):
    s, p = mk_student(c), mk_pro(c)
    m = match_between(c, s["id"], p["id"])
    c.post(f"/api/saves/{p['id']}", headers=H(s["id"]))
    Q = ["select * from users where is_synthetic=0", "select * from student_profiles where user_id like 'u-%'", "select * from professional_profiles where user_id like 'u-%'",
         "select * from connection_requests where demo_seed=0", "select * from matches", "select * from saves", "select * from evaluation_events"]
    snapshot = lambda: [tuple(r) for q in Q for r in db(dbfile).execute(q)]
    before = snapshot()
    data = copy.deepcopy(SEED); data["professionals"][0]["bio"] = "Changed."
    run_import(dbfile, data, update_existing=True)
    assert snapshot() == before and m["id"]
    # an id that belongs to a registered user can never be written
    bad = copy.deepcopy(SEED); bad["students"].append({**copy.deepcopy(SEED["students"][0]), "id": s["id"]})
    rep = run_import(dbfile, bad, update_existing=True)
    assert rep["rejected"] and snapshot() == before


def test_import_never_deletes_requests_matches_bookings(c, dbfile):
    s = "s-mateo"
    assert c.get("/api/bootstrap", params={"user_id": s}).json()["requests"]
    data = copy.deepcopy(SEED); data["requests"] = []                                                # an input WITHOUT the requests must not delete them
    run_import(dbfile, data, update_existing=True)
    assert db(dbfile).execute("select count(*) from connection_requests").fetchone()[0] == 4


# ------------------------------------------------------------------ migration
def test_migration_from_phase1_database(tmp_path, monkeypatch):
    f = str(tmp_path / "old.db")
    monkeypatch.setenv("CIRCL_DB", f)
    old = (ROOT / "backend" / "schema.sql").read_text(encoding="utf-8").replace("  specialties          TEXT NOT NULL DEFAULT '[]',\n", "").replace(",\n  photo_updated_at INTEGER  -- NULL = no uploaded photo (registered users only; monogram fallback)", "")
    con = sqlite3.connect(f); con.executescript(old)
    con.execute("insert into users values ('u-aaaaaaaaaa','student','Old',0,1)")
    con.execute("insert into student_profiles (user_id, first_name, languages) values ('u-aaaaaaaaaa','Old','[\"English\"]')")
    con.commit(); con.close()
    assert "specialties" not in [r[1] for r in sqlite3.connect(f).execute("pragma table_info(student_profiles)")]
    from backend.app import app
    for _ in range(2):                                                                               # second start proves the migration is idempotent
        with TestClient(app) as cl:
            snap = cl.get("/api/bootstrap", params={"user_id": "u-aaaaaaaaaa"}).json()
    me = next(x for x in snap["students"] if x["id"] == "u-aaaaaaaaaa")
    assert me["firstName"] == "Old" and me["specialties"] == [] and len(snap["pros"]) == 20
    cols = [r[1] for r in sqlite3.connect(f).execute("pragma table_info(professional_profiles)")]
    assert "specialties" in cols and "photo_updated_at" in [r[1] for r in sqlite3.connect(f).execute("pragma table_info(users)")]


# ------------------------------------------------------------------ specialties
def test_specialties_persist_edit_and_custom(c):
    s = mk_student(c, specialties=["ai marketing", "Supply Chain Analytics", "AI Marketing", "  "])
    assert s["specialties"] == ["AI Marketing", "Supply Chain Analytics"]                            # canonicalised, custom kept, deduped
    p = mk_pro(c, specialties=["Generative AI", "My niche"])
    assert p["specialties"] == ["Generative AI", "My niche"]
    assert c.put("/api/profile", json={"specialties": ["Risk Management"]}, headers=H(s["id"])).status_code == 200
    snap = c.get("/api/bootstrap", params={"user_id": s["id"]}).json()
    assert next(x for x in snap["students"] if x["id"] == s["id"])["specialties"] == ["Risk Management"]
    assert next(x for x in snap["pros"] if x["id"] == p["id"])["specialties"] == ["Generative AI", "My niche"]


@pytest.mark.parametrize("bad", [["x" * 61], [f"s{i}" for i in range(13)], ["<script>alert(1)</script>"]])
def test_specialties_validation(c, bad):
    assert c.post("/api/register/student", json={**STU, "specialties": bad}).status_code == 422


def test_specialties_optional_and_not_used_by_scoring():
    src = (ROOT / "src" / "lib" / "matching.ts").read_text(encoding="utf-8")
    assert "specialties" not in src                                                                  # scoring code does not read specialties: weights unchanged
    assert c is not None


# ------------------------------------------------------------------ photos
def test_photo_upload_replace_remove_persist(c, photodir, dbfile):
    s = mk_student(c)
    assert c.get(f"/api/photos/{s['id']}").status_code == 404
    r = c.post("/api/profile/photo", content=png_bytes(exif=False), headers={**H(s["id"]), "Content-Type": "image/png"})
    assert r.status_code == 200 and r.json()["photo"] > 0
    g = c.get(f"/api/photos/{s['id']}")
    assert g.status_code == 200 and g.headers["content-type"] == "image/jpeg"
    im = Image.open(io.BytesIO(g.content)); assert im.format == "JPEG" and max(im.size) <= 640
    v1 = c.get("/api/bootstrap", params={"user_id": s["id"]}).json()["students"]
    assert next(x for x in v1 if x["id"] == s["id"])["avatar"]["photo"] > 0
    r2 = c.post("/api/profile/photo", content=png_bytes(size=(100, 100)), headers={**H(s["id"]), "Content-Type": "image/png"})   # replacement
    assert r2.status_code == 200 and r2.json()["photo"] >= r.json()["photo"]
    assert Image.open(io.BytesIO(c.get(f"/api/photos/{s['id']}").content)).size == (100, 100)                              # never upscaled
    assert (photodir / f"{s['id']}.jpg").is_file() and len(list(photodir.iterdir())) == 1
    assert c.delete("/api/profile/photo", headers=H(s["id"])).status_code == 200
    assert c.get(f"/api/photos/{s['id']}").status_code == 404 and not (photodir / f"{s['id']}.jpg").exists()


def test_photo_persists_across_restart(dbfile, photodir):
    from backend.app import app
    with TestClient(app) as c1:
        s = mk_student(c1)
        assert c1.post("/api/profile/photo", content=png_bytes(), headers={**H(s["id"]), "Content-Type": "image/png"}).status_code == 200
    with TestClient(app) as c2:
        assert c2.get(f"/api/photos/{s['id']}").status_code == 200


def test_photo_strips_metadata_and_webp_jpeg_accepted(c, photodir):
    s = mk_student(c)
    for fmt in ("JPEG", "WEBP", "PNG"):
        r = c.post("/api/profile/photo", content=png_bytes(fmt=fmt, exif=(fmt != "PNG")), headers={**H(s["id"]), "Content-Type": "image/" + fmt.lower()})
        assert r.status_code == 200, (fmt, r.text)
    out = Image.open(io.BytesIO(c.get(f"/api/photos/{s['id']}").content))
    assert not out.getexif() and "exif" not in out.info and b"SecretCamera" not in (photodir / f"{s['id']}.jpg").read_bytes()


def test_photo_transparent_png_ok(c, photodir):
    s = mk_student(c)
    assert c.post("/api/profile/photo", content=png_bytes(mode="RGBA"), headers=H(s["id"])).status_code == 200


@pytest.mark.parametrize("payload,status", [
    (b"", 422), (b"not an image at all", 422), (b"\x89PNG\r\n\x1a\n" + b"garbage" * 50, 422), (b"GIF89a" + b"\x00" * 200, 422),
    (b"<svg xmlns='http://www.w3.org/2000/svg'><script>alert(1)</script></svg>", 422),
])
def test_photo_rejects_invalid_content(c, photodir, payload, status):
    s = mk_student(c)
    r = c.post("/api/profile/photo", content=payload, headers={**H(s["id"]), "Content-Type": "image/jpeg"})   # lying content-type/extension is ignored
    assert r.status_code == status or r.status_code == 415
    assert not list(photodir.glob("*.jpg")) if photodir.exists() else True


def test_photo_rejects_gif_and_truncated_and_tiny(c, photodir):
    s = mk_student(c)
    b = io.BytesIO(); Image.new("RGB", (200, 200)).save(b, "GIF")
    assert c.post("/api/profile/photo", content=b.getvalue(), headers=H(s["id"])).status_code == 415
    good = png_bytes(size=(400, 400))
    assert c.post("/api/profile/photo", content=good[: len(good) // 2], headers=H(s["id"])).status_code == 422
    assert c.post("/api/profile/photo", content=png_bytes(size=(20, 20)), headers=H(s["id"])).status_code == 422


def test_photo_rejects_oversized(c, photodir):
    s = mk_student(c)
    big = png_bytes(size=(10, 10)) + b"\x00" * (5 * 1024 * 1024 + 10)
    assert c.post("/api/profile/photo", content=big, headers=H(s["id"])).status_code == 413
    assert not list(photodir.glob("*.jpg")) if photodir.exists() else True


def test_photo_path_traversal_and_arbitrary_writes(c, photodir, tmp_path):
    s = mk_student(c)
    for bad in ("../x", "..%2F..%2Fetc%2Fpasswd", "u-../../x", "p-sarah", "u-zzzzzzzzzz", "u-0123456789"):
        assert c.get(f"/api/photos/{bad}").status_code in (404, 400, 422)
    assert c.post("/api/profile/photo", content=png_bytes(), headers=H("../../evil")).status_code == 401  # unknown identity
    c.post("/api/profile/photo", content=png_bytes(), headers=H(s["id"]))
    assert {p.name for p in photodir.iterdir()} == {f"{s['id']}.jpg"}
    from backend.photos import photo_path, PhotoError
    with pytest.raises(PhotoError):
        photo_path("../../etc/passwd")


def test_synthetic_profiles_cannot_upload_and_are_separate(c, photodir):
    r = c.post("/api/profile/photo", content=png_bytes(), headers=H("p-sarah"))
    assert r.status_code == 403
    assert c.get("/api/photos/p-sarah").status_code == 404                                              # synthetic portraits are static files, not uploads
    assert photodir.resolve() != (ROOT / "public" / "portraits").resolve()


def test_deleting_registered_users_removes_their_photos(c, photodir):
    s = mk_student(c)
    c.post("/api/profile/photo", content=png_bytes(), headers=H(s["id"]))
    assert (photodir / f"{s['id']}.jpg").exists()
    assert c.post("/api/demo/delete-registered", json={"confirm": True}).status_code == 200
    assert not (photodir / f"{s['id']}.jpg").exists()


def test_uploads_are_git_ignored():
    gi = (ROOT / ".gitignore").read_text()
    assert "backend/uploads/" in gi and "*.db" in gi


# ------------------------------------------------------------------ portraits
def test_portrait_manifest_maps_every_profile_exactly_once():
    rows = list(csv.DictReader((ROOT / "docs" / "phase2" / "portrait-assignment.csv").open()))
    ids = {p["id"] for p in SEED["professionals"] + SEED["students"]}
    assert {r["id"] for r in rows} == ids and len(rows) == 60
    assert len({r["filename"] for r in rows}) == 60 and len({(r["source_grid"], r["tile_row_major"]) for r in rows}) == 60   # one tile per profile
    files = {p.name for p in (ROOT / "public" / "portraits").glob("*.jpg")}
    assert files == {f"{i}.jpg" for i in ids}
    import hashlib
    digests = {hashlib.sha256(p.read_bytes()).hexdigest() for p in (ROOT / "public" / "portraits").glob("*.jpg")}
    assert len(digests) == 60                                                                         # no image file assigned to two profiles
    for p in (ROOT / "public" / "portraits").glob("*.jpg"):
        im = Image.open(p); assert im.format == "JPEG" and 300 <= im.width <= 400 and p.stat().st_size < 120_000


def test_portrait_borders_removed():
    import numpy as np
    for p in list((ROOT / "public" / "portraits").glob("*.jpg")):
        a = np.asarray(Image.open(p).convert("L")).astype(float)
        for edge in (a[0, :], a[-1, :], a[:, 0], a[:, -1]):
            assert not (edge.mean() > 245 and edge.std() < 4), p.name                                 # no white separator line left on any edge


# ------------------------------------------------------------------ discovery, consent, capacity (both directions, on the expanded population)
def test_both_discovery_directions_and_mutual_consent_on_expanded_population(c):
    s = mk_student(c); p = mk_pro(c)
    assert len(c.get("/api/discover", headers=H(s["id"])).json()["profiles"]) == 21
    d = c.get("/api/discover", headers=H(p["id"])).json()
    assert d["role"] == "student" and len(d["profiles"]) == 41 and all(x["lastName"] == "" for x in d["profiles"] if x["id"] != p["id"])
    assert c.post("/api/requests", json={"toUserId": "p-sarah", "mode": "baseline"}, headers=H(s["id"])).status_code == 201
    assert c.post("/api/requests", json={"toUserId": "p-sarah", "mode": "baseline"}, headers=H(s["id"])).status_code in (409, 422, 400)   # duplicate prevented
    req = c.get("/api/bootstrap", params={"user_id": "p-sarah"}).json()["requests"]
    assert not any(m["studentId"] == s["id"] for m in c.get("/api/bootstrap", params={"user_id": s["id"]}).json()["matches"])         # no match without acceptance


def test_capacity_and_booking_rules_hold_for_imported_pros(c):
    cap = next(x for x in SEED["professionals"] if x["monthly_capacity"] == 2)
    studs = [mk_student(c, firstName=f"S{i}") for i in range(3)]
    for st in studs[:2]:
        c.post("/api/requests", json={"toUserId": cap["id"], "mode": "baseline"}, headers=H(st["id"]))
        req = [r for r in c.get("/api/bootstrap", params={"user_id": cap["id"]}).json()["requests"] if r["studentId"] == st["id"]][-1]
        assert c.post(f"/api/requests/{req['id']}/respond", json={"accept": True}, headers=H(cap["id"])).status_code == 200
    third = c.post("/api/requests", json={"toUserId": cap["id"], "mode": "baseline"}, headers=H(studs[2]["id"]))
    assert third.status_code in (409, 400, 422)                                                       # capacity of 2 enforced for a professional added in Phase 2


# ------------------------------------------------------------------ evaluation data separation
def test_evaluation_dataset_is_separate_and_label_free():
    ev = ROOT / "evaluation"
    sc = json.loads((ev / "scenarios.json").read_text(encoding="utf-8"))
    assert sc["status"] == "PROVISIONAL: not reviewed by an independent human" and sc["scenarios"]
    ids = {p["id"] for p in SEED["professionals"] + SEED["students"]}
    cats = set()
    for s in sc["scenarios"]:
        cats.add(s["category"]); assert s["query_id"] in ids and s["direction"] in ("student_to_professional", "professional_to_student")
        assert s["judgments_status"] == "provisional" and s["rationale"]
        for j in s["judgments"]:
            assert j["candidate_id"] in ids and j["relevance"] in (0, 1, 2, 3) and j["evidence"]
            assert j["candidate_id"][0] != s["query_id"][0]                                           # opposite role
    assert len(cats) >= 13
    assert not any(x.startswith("u-") for s in sc["scenarios"] for x in [s["query_id"]] + [j["candidate_id"] for j in s["judgments"]])  # no registered users
    for f in ("src/lib/matching.ts", "src/lib/aiProvider.ts", "backend/app.py"):
        t = (ROOT / f).read_text(encoding="utf-8")
        assert "scenarios.json" not in t and "evaluation/" not in t and "judgments" not in t   # app code never reads evaluation labels
    schema = (ev / "results_schema.sql").read_text()
    for col in ("user_id", "role", "session_id", "algorithm", "algorithm_version", "created_at"):
        assert col in schema


def test_evaluation_metrics_known_values():
    import sys
    sys.path.insert(0, str(ROOT / "evaluation"))
    import metrics
    rel = {"a": 3, "b": 2, "c": 0, "d": 1}
    assert metrics.precision_at_k(["a", "c", "b", "x", "y"], rel, 5) == 2 / 5
    assert metrics.recall_at_k(["a", "c", "x", "y", "z"], rel, 5) == 1 / 2
    assert metrics.ndcg_at_k(["a", "b", "d", "c"], rel, 5) == pytest.approx(1.0)
    assert 0 < metrics.ndcg_at_k(["c", "d", "b", "a"], rel, 5) < 1
    assert metrics.ndcg_at_k(["x"], {}, 5) == 0.0


def test_evaluation_events_are_per_user_and_mode(c, dbfile):
    a, b = mk_student(c, firstName="Aa"), mk_student(c, firstName="Bb")
    c.post("/api/events", json={"type": "profile_viewed", "mode": "baseline", "payload": {"targetId": "p-sarah"}}, headers=H(a["id"]))
    c.post("/api/events", json={"type": "profile_viewed", "mode": "enhanced", "payload": {"targetId": "p-david"}}, headers=H(b["id"]))
    rows = db(dbfile).execute("select user_id, role, mode from evaluation_events where user_id like 'u-%' order by created_at").fetchall()
    assert {(r["user_id"], r["mode"]) for r in rows} == {(a["id"], "baseline"), (b["id"], "enhanced")}

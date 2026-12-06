"""Transactional, idempotent importer for SYNTHETIC profiles (snake_case JSON, same shape as backend/seed_data.json).

    python -m backend.importer FILE.json --dry-run          # validate + report, write nothing
    python -m backend.importer FILE.json                    # insert new synthetic profiles/requests only
    python -m backend.importer FILE.json --update           # also update existing SYNTHETIC profiles whose data changed

Guarantees: the whole file is validated before anything is written; any rejection (or error) rolls everything back; registered users
(is_synthetic = 0, ids starting with "u-") can never be inserted, updated or deleted; requests, matches, bookings, saves, passes and
evaluation history are never deleted or modified; repeating an import changes nothing (no duplicates).
"""
from __future__ import annotations

import argparse
import json
import re
import sqlite3
import sys
from pathlib import Path

from pydantic import ValidationError

from .db import connect, jd, jl, now_ms

HERE = Path(__file__).parent
ID_RE = {"student": re.compile(r"^s-[a-z0-9]+(-[a-z0-9]+)*$"), "professional": re.compile(r"^p-[a-z0-9]+(-[a-z0-9]+)*$")}

# snake_case JSON key -> (camelCase model field)
def _camel(k: str) -> str:
    a, *rest = k.split("_")
    return a + "".join(w.capitalize() for w in rest)


def load_dataset(path: Path | None = None) -> dict:
    return json.loads((path or HERE / "seed_data.json").read_text(encoding="utf-8"))


def _model_columns(role: str):
    from . import app as A  # lazy: avoids a circular import at module load
    return (A.StudentIn, A.STUDENT_COLS, "student_profiles") if role == "student" else (A.ProIn, A.PRO_COLS, "professional_profiles")


def _normalise(role: str, rec: dict) -> tuple[dict, dict]:
    """Validate with the SAME models the API uses. Returns (clean camelCase dict, column values)."""
    from . import app as A
    model, cols, _ = _model_columns(role)
    body = {}
    for k, v in rec.items():
        if k in ("id", "avatar_color"):
            continue
        body[_camel(k)] = v
    unknown = [k for k in body if k not in cols]
    if unknown:
        raise ValueError(f"unknown fields: {unknown}")
    clean = model(**body).model_dump()
    A._check_lang_pref_plain(clean["languages"], clean["preferredLanguage"], clean["preferSameLanguage"])
    values = {c: A._val(kind, clean[f]) for f, (c, kind) in cols.items()}
    values["avatar_color"] = rec.get("avatar_color") or "#6850C9"
    if not re.fullmatch(r"#[0-9a-fA-F]{6}", values["avatar_color"]):
        raise ValueError("avatar_color must be #RRGGBB")
    return clean, values


def import_dataset(con: sqlite3.Connection, data: dict, *, update_existing: bool = False, dry_run: bool = False) -> dict:
    """Run inside the caller's transaction. In dry-run mode nothing is written. Returns a report; raises nothing for bad records
    (they are listed in report['rejected'] and NOTHING is written when any exist)."""
    rep = {"inserted": [], "updated": [], "unchanged": [], "rejected": [], "requests": {"inserted": [], "unchanged": [], "rejected": []}, "dry_run": dry_run}
    seen: dict[str, str] = {}
    prepared: list[tuple[str, str, dict, dict]] = []
    for role, key in (("professional", "professionals"), ("student", "students")):
        for rec in data.get(key, []):
            rid = rec.get("id", "")
            if rid in seen:
                rep["rejected"].append({"id": rid, "reason": "duplicate id in input"})
                continue
            seen[rid] = role
            if not isinstance(rid, str) or not ID_RE[role].match(rid):
                rep["rejected"].append({"id": rid, "reason": f"id must match {ID_RE[role].pattern} (ASCII, prefix {'s-' if role == 'student' else 'p-'}; 'u-' is reserved for registered users)"})
                continue
            row = con.execute("SELECT role, is_synthetic FROM users WHERE id = ?", (rid,)).fetchone()
            if row and not row["is_synthetic"]:
                rep["rejected"].append({"id": rid, "reason": "id belongs to a registered (non-synthetic) user; refusing to modify it"})
                continue
            if row and row["role"] != role:
                rep["rejected"].append({"id": rid, "reason": f"existing synthetic user has role {row['role']}"})
                continue
            try:
                clean, values = _normalise(role, rec)
            except (ValidationError, ValueError) as e:
                msg = "; ".join(f"{'.'.join(map(str, x['loc']))}: {x['msg']}" for x in e.errors()) if isinstance(e, ValidationError) else str(e)
                rep["rejected"].append({"id": rid, "reason": msg})
                continue
            prepared.append((role, rid, rec, values))
    # requests: both ends must be synthetic people (in this file or already in the DB)
    reqs = []
    for r in data.get("requests", []):
        sid, pid, rid = r.get("student_id"), r.get("pro_id"), r.get("id")
        def synth(uid, role):
            if seen.get(uid) == role:
                return True
            x = con.execute("SELECT role, is_synthetic FROM users WHERE id = ?", (uid,)).fetchone()
            return bool(x and x["is_synthetic"] and x["role"] == role)
        if not rid or not synth(sid, "student") or not synth(pid, "professional"):
            rep["requests"]["rejected"].append({"id": rid, "reason": "request must link an existing/imported synthetic student and professional"})
            continue
        reqs.append(r)
    if any(x["id"] in {y["id"] for y in rep["rejected"]} for x in [{"id": q["student_id"]} for q in reqs] + [{"id": q["pro_id"]} for q in reqs]):
        rep["requests"]["rejected"].append({"id": "*", "reason": "request references a rejected profile"})
    if rep["rejected"] or rep["requests"]["rejected"]:
        return rep  # validate everything first; write nothing
    if dry_run:
        # Report what WOULD happen (read-only)
        for role, rid, rec, values in prepared:
            _classify(con, role, rid, values, rep, update_existing, write=False)
        for r in reqs:
            exists = con.execute("SELECT 1 FROM connection_requests WHERE id = ? OR (student_id = ? AND pro_id = ?)", (r["id"], r["student_id"], r["pro_id"])).fetchone()
            rep["requests"]["unchanged" if exists else "inserted"].append(r["id"])
        return rep
    now = now_ms()
    for role, rid, rec, values in prepared:
        _classify(con, role, rid, values, rep, update_existing, write=True, now=now, rec=rec)
    for r in reqs:
        exists = con.execute("SELECT 1 FROM connection_requests WHERE id = ? OR (student_id = ? AND pro_id = ?)", (r["id"], r["student_id"], r["pro_id"])).fetchone()
        if exists:
            rep["requests"]["unchanged"].append(r["id"])
            continue
        con.execute("INSERT INTO connection_requests (id, student_id, pro_id, initiated_by, status, mode, demo_seed, created_at) VALUES (?,?,?,?,?,?,1,?)",
                    (r["id"], r["student_id"], r["pro_id"], "student", "pending", "enhanced", now - int(r.get("hours_ago", 0)) * 3600_000))
        rep["requests"]["inserted"].append(r["id"])
    return rep


def _classify(con, role, rid, values, rep, update_existing, write, now=0, rec=None):
    _, _, table = _model_columns(role)
    cur = con.execute(f"SELECT * FROM {table} WHERE user_id = ?", (rid,)).fetchone()
    display = (f'{rec["first_name"]} {rec.get("last_name", "")}'.strip() if role == "professional" else rec["first_name"]) if rec else None
    if cur is None:
        rep["inserted"].append(rid)
        if write:
            con.execute("INSERT OR IGNORE INTO users (id, role, display_name, is_synthetic, created_at) VALUES (?,?,?,1,?)", (rid, role, display, now))
            cols = {"user_id": rid, **values}
            con.execute(f"INSERT INTO {table} ({','.join(cols)}) VALUES ({','.join('?' * len(cols))})", list(cols.values()))
        return
    changed = {c: v for c, v in values.items() if _differs(cur[c], v)}
    if not changed:
        rep["unchanged"].append(rid)
        return
    if not update_existing:
        rep["unchanged"].append(rid)  # exists; update not requested -> left exactly as is
        return
    rep["updated"].append({"id": rid, "fields": sorted(changed)})
    if write:
        con.execute(f"UPDATE {table} SET {', '.join(c + ' = ?' for c in changed)} WHERE user_id = ?", [*changed.values(), rid])
        if display:
            con.execute("UPDATE users SET display_name = ? WHERE id = ? AND is_synthetic = 1", (display, rid))


def _differs(stored, new) -> bool:
    if isinstance(new, str) and new[:1] in "[{" and isinstance(stored, str):
        try:
            return json.loads(stored) != json.loads(new)
        except ValueError:
            pass
    return stored != new


def run(path: Path, *, dry_run: bool, update: bool, db: str | None = None) -> dict:
    """Dry-run executes the real import against a temporary COPY of the database, so the report is exact and the real file is untouched."""
    import os
    import tempfile
    from .db import db_path, migrate, HERE as DBHERE
    if db:
        os.environ["CIRCL_DB"] = db
    target = db_path()
    tmpdir = None
    if dry_run:
        tmpdir = tempfile.TemporaryDirectory()
        copy = str(Path(tmpdir.name) / "dry.db")
        if Path(target).exists():
            src = sqlite3.connect(f"file:{target}?mode=ro", uri=True)
            dst = sqlite3.connect(copy)
            src.backup(dst); src.close(); dst.close()
        os.environ["CIRCL_DB"] = copy
    try:
        Path(db_path()).parent.mkdir(parents=True, exist_ok=True)
        con = connect()
        try:
            con.executescript((DBHERE / "schema.sql").read_text(encoding="utf-8"))  # CREATE IF NOT EXISTS only
            con.execute("BEGIN IMMEDIATE")
            try:
                migrate(con)
                rep = import_dataset(con, load_dataset(path), update_existing=update)
                bad = rep["rejected"] or rep["requests"]["rejected"]
                con.execute("ROLLBACK" if bad else "COMMIT")
            except Exception:
                con.execute("ROLLBACK")
                raise
            rep["dry_run"] = dry_run
            return rep
        finally:
            con.close()
    finally:
        if dry_run:
            os.environ["CIRCL_DB"] = target
            tmpdir.cleanup()


def main(argv=None) -> int:
    ap = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    ap.add_argument("file", nargs="?", default=str(HERE / "seed_data.json"))
    ap.add_argument("--dry-run", action="store_true")
    ap.add_argument("--update", action="store_true", help="update existing SYNTHETIC profiles whose data differs")
    ap.add_argument("--db", help="database path (default: CIRCL_DB or backend/circl.db)")
    a = ap.parse_args(argv)
    rep = run(Path(a.file), dry_run=a.dry_run, update=a.update, db=a.db)
    print(json.dumps({"dry_run": rep["dry_run"], "inserted": len(rep["inserted"]), "updated": len(rep["updated"]), "unchanged": len(rep["unchanged"]),
                      "rejected": rep["rejected"], "requests": {k: (len(v) if k != "rejected" else v) for k, v in rep["requests"].items()}}, indent=2, ensure_ascii=False))
    if a.dry_run or rep["updated"]:
        print("updated detail:", json.dumps(rep["updated"][:20], ensure_ascii=False))
    return 1 if (rep["rejected"] or rep["requests"]["rejected"]) else 0


if __name__ == "__main__":
    sys.exit(main())

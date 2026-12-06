"""SQLite access for Circl. Local, file-based, no external services."""
import json
import os
import sqlite3
import time
import uuid
from pathlib import Path

HERE = Path(__file__).parent


def db_path() -> str:
    return os.environ.get("CIRCL_DB", str(HERE / "circl.db"))


def connect() -> sqlite3.Connection:
    # Autocommit mode: transactions are explicit (see get_con in app.py). check_same_thread=False because FastAPI runs a request's
    # dependency and its endpoint on different worker threads; each request still owns its own connection.
    con = sqlite3.connect(db_path(), timeout=15, check_same_thread=False, isolation_level=None)
    con.row_factory = sqlite3.Row
    con.execute("PRAGMA foreign_keys = ON")
    con.execute("PRAGMA busy_timeout = 15000")
    con.execute("PRAGMA journal_mode = WAL")  # readers never block the writer
    return con


def now_ms() -> int:
    return int(time.time() * 1000)


def new_id(prefix: str) -> str:
    return f"{prefix}-{uuid.uuid4().hex[:10]}"


def jd(v) -> str:
    return json.dumps(v, ensure_ascii=False)


def jl(s):
    return json.loads(s) if s else []


def seed_requests(con: sqlite3.Connection) -> None:
    """Pre-loaded demo requests between SYNTHETIC people only. INSERT OR IGNORE: never overwrites."""
    seed = json.loads((HERE / "seed_data.json").read_text(encoding="utf-8"))
    now = now_ms()
    for r in seed["requests"]:
        con.execute(
            "INSERT OR IGNORE INTO connection_requests (id, student_id, pro_id, initiated_by, status, mode, demo_seed, created_at)"
            " VALUES (?,?,?,?,?,?,1,?)",
            (r["id"], r["student_id"], r["pro_id"], "student", "pending", "enhanced", now - r["hours_ago"] * 3600_000),
        )


def seed_synthetic(con: sqlite3.Connection) -> None:
    """Insert the synthetic demo people if missing. Existing rows are never modified."""
    seed = json.loads((HERE / "seed_data.json").read_text(encoding="utf-8"))
    now = now_ms()
    for p in seed["professionals"]:
        name = f'{p["first_name"]} {p["last_name"]}'
        con.execute("INSERT OR IGNORE INTO users (id, role, display_name, is_synthetic, created_at) VALUES (?,?,?,1,?)", (p["id"], "professional", name, now))
        con.execute(
            "INSERT OR IGNORE INTO professional_profiles (user_id, first_name, last_name, title, industry, field, years, bio, can_help, interested_in,"
            " interests, transition_from, languages, preferred_language, prefer_same_language, availability_days, times, monthly_capacity, price, avatar_color)"
            " VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?)",
            (p["id"], p["first_name"], p["last_name"], p["title"], p["industry"], p["field"], p["years"], p["bio"], jd(p["can_help"]), p["interested_in"],
             jd(p["interests"]), jd(p["transition_from"]), jd(p["languages"]), p["preferred_language"], int(p["prefer_same_language"]),
             jd(p["availability_days"]), jd(p["times"]), p["monthly_capacity"], p["price"], p["avatar_color"]),
        )
    for s in seed["students"]:
        con.execute("INSERT OR IGNORE INTO users (id, role, display_name, is_synthetic, created_at) VALUES (?,?,?,1,?)", (s["id"], "student", s["first_name"], now))
        con.execute(
            "INSERT OR IGNORE INTO student_profiles (user_id, first_name, university, level, field_of_study, background, background_field, interests, goals,"
            " wants_to_learn, languages, preferred_language, prefer_same_language, avatar_color) VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?,?)",
            (s["id"], s["first_name"], s["university"], s["level"], s["field_of_study"], s["background"], s["background_field"], jd(s["interests"]),
             jd(s["goals"]), s["wants_to_learn"], jd(s["languages"]), s["preferred_language"], int(s["prefer_same_language"]), s["avatar_color"]),
        )
    seed_requests(con)


def init_db() -> None:
    Path(db_path()).parent.mkdir(parents=True, exist_ok=True)
    con = connect()
    try:
        con.executescript((HERE / "schema.sql").read_text(encoding="utf-8"))
        con.execute("BEGIN IMMEDIATE")
        try:
            if not con.execute("SELECT 1 FROM users WHERE is_synthetic = 1 LIMIT 1").fetchone():
                seed_synthetic(con)
            con.execute("COMMIT")
        except Exception:
            con.execute("ROLLBACK")
            raise
    finally:
        con.close()

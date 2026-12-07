"""SQLite access for Careeridian. Local, file-based, no external services."""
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


def _columns(con: sqlite3.Connection, table: str) -> set[str]:
    return {r["name"] for r in con.execute(f"PRAGMA table_info({table})")}


def migrate(con: sqlite3.Connection) -> list[str]:
    """Additive, idempotent migrations for databases created by earlier phases. Never drops or rewrites data."""
    done: list[str] = []
    wanted = [
        ("student_profiles", "specialties", "TEXT NOT NULL DEFAULT '[]'"),
        ("professional_profiles", "specialties", "TEXT NOT NULL DEFAULT '[]'"),
        ("users", "photo_updated_at", "INTEGER"),
        ("student_profiles", "learn_topics", "TEXT NOT NULL DEFAULT '[]'"),
        ("student_profiles", "people_to_meet", "TEXT NOT NULL DEFAULT '[]'"),   # Phase 3.1
        ("bookings", "price", "INTEGER"),
        ("connection_requests", "simulated_response", "INTEGER NOT NULL DEFAULT 0"),
        ("evaluation_events", "simulated", "INTEGER NOT NULL DEFAULT 0"),
        ("connection_requests", "rank_method", "TEXT"),      # Phase 3: ordering method behind the list the sender was looking at (NULL = unknown/older)
        ("connection_requests", "rank_position", "INTEGER"),  # 1-based position of the target in that list
    ]
    for table, col, ddl in wanted:
        if col not in _columns(con, table):
            con.execute(f"ALTER TABLE {table} ADD COLUMN {col} {ddl}")
            done.append(f"{table}.{col}")
    return done


def seed_requests(con: sqlite3.Connection) -> None:
    """Pre-loaded demo requests between SYNTHETIC people only (used by 'reset activity'). INSERT OR IGNORE: never overwrites."""
    seed = json.loads((HERE / "seed_data.json").read_text(encoding="utf-8"))
    now = now_ms()
    for r in seed["requests"]:
        con.execute(
            "INSERT OR IGNORE INTO connection_requests (id, student_id, pro_id, initiated_by, status, mode, demo_seed, created_at)"
            " VALUES (?,?,?,?,?,?,1,?)",
            (r["id"], r["student_id"], r["pro_id"], "student", "pending", "enhanced", now - r["hours_ago"] * 3600_000),
        )


def init_db() -> None:
    """Create/upgrade the schema, then make sure the bundled synthetic population exists.
    Fresh install: everything is inserted. Existing database: only MISSING synthetic profiles/requests are inserted (INSERT-only);
    nothing existing is modified. To refresh existing synthetic profiles use `python -m backend.importer --update` (explicit)."""
    from .importer import import_dataset, load_dataset
    Path(db_path()).parent.mkdir(parents=True, exist_ok=True)
    con = connect()
    try:
        con.executescript((HERE / "schema.sql").read_text(encoding="utf-8"))
        con.execute("BEGIN IMMEDIATE")
        try:
            migrate(con)
            report = import_dataset(con, load_dataset(), update_existing=False)
            if report["rejected"]:
                raise RuntimeError(f"Bundled seed dataset is invalid: {report['rejected'][:3]}")
            con.execute("COMMIT")
        except Exception:
            con.execute("ROLLBACK")
            raise
    finally:
        con.close()

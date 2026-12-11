"""Careeridian API (FastAPI + SQLite).

Identity model: LOCAL DEMO IDENTITIES. Registration creates a persistent user record; requests identify the acting
user with an `X-User-Id` header. There are no passwords or tokens, so this is NOT secure authentication and must not
be used in production. JSON uses camelCase to match the frontend types.
"""
import json
import os
import re
import sqlite3
from datetime import date as _date, datetime, timezone
from zoneinfo import ZoneInfo
from typing import Any, Literal, Optional

from contextlib import asynccontextmanager

from fastapi import Depends, FastAPI, Header, HTTPException, Request
from fastapi.middleware.cors import CORSMiddleware
from fastapi.routing import APIRoute
from starlette.concurrency import run_in_threadpool
from pydantic import BaseModel, Field, field_validator

from .db import connect, init_db, jd, jl, new_id, now_ms, seed_requests
from . import photos as photostore

INTERESTS = ["Data Analytics", "Business Intelligence", "Finance", "Technology", "Marketing", "Consulting", "Product Management", "Other industries"]
GOALS = ["Explore career paths", "Understand the U.S. job market", "Learn about an industry", "Improve professional communication", "Build meaningful connections", "Explore career transitions"]
LANGUAGES = ["English", "Spanish", "Mandarin", "Hindi", "Korean", "Portuguese", "French", "Arabic"]
BACKGROUND_FIELDS = ["Finance", "Marketing", "Technology", "Consulting", "Data Analytics", "Healthcare", "Education", "Other industries"]
TIME_WINDOWS = ["morning", "afternoon", "evening"]
MEETING_FORMATS = ["", "video", "phone", "in-person"]
EVENT_TYPES = {
    "profile_viewed", "profile_passed", "profile_saved", "connection_requested", "connection_accepted", "connection_passed", "match_created",
    "coffee_chat_scheduled", "coffee_chat_rescheduled", "coffee_chat_cancelled", "coffee_chat_completed", "topics_viewed", "topics_regenerated",
    "follow_up_created", "mode_changed", "survey",
}
# Phase 2.2 onboarding instrumentation. Payloads are whitelisted below: counts, enums and durations only, never free text.
ONBOARDING_EVENTS = {"onboarding_started", "onboarding_step_completed", "profile_method_selected", "topic_suggestions_shown", "topic_suggestions_selected",
                     "topic_custom_added", "registration_completed",
                     "resume_consent_shown", "resume_consent_given", "resume_processing_attempted", "resume_extraction_succeeded", "resume_extraction_failed",
                     "resume_suggestions_reviewed", "resume_suggestions_accepted", "resume_suggestions_rejected", "career_intent_selected"}
ONBOARDING_PAYLOAD_KEYS = {"attempt": "id", "step": "int", "total": "int", "method": ("manual", "resume"), "role": ("student", "professional"),
                           "shown": "int", "selected": "int", "custom": "int", "durationMs": "int", "lang": ("en", "es"),
                           "accepted": "int", "rejected": "int", "edited": "int", "source": ("live", "cache", "fallback"), "reason": "id", "intents": "int"}
SUGGESTED_SPECIALTIES = ["AI Marketing", "Consumer Insights", "Brand Strategy", "Customer Segmentation", "Growth Marketing", "Marketing Analytics",
                         "Customer Experience", "Generative AI", "Machine Learning", "Business Intelligence", "Financial Analytics", "Risk Management",
                         "ESG and Sustainability", "Entrepreneurship", "Product Strategy", "Digital Transformation", "International Development"]
MODES = ("baseline", "enhanced")
PALETTE = ["#6850C9", "#29223E", "#4A5A86", "#3B6B5A", "#B45F7A", "#8A5A36"]
TIME_RE = re.compile(r"^([01]\d|2[0-3]):[0-5]\d$")
# Professionals' weekly times are interpreted in this IANA zone (U.S. MVP). Bookings store it, so every viewer sees the same instant.
SLOT_TZ = "America/New_York"
# Demo-only tools (simulating replies from SYNTHETIC professionals). Set CIRCL_DEMO_TOOLS=0 to disable them entirely.
DEMO_TOOLS = os.environ.get("CIRCL_DEMO_TOOLS", "1") != "0"
# Destructive demo maintenance ("reset activity", "delete registered users"). On locally; the hosted image sets it to 0 (403 + hidden in the UI).
DEMO_MAINTENANCE = os.environ.get("CAREERIDIAN_DEMO_MAINTENANCE", "1") != "0"


def _now() -> datetime:
    """Current UTC time. A single seam so tests can fix the clock."""
    return datetime.now(timezone.utc)

@asynccontextmanager
async def lifespan(_app):
    init_db()
    yield


_PUBLIC = os.environ.get("CAREERIDIAN_PUBLIC_HARDENING", "0") == "1"   # hosted public demo: no interactive API docs
app = FastAPI(title="Careeridian API", version="3.1.0-phase2.1", lifespan=lifespan,
              docs_url=None if _PUBLIC else "/docs", redoc_url=None if _PUBLIC else "/redoc", openapi_url=None if _PUBLIC else "/openapi.json")
app.add_middleware(CORSMiddleware, allow_origins=["http://localhost:5173", "http://127.0.0.1:5173"], allow_methods=["*"], allow_headers=["*"])
# Hosted demo (Render): server-side access protection. Inactive unless CAREERIDIAN_ACCESS_PASSWORD / CAREERIDIAN_REQUIRE_AUTH are set (see backend/deploy.py).
from .deploy import AccessMiddleware  # noqa: E402
app.add_middleware(AccessMiddleware)


def get_con(request: Request) -> sqlite3.Connection:
    """One connection and one explicit transaction per request. Writers take the write lock up front (BEGIN IMMEDIATE) so concurrent
    requests queue instead of failing with 'database is locked'; readers get a consistent snapshot. The commit happens in TxRoute,
    BEFORE the response is sent (a yield-dependency would commit after the client already has its answer)."""
    con = connect()
    try:
        con.execute("BEGIN" if request.method == "GET" else "BEGIN IMMEDIATE")
    except BaseException:
        con.close()
        raise
    request.state.con = con
    return con


class TxRoute(APIRoute):
    """Commits the request's transaction before the response leaves the server, and rolls back on any error (including 4xx)."""

    def get_route_handler(self):
        original = super().get_route_handler()

        async def handler(request: Request):
            request.state.con = None
            try:
                response = await original(request)
            except BaseException:
                await run_in_threadpool(_finish, getattr(request.state, "con", None), False)
                raise
            await run_in_threadpool(_finish, getattr(request.state, "con", None), True)
            return response
        return handler


def _finish(con: Optional[sqlite3.Connection], commit: bool) -> None:
    if con is None:
        return
    try:
        if con.in_transaction:
            con.execute("COMMIT" if commit else "ROLLBACK")
    finally:
        con.close()


app.router.route_class = TxRoute

from .ai_routes import router as ai_router  # noqa: E402  (Phase 3 AI endpoints; own connections, no request-wide transaction)
app.include_router(ai_router)


# ---------------------------------------------------------------- helpers

def _list(vals: list[str], allowed: Optional[list[str]] = None, maxn: int = 16, maxlen: int = 80, label: str = "value") -> list[str]:
    out: list[str] = []
    for v in vals:
        v = (v or "").strip()
        if not v:
            continue
        if len(v) > maxlen:
            raise ValueError(f"{label} too long")
        if allowed is not None and v not in allowed:
            raise ValueError(f"unknown {label}: {v}")
        if v not in out:
            out.append(v)
    if len(out) > maxn:
        raise ValueError(f"too many {label}s")
    return out


def _specialties(vals: list[str]) -> list[str]:
    """Optional free-form tags. Suggested ones are canonicalised (case-insensitive); custom ones are kept. Deduplicated case-insensitively."""
    canon = {x.lower(): x for x in SUGGESTED_SPECIALTIES}
    out: list[str] = []
    seen: set[str] = set()
    for v in vals:
        v = re.sub(r"\s+", " ", (v or "")).strip()
        if not v:
            continue
        if len(v) > 60:
            raise ValueError("specialty too long (max 60 characters)")
        if re.search(r"[<>\x00-\x1f]", v):
            raise ValueError("specialty contains invalid characters")
        v = canon.get(v.lower(), v)
        if v.lower() not in seen:
            seen.add(v.lower())
            out.append(v)
    if len(out) > 12:
        raise ValueError("too many specialties (max 12)")
    return out


def _topics(vals: list[str], maxn: int = 12, maxlen: int = 80) -> list[str]:
    """Free-form topic chips (what a student wants to learn about). Trimmed, validated, de-duplicated case-insensitively."""
    out: list[str] = []
    seen: set[str] = set()
    for v in vals:
        v = re.sub(r"\s+", " ", (v or "")).strip()
        if not v:
            continue
        if len(v) > maxlen:
            raise ValueError(f"topic too long (max {maxlen} characters)")
        if re.search(r"[<>\x00-\x1f]", v):
            raise ValueError("topic contains invalid characters")
        if v.lower() not in seen:
            seen.add(v.lower())
            out.append(v)
    if len(out) > maxn:
        raise ValueError(f"too many topics (max {maxn})")
    return out


def _color(uid: str) -> str:
    return PALETTE[sum(ord(c) for c in uid) % len(PALETTE)]


def month_start_ms() -> int:
    n = _now()
    return int(datetime(n.year, n.month, 1, tzinfo=timezone.utc).timestamp() * 1000)


class StudentIn(BaseModel):
    firstName: str = Field(min_length=1, max_length=60)
    lastName: str = Field(default="", max_length=60)
    university: str = Field(default="", max_length=120)
    level: str = Field(default="Master's", max_length=40)
    fieldOfStudy: str = Field(default="", max_length=120)
    background: str = Field(default="", max_length=300)
    backgroundField: str = ""
    interests: list[str] = []
    goals: list[str] = []
    wantsToLearn: str = Field(default="", max_length=300)
    networkingObjectives: str = Field(default="", max_length=500)
    specialties: list[str] = []
    learnTopics: list[str] = []
    peopleToMeet: list[str] = []
    languages: list[str] = Field(min_length=1)
    preferredLanguage: str = ""
    preferSameLanguage: bool = False
    availabilityDays: list[int] = []
    timeWindows: list[str] = []
    meetingFormat: str = ""

    @field_validator("learnTopics", "peopleToMeet")
    @classmethod
    def _lt(cls, v): return _topics(v)

    @field_validator("firstName")
    @classmethod
    def _fn(cls, v: str) -> str:
        v = v.strip()
        if not v:
            raise ValueError("firstName required")
        return v

    @field_validator("interests")
    @classmethod
    def _i(cls, v): return _list(v, INTERESTS, label="interest")

    @field_validator("specialties")
    @classmethod
    def _sp(cls, v): return _specialties(v)

    @field_validator("goals")
    @classmethod
    def _g(cls, v): return _list(v, GOALS, label="goal")

    @field_validator("languages")
    @classmethod
    def _l(cls, v):
        out = _list(v, LANGUAGES, label="language")
        if not out:
            raise ValueError("at least one language")
        return out

    @field_validator("backgroundField")
    @classmethod
    def _bf(cls, v):
        if v and v not in BACKGROUND_FIELDS:
            raise ValueError("unknown backgroundField")
        return v

    @field_validator("availabilityDays")
    @classmethod
    def _d(cls, v):
        if any(d < 0 or d > 6 for d in v):
            raise ValueError("days must be 0-6")
        return sorted(set(v))

    @field_validator("timeWindows")
    @classmethod
    def _w(cls, v): return _list(v, TIME_WINDOWS, label="time window")

    @field_validator("meetingFormat")
    @classmethod
    def _m(cls, v):
        if v not in MEETING_FORMATS:
            raise ValueError("unknown meetingFormat")
        return v


class ProIn(BaseModel):
    firstName: str = Field(min_length=1, max_length=60)
    lastName: str = Field(default="", max_length=60)
    title: str = Field(min_length=1, max_length=120)
    industry: str = Field(min_length=1, max_length=120)
    field: str
    years: int = Field(ge=0, le=60)
    background: str = Field(default="", max_length=400)
    bio: str = Field(default="", max_length=300)
    expertise: list[str] = []
    canHelp: list[str] = Field(min_length=1)
    interestedIn: str = Field(default="", max_length=300)
    interests: list[str] = []
    transitionFrom: list[str] = []
    networkingObjectives: str = Field(default="", max_length=500)
    specialties: list[str] = []
    languages: list[str] = Field(min_length=1)
    preferredLanguage: str = ""
    preferSameLanguage: bool = False
    availabilityDays: list[int] = Field(min_length=1)
    times: list[str] = Field(min_length=1)
    monthlyCapacity: int = Field(ge=1, le=20)
    price: int = Field(default=0, ge=0, le=200)

    @field_validator("firstName", "title", "industry")
    @classmethod
    def _req(cls, v: str) -> str:
        v = v.strip()
        if not v:
            raise ValueError("required")
        return v

    @field_validator("field")
    @classmethod
    def _f(cls, v):
        if v not in INTERESTS:
            raise ValueError("unknown functional area")
        return v

    @field_validator("interests")
    @classmethod
    def _i(cls, v): return _list(v, INTERESTS, label="interest")

    @field_validator("specialties")
    @classmethod
    def _sp(cls, v): return _specialties(v)

    @field_validator("transitionFrom")
    @classmethod
    def _t(cls, v): return _list(v, BACKGROUND_FIELDS, label="field")

    @field_validator("expertise", "canHelp")
    @classmethod
    def _free(cls, v): return _list(v, None, maxn=12, maxlen=80, label="topic")

    @field_validator("languages")
    @classmethod
    def _l(cls, v):
        out = _list(v, LANGUAGES, label="language")
        if not out:
            raise ValueError("at least one language")
        return out

    @field_validator("availabilityDays")
    @classmethod
    def _d(cls, v):
        if any(d < 0 or d > 6 for d in v):
            raise ValueError("days must be 0-6")
        return sorted(set(v))

    @field_validator("times")
    @classmethod
    def _tm(cls, v):
        out = sorted(set(v))
        if not out or len(out) > 16 or any(not TIME_RE.match(t) for t in out):
            raise ValueError("times must be HH:MM")
        return out


# camelCase field -> (column, kind). Only these columns can be updated through PUT /api/profile.
STUDENT_COLS = {
    "firstName": ("first_name", "s"), "lastName": ("last_name", "s"), "university": ("university", "s"), "level": ("level", "s"),
    "fieldOfStudy": ("field_of_study", "s"), "background": ("background", "s"), "backgroundField": ("background_field", "s"),
    "interests": ("interests", "j"), "goals": ("goals", "j"), "wantsToLearn": ("wants_to_learn", "s"), "networkingObjectives": ("networking_objectives", "s"), "specialties": ("specialties", "j"), "learnTopics": ("learn_topics", "j"), "peopleToMeet": ("people_to_meet", "j"),
    "languages": ("languages", "j"), "preferredLanguage": ("preferred_language", "s"), "preferSameLanguage": ("prefer_same_language", "b"),
    "availabilityDays": ("availability_days", "j"), "timeWindows": ("time_windows", "j"), "meetingFormat": ("meeting_format", "s"),
}
PRO_COLS = {
    "firstName": ("first_name", "s"), "lastName": ("last_name", "s"), "title": ("title", "s"), "industry": ("industry", "s"), "field": ("field", "s"),
    "years": ("years", "i"), "background": ("background", "s"), "bio": ("bio", "s"), "expertise": ("expertise", "j"), "canHelp": ("can_help", "j"),
    "interestedIn": ("interested_in", "s"), "interests": ("interests", "j"), "transitionFrom": ("transition_from", "j"),
    "networkingObjectives": ("networking_objectives", "s"), "specialties": ("specialties", "j"), "languages": ("languages", "j"), "preferredLanguage": ("preferred_language", "s"),
    "preferSameLanguage": ("prefer_same_language", "b"), "availabilityDays": ("availability_days", "j"), "times": ("times", "j"),
    "monthlyCapacity": ("monthly_capacity", "i"), "price": ("price", "i"),
}


def _val(kind: str, v: Any):
    return jd(v) if kind == "j" else int(bool(v)) if kind == "b" else int(v) if kind == "i" else v


def _check_lang_pref_plain(languages: list[str], preferred: str, prefer_same: bool) -> None:
    if preferred and preferred not in languages:
        raise ValueError("preferredLanguage must be one of the spoken languages")
    if prefer_same and not preferred:
        raise ValueError("preferSameLanguage requires a preferredLanguage")


def _check_lang_pref(languages: list[str], preferred: str, prefer_same: bool) -> None:
    if preferred and preferred not in languages:
        raise HTTPException(422, "preferredLanguage must be one of the spoken languages")
    if prefer_same and not preferred:
        raise HTTPException(422, "preferSameLanguage requires a preferredLanguage")


# ---------------------------------------------------------------- serializers

def student_out(r: sqlite3.Row, self_view: bool = False, synthetic: bool = False, photo: int = 0) -> dict:
    return {
        "id": r["user_id"], "role": "student", "firstName": r["first_name"], "lastName": r["last_name"] if self_view else "",
        "university": r["university"], "level": r["level"], "fieldOfStudy": r["field_of_study"], "background": r["background"],
        "backgroundField": r["background_field"], "interests": jl(r["interests"]), "goals": jl(r["goals"]), "wantsToLearn": r["wants_to_learn"],
        "networkingObjectives": r["networking_objectives"], "languages": jl(r["languages"]), "preferredLanguage": r["preferred_language"],
        "preferSameLanguage": bool(r["prefer_same_language"]), "availabilityDays": jl(r["availability_days"]), "timeWindows": jl(r["time_windows"]),
        "meetingFormat": r["meeting_format"], "specialties": jl(r["specialties"]), "learnTopics": jl(r["learn_topics"]), "peopleToMeet": jl(r["people_to_meet"]), "avatar": {"top": r["avatar_color"], "photo": photo}, "synthetic": synthetic,
    }


def pro_out(r: sqlite3.Row, synthetic: bool = False, photo: int = 0) -> dict:
    return {
        "id": r["user_id"], "role": "professional", "firstName": r["first_name"], "lastName": r["last_name"], "title": r["title"],
        "industry": r["industry"], "field": r["field"], "years": r["years"], "background": r["background"], "bio": r["bio"],
        "expertise": jl(r["expertise"]), "canHelp": jl(r["can_help"]), "interestedIn": r["interested_in"], "interests": jl(r["interests"]),
        "transitionFrom": jl(r["transition_from"]), "networkingObjectives": r["networking_objectives"], "languages": jl(r["languages"]),
        "preferredLanguage": r["preferred_language"], "preferSameLanguage": bool(r["prefer_same_language"]), "availabilityDays": jl(r["availability_days"]),
        "times": jl(r["times"]), "monthlyCapacity": r["monthly_capacity"], "price": r["price"], "specialties": jl(r["specialties"]), "avatar": {"top": r["avatar_color"], "photo": photo}, "synthetic": synthetic,
    }


def request_out(r: sqlite3.Row) -> dict:
    return {"id": r["id"], "studentId": r["student_id"], "proId": r["pro_id"], "initiatedBy": r["initiated_by"], "status": r["status"],
            "mode": r["mode"], "rankMethod": r["rank_method"], "rankPosition": r["rank_position"], "demoSeed": bool(r["demo_seed"]), "simulated": bool(r["simulated_response"]), "createdAt": r["created_at"], "respondedAt": r["responded_at"]}


def match_out(r: sqlite3.Row) -> dict:
    return {"id": r["id"], "studentId": r["student_id"], "proId": r["pro_id"], "createdAt": r["created_at"], "coachVariant": r["coach_variant"],
            "celebrated": {"student": bool(r["celebrated_student"]), "professional": bool(r["celebrated_pro"])}}


def booking_out(r: sqlite3.Row) -> dict:
    return {"id": r["id"], "matchId": r["match_id"], "studentId": r["student_id"], "proId": r["pro_id"], "date": r["date"], "time": r["time"], "tz": r["tz"],
            "status": r["status"], "notes": r["notes"], "reflection": r["reflection"], "followUpDraft": r["follow_up_draft"],
            "reminderDate": r["reminder_date"], "createdAt": r["created_at"],
            # agreed at booking time; never follows later changes to the professional's price. NULL (legacy booking) is shown as free.
            "price": r["price"] if r["price"] is not None else 0, "priceRecorded": r["price"] is not None}


# ---------------------------------------------------------------- core rules

class Actor(BaseModel):
    id: str
    role: Literal["student", "professional"]


def actor(x_user_id: Optional[str] = Header(default=None), con: sqlite3.Connection = Depends(get_con)) -> Actor:
    if not x_user_id:
        raise HTTPException(401, "Missing X-User-Id (demo identity)")
    u = con.execute("SELECT id, role FROM users WHERE id = ?", (x_user_id,)).fetchone()
    if not u:
        raise HTTPException(401, "Unknown demo identity")
    return Actor(id=u["id"], role=u["role"])


def log_event(con: sqlite3.Connection, user_id: Optional[str], role: Optional[str], type_: str, mode: str = "baseline", payload: Optional[dict] = None, simulated: bool = False) -> None:
    con.execute("INSERT INTO evaluation_events (id, user_id, role, type, mode, payload, created_at, simulated) VALUES (?,?,?,?,?,?,?,?)",
                (new_id("e"), user_id, role, type_, mode if mode in MODES else "baseline", jd(payload or {}), now_ms(), int(simulated)))


def notify(con: sqlite3.Connection, user_id: str, kind: str, ref: str, payload: Optional[dict] = None) -> None:
    """In-app notification. UNIQUE(user_id, kind, ref) + INSERT OR IGNORE = a repeated action can never produce a duplicate."""
    con.execute("INSERT OR IGNORE INTO notifications (id, user_id, kind, ref, payload, created_at) VALUES (?,?,?,?,?,?)",
                (new_id("n"), user_id, kind, ref, jd(payload or {}), now_ms()))


def notification_out(r: sqlite3.Row) -> dict:
    return {"id": r["id"], "kind": r["kind"], "ref": r["ref"], "payload": json.loads(r["payload"]), "createdAt": r["created_at"], "read": r["read_at"] is not None}


def pro_matches_this_month(con: sqlite3.Connection, pro_id: str) -> int:
    return con.execute("SELECT COUNT(*) c FROM matches WHERE pro_id = ? AND created_at >= ?", (pro_id, month_start_ms())).fetchone()["c"]


def pro_at_capacity(con: sqlite3.Connection, pro_id: str) -> bool:
    cap = con.execute("SELECT monthly_capacity c FROM professional_profiles WHERE user_id = ?", (pro_id,)).fetchone()
    return bool(cap) and pro_matches_this_month(con, pro_id) >= cap["c"]


def eligible_ids(con: sqlite3.Connection, uid: str, role: str) -> list[str]:
    """Counterparts this user may still contact: opposite role, no existing request/match with them, not passed, pro not at capacity."""
    if role == "student":
        rows = con.execute(
            "SELECT p.user_id FROM professional_profiles p WHERE p.user_id NOT IN (SELECT pro_id FROM connection_requests WHERE student_id = ?)"
            " AND p.user_id NOT IN (SELECT target_id FROM passes WHERE user_id = ?)", (uid, uid)).fetchall()
        return [r["user_id"] for r in rows if not pro_at_capacity(con, r["user_id"])]
    if pro_at_capacity(con, uid):
        return []
    rows = con.execute(
        "SELECT s.user_id FROM student_profiles s WHERE s.user_id NOT IN (SELECT student_id FROM connection_requests WHERE pro_id = ?)"
        " AND s.user_id NOT IN (SELECT target_id FROM passes WHERE user_id = ?)", (uid, uid)).fetchall()
    return [r["user_id"] for r in rows]


def _accept(con: sqlite3.Connection, req: sqlite3.Row, acting: Actor, mode: str, simulated: bool = False) -> dict:
    if pro_at_capacity(con, req["pro_id"]):
        raise HTTPException(409, "This professional has reached their monthly capacity")
    if con.execute("SELECT 1 FROM matches WHERE student_id = ? AND pro_id = ?", (req["student_id"], req["pro_id"])).fetchone():
        raise HTTPException(409, "Already matched")
    t = now_ms()
    con.execute("UPDATE connection_requests SET status = 'accepted', responded_at = ?, simulated_response = ? WHERE id = ?", (t, int(simulated), req["id"]))
    mid = new_id("m")
    con.execute("INSERT INTO matches (id, student_id, pro_id, created_at) VALUES (?,?,?,?)", (mid, req["student_id"], req["pro_id"], t))
    log_event(con, acting.id, acting.role, "connection_accepted", mode, {"requestId": req["id"]}, simulated)
    log_event(con, acting.id, acting.role, "match_created", mode, {"studentId": req["student_id"], "proId": req["pro_id"]}, simulated)
    # tell whoever sent the request that it was accepted (the acceptor already knows)
    initiator = req["student_id"] if req["initiated_by"] == "student" else req["pro_id"]
    notify(con, initiator, "request_accepted", req["id"], {"byId": acting.id, "matchId": mid, "simulated": simulated})
    return match_out(con.execute("SELECT * FROM matches WHERE id = ?", (mid,)).fetchone())


# ---------------------------------------------------------------- routes: health, identities, registration

def _git_build() -> str:
    """Short commit of the code this process loaded (diagnostic only; 'unknown' when git is unavailable)."""
    import subprocess
    try:
        return subprocess.run(["git", "rev-parse", "--short", "HEAD"], cwd=os.path.dirname(os.path.dirname(os.path.abspath(__file__))), capture_output=True, text=True, timeout=3).stdout.strip() or "unknown"
    except Exception:  # noqa: BLE001
        return "unknown"


_BUILD = _git_build()   # fixed at process start: if it differs from `git log -1`, the API is running outdated code


@app.get("/api/health")
def health():
    from .ai.config import get_config
    return {"ok": True, "service": "careeridian-api", "auth": "demo identities only (not secure authentication)", "liveAI": get_config().configured,
            "build": _BUILD, "promptVersion": "3.1.1"}


@app.get("/api/identities")
def identities(con: sqlite3.Connection = Depends(get_con)):
    rows = con.execute("SELECT id, role, display_name, is_synthetic, created_at FROM users ORDER BY is_synthetic DESC, created_at").fetchall()
    return [{"id": r["id"], "role": r["role"], "name": r["display_name"], "synthetic": bool(r["is_synthetic"])} for r in rows]


KEY_RE = re.compile(r"^[A-Za-z0-9_-]{8,64}$")


def _existing_registration(con: sqlite3.Connection, key: Optional[str], role: str) -> Optional[str]:
    """Idempotent registration: the same key (a double click, a retry, a resubmitted form) always maps to the SAME profile."""
    if not key:
        return None
    if not KEY_RE.match(key):
        raise HTTPException(422, "Invalid idempotency key")
    r = con.execute("SELECT k.user_id, u.role FROM registration_keys k JOIN users u ON u.id = k.user_id WHERE k.key = ?", (key,)).fetchone()
    if r and r["role"] != role:
        raise HTTPException(409, "That registration key was used for another role")
    return r["user_id"] if r else None


def _remember_key(con: sqlite3.Connection, key: Optional[str], uid: str) -> None:
    if key:
        con.execute("INSERT INTO registration_keys (key, user_id, created_at) VALUES (?,?,?)", (key, uid, now_ms()))


def _registration_open(con: sqlite3.Connection) -> None:
    """Hosted public demo only: a ceiling on registered profiles (the database is ephemeral). No cap locally."""
    from .deploy import max_registered_users
    cap = max_registered_users()
    if cap and con.execute("SELECT COUNT(*) c FROM users WHERE is_synthetic = 0").fetchone()["c"] >= cap:
        raise HTTPException(503, "This public demo has reached its limit of registered profiles. Please use 'Explore the demo' with a built-in profile.")


@app.post("/api/register/student", status_code=201)
def register_student(body: StudentIn, con: sqlite3.Connection = Depends(get_con), x_idempotency_key: Optional[str] = Header(default=None)):
    prior = _existing_registration(con, x_idempotency_key, "student")
    if not prior:
        _registration_open(con)
    if prior:
        return student_out(con.execute("SELECT * FROM student_profiles WHERE user_id = ?", (prior,)).fetchone(), self_view=True)
    _check_lang_pref(body.languages, body.preferredLanguage, body.preferSameLanguage)
    uid = new_id("u")
    con.execute("INSERT INTO users (id, role, display_name, is_synthetic, created_at) VALUES (?,?,?,0,?)", (uid, "student", body.firstName, now_ms()))
    _remember_key(con, x_idempotency_key, uid)
    d = body.model_dump()
    cols = {c: _val(k, d[f]) for f, (c, k) in STUDENT_COLS.items()}
    cols.update(user_id=uid, avatar_color=_color(uid))
    con.execute(f"INSERT INTO student_profiles ({','.join(cols)}) VALUES ({','.join('?' * len(cols))})", list(cols.values()))
    return student_out(con.execute("SELECT * FROM student_profiles WHERE user_id = ?", (uid,)).fetchone(), self_view=True)


@app.post("/api/register/professional", status_code=201)
def register_professional(body: ProIn, con: sqlite3.Connection = Depends(get_con), x_idempotency_key: Optional[str] = Header(default=None)):
    prior = _existing_registration(con, x_idempotency_key, "professional")
    if not prior:
        _registration_open(con)
    if prior:
        return pro_out(con.execute("SELECT * FROM professional_profiles WHERE user_id = ?", (prior,)).fetchone())
    _check_lang_pref(body.languages, body.preferredLanguage, body.preferSameLanguage)
    uid = new_id("u")
    con.execute("INSERT INTO users (id, role, display_name, is_synthetic, created_at) VALUES (?,?,?,0,?)", (uid, "professional", body.firstName, now_ms()))
    _remember_key(con, x_idempotency_key, uid)
    d = body.model_dump()
    cols = {c: _val(k, d[f]) for f, (c, k) in PRO_COLS.items()}
    cols.update(user_id=uid, avatar_color=_color(uid))
    con.execute(f"INSERT INTO professional_profiles ({','.join(cols)}) VALUES ({','.join('?' * len(cols))})", list(cols.values()))
    return pro_out(con.execute("SELECT * FROM professional_profiles WHERE user_id = ?", (uid,)).fetchone())


class LookupIn(BaseModel):
    firstName: str = Field(min_length=1, max_length=60)
    lastName: str = Field(default="", max_length=60)


@app.post("/api/signin/lookup")
def signin_lookup(body: LookupIn, con: sqlite3.Connection = Depends(get_con)):
    """Returning-user flow of the LOCAL PROTOTYPE. The person types the name they registered with; only exact (case-insensitive) matches of
    REGISTERED profiles come back, as {id, role, name}. Nothing is listed unless it was typed. This is a convenience lookup, NOT authentication:
    anyone who knows or guesses a name can open that local profile (see docs/phase2-2). Synthetic demo people are never returned here."""
    fn, ln = body.firstName.strip().lower(), body.lastName.strip().lower()
    if not fn:
        raise HTTPException(422, "firstName required")
    out = []
    for r in con.execute("SELECT id, role, display_name FROM users WHERE is_synthetic = 0 AND lower(display_name) = ? ORDER BY created_at", (fn,)):
        last = con.execute(f"SELECT last_name FROM {'student_profiles' if r['role'] == 'student' else 'professional_profiles'} WHERE user_id = ?", (r["id"],)).fetchone()
        stored = (last["last_name"] if last else "").strip().lower()
        if ln and stored and stored != ln:
            continue
        out.append({"id": r["id"], "role": r["role"], "name": r["display_name"]})
        if len(out) >= 5:
            break
    return {"matches": out}


class OnboardingEventIn(BaseModel):
    type: str
    payload: dict = {}


def _clean_onboarding_payload(p: dict) -> dict:
    """Keeps only whitelisted keys with the expected shape. Anything else (free text, names, resume content) is dropped, never stored."""
    out: dict = {}
    for k, kind in ONBOARDING_PAYLOAD_KEYS.items():
        v = p.get(k)
        if v is None:
            continue
        if kind == "id" and isinstance(v, str) and KEY_RE.match(v):
            out[k] = v
        elif kind == "int" and isinstance(v, int) and not isinstance(v, bool) and 0 <= v <= 86_400_000:
            out[k] = v
        elif isinstance(kind, tuple) and v in kind:
            out[k] = v
    return out


@app.post("/api/onboarding/events", status_code=201)
def onboarding_event(body: OnboardingEventIn, con: sqlite3.Connection = Depends(get_con), x_user_id: Optional[str] = Header(default=None)):
    """Registration funnel events. Works before an account exists (no identity), and after it for registration_completed. Never stores free text."""
    if body.type not in ONBOARDING_EVENTS:
        raise HTTPException(422, "Unknown onboarding event type")
    uid, role = None, None
    if x_user_id:
        u = con.execute("SELECT id, role, is_synthetic FROM users WHERE id = ?", (x_user_id,)).fetchone()
        if u and not u["is_synthetic"]:
            uid, role = u["id"], u["role"]
    payload = _clean_onboarding_payload(body.payload)
    log_event(con, uid, role or payload.get("role"), body.type, "baseline", payload)
    return {"ok": True}


@app.get("/api/vocab")
def vocab():
    return {"interests": INTERESTS, "goals": GOALS, "languages": LANGUAGES, "backgroundFields": BACKGROUND_FIELDS, "suggestedSpecialties": SUGGESTED_SPECIALTIES}


@app.put("/api/profile")
def update_profile(body: dict, who: Actor = Depends(actor), con: sqlite3.Connection = Depends(get_con)):
    """Partial update of the acting user's OWN profile. Unknown fields are rejected; values are validated with the registration models."""
    table, cols, model = (("student_profiles", STUDENT_COLS, StudentIn) if who.role == "student" else ("professional_profiles", PRO_COLS, ProIn))
    unknown = [k for k in body if k not in cols]
    if unknown:
        raise HTTPException(422, f"Unknown or read-only fields: {unknown}")
    cur = con.execute(f"SELECT * FROM {table} WHERE user_id = ?", (who.id,)).fetchone()
    current = student_out(cur, True) if who.role == "student" else pro_out(cur)
    merged = {k: current[k] for k in cols}
    merged.update(body)
    try:
        clean = model(**merged).model_dump()
    except Exception as e:  # pydantic ValidationError -> 422 with readable message
        raise HTTPException(422, str(e))
    _check_lang_pref(clean["languages"], clean["preferredLanguage"], clean["preferSameLanguage"])
    sets = {cols[k][0]: _val(cols[k][1], clean[k]) for k in body}
    if sets:
        con.execute(f"UPDATE {table} SET {', '.join(c + ' = ?' for c in sets)} WHERE user_id = ?", [*sets.values(), who.id])
        if "firstName" in body:
            con.execute("UPDATE users SET display_name = ? WHERE id = ?", (clean["firstName"], who.id))
    return {"ok": True}


# ---------------------------------------------------------------- routes: snapshot & discovery

def snapshot(con: sqlite3.Connection, uid: str) -> dict:
    u = con.execute("SELECT id, role FROM users WHERE id = ?", (uid,)).fetchone()
    if not u:
        raise HTTPException(404, "Unknown user")
    synth = {r["id"] for r in con.execute("SELECT id FROM users WHERE is_synthetic = 1")}
    photos = {r["id"]: r["photo_updated_at"] for r in con.execute("SELECT id, photo_updated_at FROM users WHERE photo_updated_at IS NOT NULL")}
    students = [student_out(r, r["user_id"] == uid, r["user_id"] in synth, photos.get(r["user_id"], 0)) for r in con.execute("SELECT * FROM student_profiles")]
    pros = [pro_out(r, r["user_id"] in synth, photos.get(r["user_id"], 0)) for r in con.execute("SELECT * FROM professional_profiles")]
    mine = (uid, uid)
    return {
        "me": {"id": u["id"], "role": u["role"]},
        "students": students, "pros": pros,
        "requests": [request_out(r) for r in con.execute("SELECT * FROM connection_requests WHERE student_id = ? OR pro_id = ? ORDER BY created_at", mine)],
        "matches": [match_out(r) for r in con.execute("SELECT * FROM matches WHERE student_id = ? OR pro_id = ? ORDER BY created_at", mine)],
        "bookings": [booking_out(r) for r in con.execute("SELECT * FROM bookings WHERE student_id = ? OR pro_id = ? ORDER BY created_at", mine)],
        "proSlots": [{"proId": r["pro_id"], "date": r["date"], "time": r["time"]} for r in con.execute("SELECT pro_id, date, time FROM bookings WHERE status = 'scheduled'")],
        "saved": [r["target_id"] for r in con.execute("SELECT target_id FROM saves WHERE user_id = ?", (uid,))],
        "passed": [r["target_id"] for r in con.execute("SELECT target_id FROM passes WHERE user_id = ?", (uid,))],
        "eligible": eligible_ids(con, uid, u["role"]),
        "events": [{"id": r["id"], "userId": r["user_id"], "role": r["role"], "type": r["type"], "mode": r["mode"], "at": r["created_at"], "payload": json.loads(r["payload"]), "simulated": bool(r["simulated"])}
                   for r in con.execute("SELECT * FROM evaluation_events ORDER BY created_at DESC LIMIT 5000")][::-1],
        "identities": [{"id": r["id"], "role": r["role"], "name": r["display_name"], "synthetic": bool(r["is_synthetic"])} for r in con.execute("SELECT * FROM users ORDER BY is_synthetic DESC, created_at")],
        "notifications": [notification_out(r) for r in con.execute("SELECT * FROM notifications WHERE user_id = ? ORDER BY created_at DESC, id LIMIT 60", (uid,))],
        "demoTools": DEMO_TOOLS,
        "demoMaintenance": DEMO_MAINTENANCE,
        "slotTz": SLOT_TZ,
    }


@app.get("/api/bootstrap")
def bootstrap(user_id: str, con: sqlite3.Connection = Depends(get_con)):
    return snapshot(con, user_id)


@app.get("/api/discover")
def discover(who: Actor = Depends(actor), con: sqlite3.Connection = Depends(get_con)):
    """Profiles of the opposite role this user is eligible to contact. Ranking happens client-side (see src/lib/matching.ts)."""
    ids = eligible_ids(con, who.id, who.role)
    synth = {r["id"] for r in con.execute("SELECT id FROM users WHERE is_synthetic = 1")}
    photos = {r["id"]: r["photo_updated_at"] for r in con.execute("SELECT id, photo_updated_at FROM users WHERE photo_updated_at IS NOT NULL")}
    if who.role == "student":
        rows = [pro_out(r, r["user_id"] in synth, photos.get(r["user_id"], 0)) for r in con.execute("SELECT * FROM professional_profiles") if r["user_id"] in ids]
    else:
        rows = [student_out(r, False, r["user_id"] in synth, photos.get(r["user_id"], 0)) for r in con.execute("SELECT * FROM student_profiles") if r["user_id"] in ids]
    return {"role": "professional" if who.role == "student" else "student", "profiles": rows}


# ---------------------------------------------------------------- routes: requests & matches

RANK_METHODS = {"baseline", "enhanced", "live_ai", "cached_ai", "rule_based_fallback"}


class RequestIn(BaseModel):
    toUserId: str
    mode: str = "baseline"
    rankMethod: Optional[str] = None      # what the sender's list was ordered by (reported by the client; AI claims are checked against the ledger)
    rankPosition: Optional[int] = None


@app.post("/api/requests", status_code=201)
def create_request(body: RequestIn, who: Actor = Depends(actor), con: sqlite3.Connection = Depends(get_con)):
    target = con.execute("SELECT id, role FROM users WHERE id = ?", (body.toUserId,)).fetchone()
    if not target:
        raise HTTPException(404, "Unknown target")
    if target["id"] == who.id:
        raise HTTPException(400, "You cannot connect with yourself")
    if target["role"] == who.role:
        raise HTTPException(400, "Connections are between a student and a professional")
    mode = body.mode if body.mode in MODES else "baseline"
    sid, pid = (who.id, target["id"]) if who.role == "student" else (target["id"], who.id)
    if con.execute("SELECT 1 FROM matches WHERE student_id = ? AND pro_id = ?", (sid, pid)).fetchone():
        raise HTTPException(409, "Already matched")
    existing = con.execute("SELECT * FROM connection_requests WHERE student_id = ? AND pro_id = ?", (sid, pid)).fetchone()
    if existing:
        if existing["status"] == "pending" and existing["initiated_by"] != who.role:
            # The other side already asked: connecting back is mutual consent, so it becomes a match.
            return {"request": request_out(con.execute("SELECT * FROM connection_requests WHERE id = ?", (existing["id"],)).fetchone()),
                    "match": _accept(con, existing, who, mode), "mutual": True}
        raise HTTPException(409, "A request already exists for this pair" if existing["status"] == "pending" else f"This request was {existing['status']}")
    if pro_at_capacity(con, pid):
        raise HTTPException(409, "This professional has reached their monthly capacity")
    rid = new_id("r")
    rm = body.rankMethod if body.rankMethod in RANK_METHODS else None
    if rm in ("live_ai", "cached_ai") and not con.execute("SELECT 1 FROM ai_usage WHERE user_id = ? AND feature = 'matching' AND status IN ('ok','cache_hit') LIMIT 1", (who.id,)).fetchone():
        rm = "unverified"      # the client claimed AI ordering but the server never served this user an AI ranking
    rp = body.rankPosition if isinstance(body.rankPosition, int) and 1 <= body.rankPosition <= 500 else None
    con.execute("INSERT INTO connection_requests (id, student_id, pro_id, initiated_by, status, mode, rank_method, rank_position, created_at) VALUES (?,?,?,?,?,?,?,?,?)",
                (rid, sid, pid, who.role, "pending", mode, rm, rp, now_ms()))
    log_event(con, who.id, who.role, "connection_requested", mode, {"proId": pid, "studentId": sid, "rankMethod": rm, "rankPosition": rp})
    notify(con, target["id"], "request_received", rid, {"fromId": who.id})
    return {"request": request_out(con.execute("SELECT * FROM connection_requests WHERE id = ?", (rid,)).fetchone()), "match": None, "mutual": False}


class RespondIn(BaseModel):
    accept: bool
    mode: str = "baseline"


@app.post("/api/requests/{rid}/respond")
def respond(rid: str, body: RespondIn, who: Actor = Depends(actor), con: sqlite3.Connection = Depends(get_con)):
    req = con.execute("SELECT * FROM connection_requests WHERE id = ?", (rid,)).fetchone()
    if not req:
        raise HTTPException(404, "Unknown request")
    if who.id not in (req["student_id"], req["pro_id"]):
        raise HTTPException(403, "Not your request")
    if req["initiated_by"] == who.role:
        raise HTTPException(403, "Only the other person can respond to a request")
    if req["status"] != "pending":
        raise HTTPException(409, f"Request already {req['status']}")
    mode = body.mode if body.mode in MODES else "baseline"
    if not body.accept:
        con.execute("UPDATE connection_requests SET status = 'passed', responded_at = ? WHERE id = ?", (now_ms(), rid))
        log_event(con, who.id, who.role, "connection_passed", mode, {"requestId": rid})
        return {"ok": True, "match": None}
    return {"ok": True, "match": _accept(con, req, who, mode)}


def _member_match(con: sqlite3.Connection, mid: str, who: Actor) -> sqlite3.Row:
    m = con.execute("SELECT * FROM matches WHERE id = ?", (mid,)).fetchone()
    if not m:
        raise HTTPException(404, "Unknown match")
    if who.id not in (m["student_id"], m["pro_id"]):
        raise HTTPException(403, "Not your match")
    return m


@app.post("/api/matches/{mid}/celebrated")
def celebrated(mid: str, who: Actor = Depends(actor), con: sqlite3.Connection = Depends(get_con)):
    _member_match(con, mid, who)
    col = "celebrated_student" if who.role == "student" else "celebrated_pro"
    con.execute(f"UPDATE matches SET {col} = 1 WHERE id = ?", (mid,))
    return {"ok": True}


@app.post("/api/matches/{mid}/regen")
def regen(mid: str, mode: str = "baseline", who: Actor = Depends(actor), con: sqlite3.Connection = Depends(get_con)):
    _member_match(con, mid, who)
    con.execute("UPDATE matches SET coach_variant = coach_variant + 1 WHERE id = ?", (mid,))
    log_event(con, who.id, who.role, "topics_regenerated", mode, {"matchId": mid})
    return {"ok": True}


# ---------------------------------------------------------------- routes: saves, passes, events

@app.post("/api/saves/{target}")
def toggle_save(target: str, mode: str = "baseline", who: Actor = Depends(actor), con: sqlite3.Connection = Depends(get_con)):
    if not con.execute("SELECT 1 FROM users WHERE id = ?", (target,)).fetchone():
        raise HTTPException(404, "Unknown target")
    if con.execute("SELECT 1 FROM saves WHERE user_id = ? AND target_id = ?", (who.id, target)).fetchone():
        con.execute("DELETE FROM saves WHERE user_id = ? AND target_id = ?", (who.id, target))
        return {"saved": False}
    con.execute("INSERT INTO saves (user_id, target_id, created_at) VALUES (?,?,?)", (who.id, target, now_ms()))
    log_event(con, who.id, who.role, "profile_saved", mode, {"targetId": target})
    return {"saved": True}


@app.post("/api/passes/{target}")
def add_pass(target: str, mode: str = "baseline", who: Actor = Depends(actor), con: sqlite3.Connection = Depends(get_con)):
    t = con.execute("SELECT role FROM users WHERE id = ?", (target,)).fetchone()
    if not t:
        raise HTTPException(404, "Unknown target")
    if t["role"] == who.role:
        raise HTTPException(400, "Invalid target")
    con.execute("INSERT OR IGNORE INTO passes (user_id, target_id, created_at) VALUES (?,?,?)", (who.id, target, now_ms()))
    log_event(con, who.id, who.role, "profile_passed", mode, {"targetId": target})
    return {"ok": True}


class EventIn(BaseModel):
    type: str
    mode: str = "baseline"
    payload: dict = {}


@app.post("/api/events", status_code=201)
def post_event(body: EventIn, who: Actor = Depends(actor), con: sqlite3.Connection = Depends(get_con)):
    if body.type not in EVENT_TYPES:
        raise HTTPException(422, "Unknown event type")
    if len(jd(body.payload)) > 4000:
        raise HTTPException(413, "Payload too large")
    log_event(con, who.id, who.role, body.type, body.mode, body.payload)
    return {"ok": True}


# ---------------------------------------------------------------- routes: bookings

class BookIn(BaseModel):
    matchId: str
    date: str
    time: str
    tz: str = ""  # accepted for compatibility; the slot zone (SLOT_TZ) is what gets stored
    expectedPrice: Optional[int] = None  # what the booker saw; a mismatch is rejected so the agreed price is never a surprise


def _today(tz: str = "") -> _date:
    """'Today' in the booking's IANA timezone (the slot zone by default). Every viewer is judged against the same calendar, so a
    slot that is already past in the professional's zone can never be booked from another zone."""
    try:
        return _now().astimezone(ZoneInfo(tz or SLOT_TZ)).date()
    except Exception:
        return _now().astimezone(ZoneInfo(SLOT_TZ)).date()


def _validate_slot(con: sqlite3.Connection, pro_id: str, d: str, t: str, ignore_booking: Optional[str] = None, tz: str = "") -> None:
    try:
        day = _date.fromisoformat(d)
    except ValueError:
        raise HTTPException(422, "date must be YYYY-MM-DD")
    if not TIME_RE.match(t):
        raise HTTPException(422, "time must be HH:MM")
    if day <= _today(tz):
        raise HTTPException(422, "Choose a future date")
    p = con.execute("SELECT availability_days, times FROM professional_profiles WHERE user_id = ?", (pro_id,)).fetchone()
    if day.isoweekday() % 7 not in jl(p["availability_days"]) or t not in jl(p["times"]):
        raise HTTPException(422, "That time is outside the professional's availability")
    q = "SELECT 1 FROM bookings WHERE pro_id = ? AND date = ? AND time = ? AND status = 'scheduled'" + (" AND id <> ?" if ignore_booking else "")
    if con.execute(q, (pro_id, d, t, *([ignore_booking] if ignore_booking else []))).fetchone():
        raise HTTPException(409, "That slot is already taken")


@app.post("/api/bookings", status_code=201)
def book(body: BookIn, who: Actor = Depends(actor), con: sqlite3.Connection = Depends(get_con)):
    m = _member_match(con, body.matchId, who)
    if con.execute("SELECT 1 FROM bookings WHERE match_id = ? AND status = 'scheduled'", (m["id"],)).fetchone():
        raise HTTPException(409, "This match already has a scheduled coffee chat")
    _validate_slot(con, m["pro_id"], body.date, body.time, tz=SLOT_TZ)
    price = con.execute("SELECT price FROM professional_profiles WHERE user_id = ?", (m["pro_id"],)).fetchone()["price"]
    if body.expectedPrice is not None and body.expectedPrice != price:
        raise HTTPException(409, "The price changed while you were booking. Please review it and confirm again.")
    bid = new_id("b")
    con.execute("INSERT INTO bookings (id, match_id, student_id, pro_id, date, time, tz, status, created_at, price) VALUES (?,?,?,?,?,?,?,?,?,?)",
                (bid, m["id"], m["student_id"], m["pro_id"], body.date, body.time, SLOT_TZ, "scheduled", now_ms(), price))
    log_event(con, who.id, who.role, "coffee_chat_scheduled", "baseline", {"matchId": m["id"], "price": price})
    notify(con, _other(m, who), "booking_scheduled", bid, {"matchId": m["id"], "date": body.date, "time": body.time})
    return booking_out(con.execute("SELECT * FROM bookings WHERE id = ?", (bid,)).fetchone())


def _other(row: sqlite3.Row, who: Actor) -> str:
    """The counterpart of `who` in a match/booking row."""
    return row["pro_id"] if who.id == row["student_id"] else row["student_id"]


def _member_booking(con: sqlite3.Connection, bid: str, who: Actor) -> sqlite3.Row:
    b = con.execute("SELECT * FROM bookings WHERE id = ?", (bid,)).fetchone()
    if not b:
        raise HTTPException(404, "Unknown booking")
    if who.id not in (b["student_id"], b["pro_id"]):
        raise HTTPException(403, "Not your booking")
    return b


class RescheduleIn(BaseModel):
    date: str
    time: str


@app.post("/api/bookings/{bid}/reschedule")
def reschedule(bid: str, body: RescheduleIn, who: Actor = Depends(actor), con: sqlite3.Connection = Depends(get_con)):
    b = _member_booking(con, bid, who)
    if b["status"] != "scheduled":
        raise HTTPException(409, "Only scheduled chats can be rescheduled")
    _validate_slot(con, b["pro_id"], body.date, body.time, ignore_booking=bid, tz=b["tz"] or SLOT_TZ)
    # only the slot moves: the old slot is released and the new one reserved in one statement; the agreed price is never touched
    con.execute("UPDATE bookings SET date = ?, time = ? WHERE id = ?", (body.date, body.time, bid))
    log_event(con, who.id, who.role, "coffee_chat_rescheduled", "baseline", {"bookingId": bid})
    notify(con, _other(b, who), "booking_rescheduled", f"{bid}:{body.date}T{body.time}", {"bookingId": bid, "date": body.date, "time": body.time})
    return {"ok": True}


@app.post("/api/bookings/{bid}/cancel")
def cancel(bid: str, who: Actor = Depends(actor), con: sqlite3.Connection = Depends(get_con)):
    b = _member_booking(con, bid, who)
    if b["status"] != "scheduled":
        raise HTTPException(409, "Only scheduled chats can be cancelled")
    con.execute("UPDATE bookings SET status = 'cancelled' WHERE id = ?", (bid,))
    log_event(con, who.id, who.role, "coffee_chat_cancelled", "baseline", {"bookingId": bid})
    notify(con, _other(b, who), "booking_cancelled", bid, {"bookingId": bid, "date": b["date"], "time": b["time"]})
    return {"ok": True}


class CompleteIn(BaseModel):
    notes: str = Field(default="", max_length=2000)
    reflection: str = Field(default="", max_length=2000)


@app.post("/api/bookings/{bid}/complete")
def complete(bid: str, body: CompleteIn, who: Actor = Depends(actor), con: sqlite3.Connection = Depends(get_con)):
    b = _member_booking(con, bid, who)
    if b["status"] != "scheduled":
        raise HTTPException(409, "Only scheduled chats can be completed")
    try:
        start = datetime.fromisoformat(f"{b['date']}T{b['time']}").replace(tzinfo=ZoneInfo(b["tz"] or SLOT_TZ))
    except Exception:
        start = datetime.fromisoformat(f"{b['date']}T{b['time']}").replace(tzinfo=ZoneInfo(SLOT_TZ))
    if _now() < start:
        raise HTTPException(409, "This coffee chat has not taken place yet, so it cannot be marked as completed")
    con.execute("UPDATE bookings SET status = 'completed', notes = ?, reflection = ? WHERE id = ?", (body.notes, body.reflection, bid))
    log_event(con, who.id, who.role, "coffee_chat_completed", "baseline", {"bookingId": bid})
    return {"ok": True}


class BookingPatch(BaseModel):
    followUpDraft: Optional[str] = Field(default=None, max_length=4000)
    reminderDate: Optional[str] = Field(default=None, max_length=10)
    logFollowUp: bool = False


@app.patch("/api/bookings/{bid}")
def patch_booking(bid: str, body: BookingPatch, who: Actor = Depends(actor), con: sqlite3.Connection = Depends(get_con)):
    _member_booking(con, bid, who)
    if body.followUpDraft is not None:
        con.execute("UPDATE bookings SET follow_up_draft = ? WHERE id = ?", (body.followUpDraft, bid))
    if body.reminderDate is not None:
        con.execute("UPDATE bookings SET reminder_date = ? WHERE id = ?", (body.reminderDate, bid))
    if body.logFollowUp:
        log_event(con, who.id, who.role, "follow_up_created", "baseline", {"bookingId": bid})
    return {"ok": True}


# ---------------------------------------------------------------- routes: notifications

class ReadIn(BaseModel):
    ids: list[str] = []
    all: bool = False


@app.post("/api/notifications/read")
def mark_read(body: ReadIn, who: Actor = Depends(actor), con: sqlite3.Connection = Depends(get_con)):
    """Marks the caller's OWN notifications as read (never anyone else's). Idempotent."""
    t = now_ms()
    if body.all:
        con.execute("UPDATE notifications SET read_at = ? WHERE user_id = ? AND read_at IS NULL", (t, who.id))
    elif body.ids:
        con.execute(f"UPDATE notifications SET read_at = ? WHERE user_id = ? AND read_at IS NULL AND id IN ({','.join('?' * len(body.ids))})", (t, who.id, *body.ids))
    return {"ok": True}


# ---------------------------------------------------------------- routes: demo maintenance (explicit, confirmed)

class Confirm(BaseModel):
    confirm: bool = False


@app.post("/api/demo/reset-activity")
def reset_activity(body: Confirm, con: sqlite3.Connection = Depends(get_con)):
    """Clears requests, matches, bookings, events, saves and passes. Keeps ALL users (synthetic and registered). Re-adds the synthetic demo requests."""
    if not DEMO_MAINTENANCE:
        raise HTTPException(403, "Demo maintenance is disabled on this server")
    if not body.confirm:
        raise HTTPException(400, "confirm=true required")
    for t in ("notifications", "bookings", "matches", "connection_requests", "evaluation_events", "saves", "passes"):
        con.execute(f"DELETE FROM {t}")
    seed_requests(con)
    return {"ok": True}


@app.post("/api/demo/delete-registered")
def delete_registered(body: Confirm, con: sqlite3.Connection = Depends(get_con)):
    """Deletes every REGISTERED (non-synthetic) user and their data. Synthetic seed people are untouched."""
    if not DEMO_MAINTENANCE:
        raise HTTPException(403, "Demo maintenance is disabled on this server")
    if not body.confirm:
        raise HTTPException(400, "confirm=true required")
    ids = [r["id"] for r in con.execute("SELECT id FROM users WHERE is_synthetic = 0")]
    for uid in ids:
        con.execute("DELETE FROM bookings WHERE student_id = ? OR pro_id = ?", (uid, uid))
        con.execute("DELETE FROM matches WHERE student_id = ? OR pro_id = ?", (uid, uid))
        con.execute("DELETE FROM connection_requests WHERE student_id = ? OR pro_id = ?", (uid, uid))
        con.execute("DELETE FROM saves WHERE user_id = ? OR target_id = ?", (uid, uid))
        con.execute("DELETE FROM passes WHERE user_id = ? OR target_id = ?", (uid, uid))
        con.execute("DELETE FROM evaluation_events WHERE user_id = ?", (uid,))
        con.execute("DELETE FROM notifications WHERE user_id = ?", (uid,))
        con.execute("DELETE FROM users WHERE id = ?", (uid,))
        photostore.delete_photo(uid)
    return {"ok": True, "deleted": len(ids)}


# ---------------------------------------------------------------- routes: profile photos (registered users only)
# Local demo identity: the X-User-Id header is NOT authentication, so anyone who knows an id could replace that user's photo.
# Acceptable for a local academic prototype; a production system needs real sessions and ownership checks.

@app.post("/api/profile/photo")
async def upload_photo(request: Request, who: Actor = Depends(actor), con: sqlite3.Connection = Depends(get_con)):
    """Raw image bytes as the request body (Content-Type image/jpeg|png|webp). Validated by decoding, re-encoded without metadata."""
    u = con.execute("SELECT is_synthetic FROM users WHERE id = ?", (who.id,)).fetchone()
    if u["is_synthetic"]:
        raise HTTPException(403, "Synthetic profiles use the supplied portraits; photo upload is for registered users")
    declared = request.headers.get("content-length")
    if declared and declared.isdigit() and int(declared) > photostore.MAX_BYTES:
        raise HTTPException(413, "Photo too large (max 5 MB)")
    data = b""
    async for chunk in request.stream():
        data += chunk
        if len(data) > photostore.MAX_BYTES:
            raise HTTPException(413, "Photo too large (max 5 MB)")
    try:
        photostore.save_photo(who.id, data)
    except photostore.PhotoError as e:
        raise HTTPException(e.status, str(e))
    v = now_ms()
    con.execute("UPDATE users SET photo_updated_at = ? WHERE id = ?", (v, who.id))
    return {"ok": True, "photo": v}


@app.delete("/api/profile/photo")
def delete_photo(who: Actor = Depends(actor), con: sqlite3.Connection = Depends(get_con)):
    photostore.delete_photo(who.id)
    con.execute("UPDATE users SET photo_updated_at = NULL WHERE id = ?", (who.id,))
    return {"ok": True, "photo": 0}


@app.get("/api/photos/{user_id}")
def get_photo(user_id: str, con: sqlite3.Connection = Depends(get_con)):
    from fastapi.responses import FileResponse
    if not photostore.ID_RE.match(user_id):
        raise HTTPException(404, "No photo")
    row = con.execute("SELECT photo_updated_at FROM users WHERE id = ? AND is_synthetic = 0", (user_id,)).fetchone()
    path = photostore.photo_path(user_id)
    if not row or row["photo_updated_at"] is None or not path.is_file():
        raise HTTPException(404, "No photo")
    return FileResponse(path, media_type="image/jpeg", headers={"Cache-Control": "private, max-age=3600"})


# ---------------------------------------------------------------- routes: demo-only simulator

class SimIn(BaseModel):
    requestId: str
    accept: bool
    confirm: bool = False
    mode: str = "baseline"


@app.post("/api/demo/simulate-response")
def simulate_response(body: SimIn, who: Actor = Depends(actor), con: sqlite3.Connection = Depends(get_con)):
    """DEMO ONLY. Lets the person who SENT a pending request see how a SYNTHETIC professional/student might answer it, so the whole workflow
    can be shown without switching identities. Hard limits: the responder must be a synthetic profile (a registered person can only answer for
    themselves, so human consent is never simulated); the caller must be the sender; only pending requests; nothing existing is overwritten;
    no booking, completed chat or feedback is ever created. Everything it writes is flagged `simulated`."""
    if not DEMO_TOOLS:
        raise HTTPException(403, "Demo tools are disabled on this server")
    if not body.confirm:
        raise HTTPException(400, "confirm=true required")
    req = con.execute("SELECT * FROM connection_requests WHERE id = ?", (body.requestId,)).fetchone()
    if not req:
        raise HTTPException(404, "Unknown request")
    if who.id not in (req["student_id"], req["pro_id"]) or req["initiated_by"] != who.role:
        raise HTTPException(403, "You can only simulate a reply to a request that you sent")
    if req["status"] != "pending":
        raise HTTPException(409, f"Request already {req['status']}")
    responder_id = req["pro_id"] if who.role == "student" else req["student_id"]
    responder_role = "professional" if who.role == "student" else "student"
    synth = con.execute("SELECT is_synthetic FROM users WHERE id = ?", (responder_id,)).fetchone()
    if not synth or not synth["is_synthetic"]:
        raise HTTPException(403, "Only synthetic demo profiles can be simulated. A registered person must answer for themselves")
    responder = Actor(id=responder_id, role=responder_role)
    mode = body.mode if body.mode in MODES else "baseline"
    if body.accept:
        return {"ok": True, "simulated": True, "match": _accept(con, req, responder, mode, simulated=True)}
    con.execute("UPDATE connection_requests SET status = 'passed', responded_at = ?, simulated_response = 1 WHERE id = ?", (now_ms(), req["id"]))
    log_event(con, responder.id, responder.role, "connection_passed", mode, {"requestId": req["id"]}, simulated=True)
    return {"ok": True, "simulated": True, "match": None}


# ---------------------------------------------------------------- production: serve the built frontend from the same origin
# Only when CAREERIDIAN_STATIC_DIR points at a Vite build (set in the Dockerfile). Local development keeps using the Vite dev server.
_STATIC = os.environ.get("CAREERIDIAN_STATIC_DIR", "")
if _STATIC and os.path.isfile(os.path.join(_STATIC, "index.html")):
    from fastapi.staticfiles import StaticFiles
    app.mount("/", StaticFiles(directory=_STATIC, html=True), name="frontend")   # registered last: every /api route above wins

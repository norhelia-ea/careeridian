"""HTTP surface of the AI layer. These routes manage their own short database connections (never the request-wide write transaction),
so a slow provider call can never hold the SQLite write lock. Nothing here sends requests, books, accepts or changes any profile."""
import hashlib
from typing import Optional

from fastapi import APIRouter, File, Form, Header, HTTPException, UploadFile
from pydantic import BaseModel, Field

from .ai import resume as rs
from .ai import coach as co
from .ai import matching as mt
from .ai.config import get_config
from datetime import date

from .ai.profile import SYSTEM, ProfileDraft, build_user, date_status, fallback_background, reconcile, years_of_experience
from .ai.service import USER_MESSAGES, AIUnavailable, get_service

router = APIRouter(prefix="/api/ai", tags=["ai"])

# Map free-text classifications onto the app's closed vocabularies (deterministic; unknown -> "Other industries").
_FIELD_WORDS = {"Finance": ("financ", "bank", "banc", "invest", "inversi", "audit", "account", "contab", "risk", "riesgo", "complian", "cumplimiento", "insur", "seguro", "fintech", "econom"),
                "Marketing": ("market", "mercad", "brand", "marca", "advertis", "publicid", "consumer", "consumidor", "growth"),
                "Technology": ("software", "engineer", "ingenier", "technolog", "tecnolog", "it ", "cloud", "nube", "cyber", "ciberseg", "developer", "desarrollad", "devops"),
                "Consulting": ("consult", "advisory", "asesor", "strategy", "estrateg"),
                "Data Analytics": ("data", "dato", "analytic", "analític", "business intelligence", "inteligencia de negocio", "machine learning", "aprendizaje autom", "statist", "estad", "science", "ciencia"),
                "Healthcare": ("health", "salud", "medic", "médic", "pharma", "farma", "clinic", "clínic", "hospital"),
                "Education": ("educat", "educa", "teach", "docen", "enseñ", "universit", "univers", "academ", "acadé", "school", "escuela")}  # English and Spanish stems


def map_field(text: str) -> str:
    t = (text or "").lower()
    best, score = "Other industries", 0
    for k, words in _FIELD_WORDS.items():
        n = sum(1 for w in words if w in t)
        if n > score:
            best, score = k, n
    return best


_CLOSED_INTERESTS = ("Data Analytics", "Business Intelligence", "Finance", "Technology", "Marketing", "Consulting", "Product Management", "Other industries")


def split_interests(items: list[str]) -> tuple[list[str], list[str]]:
    """Maps each AI interest onto the app's closed categories when it clearly belongs to one (transparent, deterministic);
    interests that do not map are returned separately so the UI keeps them as custom topics instead of dropping them."""
    mapped: list[str] = []
    custom: list[str] = []
    for it in items:
        if it in _CLOSED_INTERESTS:
            mapped.append(it)
            continue
        low = it.lower()
        cat = "Business Intelligence" if ("business intelligence" in low or "inteligencia de negocio" in low or low.strip() == "bi") else "Product Management" if ("product manage" in low or "gestión de producto" in low) else map_field(it)
        if cat in _CLOSED_INTERESTS and cat != "Other industries":
            mapped.append(cat)
        custom.append(it)   # the original wording is always kept as a custom topic too
    return list(dict.fromkeys(mapped)), list(dict.fromkeys(custom))


@router.get("/status")
def ai_status():
    """Capability status per feature. Contains no secret: only whether a key is configured, the model id, and budget figures."""
    return get_service().status()


@router.post("/resume/upload")
async def resume_upload(file: UploadFile = File(...), consent: str = Form("")):
    """Validates and reads a PDF/DOCX in memory (no OCR, nothing written to disk). Returns an opaque id and counts, never the text."""
    if consent != "yes":
        raise HTTPException(400, {"code": "consent_required", "message": rs.RESUME_ERRORS["consent_required"]})
    data = await file.read(rs.MAX_BYTES + 1)
    try:
        p = rs.parse(data)
    except rs.ResumeError as e:
        raise HTTPException(400, {"code": e.code, "message": rs.RESUME_ERRORS.get(e.code, "Unreadable file.")})
    rid = rs.put(p)
    return {"resumeId": rid, "fileType": p.kind, "characters": p.chars, "truncated": p.truncated, "redactions": p.redactions}


@router.delete("/resume/{rid}")
def resume_discard(rid: str):
    rs.discard(rid)
    return {"ok": True}


class SuggestIn(BaseModel):
    resumeId: str = Field(min_length=3, max_length=60)
    role: str = Field(pattern="^(student|professional)$")
    firstName: str = Field(default="", max_length=60)
    intents: list[str] = Field(default_factory=list, max_length=8)
    target: str = Field(default="", max_length=100)
    lang: str = Field(default="en", pattern="^(en|es)$")
    consent: bool = False
    refresh: bool = False


@router.post("/profile/suggest")
def profile_suggest(b: SuggestIn):
    """ONE structured call: extraction + suggestions. Failures return available=false so the client falls back to rule-based onboarding."""
    if not b.consent:
        raise HTTPException(400, {"code": "consent_required", "message": rs.RESUME_ERRORS["consent_required"]})
    try:
        parsed = rs.get(b.resumeId)
    except rs.ResumeError as e:
        raise HTTPException(410, {"code": e.code, "message": rs.RESUME_ERRORS[e.code]})
    text_hash = hashlib.sha256(parsed.text.encode()).hexdigest()
    try:
        r = get_service().run(
            feature="profile", lang=b.lang, cache_inputs={"t": text_hash, "role": b.role, "intents": sorted(b.intents), "target": b.target.strip().lower(), "v": "3.1.1", "ym": date.today().strftime("%Y-%m")},
            system=SYSTEM, user=build_user(parsed.text, role=b.role, intents=b.intents, target=b.target, lang=b.lang, today=date.today()), schema_model=ProfileDraft,
            tool_name="submit_profile_draft", tool_description="Submit the structured profile draft.", force_refresh=b.refresh)
    except AIUnavailable as e:
        return {"available": False, "kind": e.kind, "message": USER_MESSAGES.get(e.kind, USER_MESSAGES["provider"]), "label": "rule_based_fallback"}
    d: ProfileDraft = r.data.model_copy(deep=True)   # never mutate the cached object
    rec = reconcile(d, date.today(), b.lang)
    yrs = years_of_experience(d.facts.jobs)
    if not d.suggestions.professionalSummary.strip():
        d.suggestions.professionalSummary = fallback_background(d.facts.jobs, yrs["years"], b.lang)
        rec["notes"].append("summary_built_from_jobs")
    d.suggestions.interests, extra_learn = split_interests(d.suggestions.interests)
    industry = map_field(d.inferred.industry or d.inferred.functionalArea)
    return {"available": True, "label": "cached_ai" if r.source == "cache" else "live_ai", "source": r.source, "usage": r.usage,
            "draft": d.model_dump(), "computed": {**yrs, "industryCategory": industry, "reconciled": rec["notes"], "customInterests": extra_learn,
                                                   "jobDates": [{"title": j.title, "start": date_status(j.start), "end": date_status(j.end)} for j in d.facts.jobs],
                                                   "backgroundField": (lambda a, b: a if a != "Other industries" else b)(map_field(d.inferred.industry), map_field(d.inferred.functionalArea))},
            "truncated": parsed.truncated}


# ------------------------------------------------------------------ 3C Intelligent Matching (hybrid)
class RankIn(BaseModel):
    candidateIds: list[str] = Field(min_length=1, max_length=40)   # deterministic pre-ranking, best first (frontend enhanced rules)
    lang: str = Field(default="en", pattern="^(en|es)$")
    filters: str = Field(default="", max_length=300)               # filter signature (part of the cache key; filters are already applied by the sender)
    refresh: bool = False


@router.post("/matching/rank")
def matching_rank(b: RankIn, x_user_id: Optional[str] = Header(default=None)):
    """Re-orders a bounded shortlist of ALREADY-eligible people and explains it. Read-only: never sends requests, connects, schedules or edits anything."""
    from . import app as A  # late import: app imports this router
    con = A.connect()
    try:
        u = con.execute("SELECT id, role FROM users WHERE id = ?", (x_user_id or "",)).fetchone()
        if not u:
            raise HTTPException(401, "Unknown identity")
        role, uid = u["role"], u["id"]
        eligible = set(A.eligible_ids(con, uid, role))
        ids = [i for i in dict.fromkeys(b.candidateIds) if i in eligible][: get_config().shortlist_size]   # drops ineligible/duplicate ids, bounds the list
        if not ids:
            return {"available": False, "kind": "no_candidates", "message": "No eligible people to rank.", "label": "rule_based_fallback"}
        def load(i: str, r: str) -> dict:
            t, f = ("student_profiles", A.student_out) if r == "student" else ("professional_profiles", A.pro_out)
            row = con.execute(f"SELECT * FROM {t} WHERE user_id = ?", (i,)).fetchone()
            return f(row, uid == i) if row else {}
        other = "professional" if role == "student" else "student"
        me = load(uid, role)
        cands = [(f"c{n + 1}", load(i, other)) for n, i in enumerate(ids)]
        if not me or any(not c for _, c in cands):
            raise HTTPException(404, "Profile not found")
        alias = {ref: i for (ref, _), i in zip(cands, ids)}
    finally:
        con.close()
    refs = list(alias)
    versions = {"me": mt.profile_hash(me), "c": [mt.profile_hash(c) for _, c in cands]}   # profile versions: any relevant edit changes the key
    try:
        r = get_service().run(
            feature="matching", lang=b.lang, cache_inputs={"role": role, "v": versions, "order": ids, "filters": b.filters},
            system=mt.SYSTEM, user=mt.build_user(me, cands, b.lang), schema_model=mt.RankOut, tool_name="submit_rankings",
            tool_description="Submit one ranking item per candidate ref.", user_id=uid, force_refresh=b.refresh, post_validate=lambda o: mt.check_rank(o, refs))
    except AIUnavailable as e:
        return {"available": False, "kind": e.kind, "message": USER_MESSAGES.get(e.kind, USER_MESSAGES["provider"]), "label": "rule_based_fallback"}
    pos = {i: n for n, i in enumerate(ids)}                                       # deterministic tie-break: score desc, then prior (enhanced) order
    items = sorted(r.data.rankings, key=lambda it: (-it.score, pos[alias[it.ref]]))
    order = [{"id": alias[it.ref], "rank": n + 1, "score": it.score, "evidence": it.evidence, "explanation": it.explanation, "mutualValue": it.mutualValue, "limitations": it.limitations}
             for n, it in enumerate(items)]
    return {"available": True, "label": "cached_ai" if r.source == "cache" else "live_ai", "source": r.source, "usage": r.usage, "order": order,
            "shortlist": len(ids), "scoreNote": "Relevance rating for ordering only; not a probability."}


# ------------------------------------------------------------------ 3D Conversation Coach
class CoachIn(BaseModel):
    matchId: str = Field(min_length=1, max_length=60)
    lang: str = Field(default="en", pattern="^(en|es)$")
    refresh: bool = False


@router.post("/coach/generate")
def coach_generate(b: CoachIn, x_user_id: Optional[str] = Header(default=None)):
    """Explicit, user-triggered. Uses only approved profile fields of the two participants. Read-only: sends nothing, books nothing."""
    from . import app as A
    con = A.connect()
    try:
        u = con.execute("SELECT id, role FROM users WHERE id = ?", (x_user_id or "",)).fetchone()
        if not u:
            raise HTTPException(401, "Unknown identity")
        m = con.execute("SELECT * FROM matches WHERE id = ? AND (student_id = ? OR pro_id = ?)", (b.matchId, u["id"], u["id"])).fetchone()
        if not m:
            raise HTTPException(404, "Match not found")
        sr = con.execute("SELECT * FROM student_profiles WHERE user_id = ?", (m["student_id"],)).fetchone()
        pr = con.execute("SELECT * FROM professional_profiles WHERE user_id = ?", (m["pro_id"],)).fetchone()
        stu, pro = A.student_out(sr, False), A.pro_out(pr)
        me, other = (stu, pro) if u["role"] == "student" else (pro, stu)
    finally:
        con.close()
    try:
        r = get_service().run(
            feature="coach", lang=b.lang, cache_inputs={"role": u["role"], "me": mt.profile_hash(me), "other": mt.profile_hash(other), "v": "3.1.1"},
            system=co.SYSTEM, user=co.build_user(u["role"], me, other, b.lang), schema_model=co.CoachOut, tool_name="submit_coach",
            tool_description="Submit objective, opening line and exactly three questions.", user_id=u["id"], force_refresh=b.refresh, post_validate=co.check_coach)
    except AIUnavailable as e:
        return {"available": False, "kind": e.kind, "message": USER_MESSAGES.get(e.kind, USER_MESSAGES["provider"]), "label": "rule_based_fallback"}
    d = r.data
    return {"available": True, "label": "cached_ai" if r.source == "cache" else "live_ai", "source": r.source, "usage": r.usage,
            "objective": d.objective, "opening": d.opening, "questions": [q.model_dump() for q in d.questions]}

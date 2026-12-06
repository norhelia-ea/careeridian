"""HTTP surface of the AI layer. These routes manage their own short database connections (never the request-wide write transaction),
so a slow provider call can never hold the SQLite write lock. Nothing here sends requests, books, accepts or changes any profile."""
import hashlib
from typing import Optional

from fastapi import APIRouter, File, Form, HTTPException, UploadFile
from pydantic import BaseModel, Field

from .ai import resume as rs
from .ai.profile import SYSTEM, ProfileDraft, build_user, years_of_experience
from .ai.service import USER_MESSAGES, AIUnavailable, get_service

router = APIRouter(prefix="/api/ai", tags=["ai"])

# Map free-text classifications onto the app's closed vocabularies (deterministic; unknown -> "Other industries").
_FIELD_WORDS = {"Finance": ("financ", "bank", "invest", "audit", "account", "risk", "complian", "insur", "fintech", "econom"),
                "Marketing": ("market", "brand", "advertis", "consumer", "growth"),
                "Technology": ("software", "engineer", "technolog", "it ", "cloud", "cyber", "developer", "devops"),
                "Consulting": ("consult", "advisory", "strategy"),
                "Data Analytics": ("data", "analytic", "business intelligence", "machine learning", "statist", "science"),
                "Healthcare": ("health", "medic", "pharma", "clinic", "hospital"),
                "Education": ("educat", "teach", "universit", "academ", "school")}


def map_field(text: str) -> str:
    t = (text or "").lower()
    best, score = "Other industries", 0
    for k, words in _FIELD_WORDS.items():
        n = sum(1 for w in words if w in t)
        if n > score:
            best, score = k, n
    return best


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
            feature="profile", lang=b.lang, cache_inputs={"t": text_hash, "role": b.role, "intents": sorted(b.intents), "target": b.target.strip().lower()},
            system=SYSTEM, user=build_user(parsed.text, role=b.role, intents=b.intents, target=b.target, lang=b.lang), schema_model=ProfileDraft,
            tool_name="submit_profile_draft", tool_description="Submit the structured profile draft.", force_refresh=b.refresh)
    except AIUnavailable as e:
        return {"available": False, "kind": e.kind, "message": USER_MESSAGES.get(e.kind, USER_MESSAGES["provider"]), "label": "rule_based_fallback"}
    d: ProfileDraft = r.data
    yrs = years_of_experience(d.facts.jobs)
    industry = map_field(d.inferred.industry or d.inferred.functionalArea)
    return {"available": True, "label": "cached_ai" if r.source == "cache" else "live_ai", "source": r.source, "usage": r.usage,
            "draft": d.model_dump(), "computed": {**yrs, "industryCategory": industry,
                                                   "backgroundField": map_field(d.inferred.functionalArea or d.inferred.industry)},
            "truncated": parsed.truncated}

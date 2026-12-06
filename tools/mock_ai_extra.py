"""Mock responses for matching/coach (filled in with Phase 3C/3D)."""
from backend.ai.service import AIUnavailable


def respond(kw):
    raise AIUnavailable("provider")

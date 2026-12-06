"""MOCK responses for matching (3C) and coach (3D). Deterministic, no network. Never describe these as live AI."""
import json
import re

from backend.ai.service import AIUnavailable, ProviderResult


def _words(d):
    return set(re.findall(r"[a-z]{4,}", json.dumps(d).lower()))


def respond(kw):
    body = json.loads(kw["user"].split("\n", 1)[1].split("<profiles>\n")[1].split("\n</profiles>")[0]) if "<profiles>" in kw["user"] else None
    es = "Spanish" in kw["user"].split("\n", 1)[0]
    if kw["tool_name"] == "submit_rankings":
        seeker = _words(body["seeker"]); items = []
        for n, c in enumerate(body["candidates"]):
            ov = sorted(seeker & _words(c))
            sc = max(5, min(97, 30 + 7 * len(ov) - n))
            items.append({"ref": c["ref"], "score": sc, "evidence": [f"Shared topic: {w}" for w in ov[:3]] or ["Little overlap in the provided fields"],
                          "explanation": ("Según los campos de ambos perfiles, esta persona coincide con lo que buscas." if es else "Based on both profiles, this person lines up with what you are looking for."),
                          "mutualValue": ("Podría compartir su experiencia y recibir una mirada fresca." if es else "They could share experience and get a fresh perspective."),
                          "limitations": ("Información limitada en algunos campos." if len(ov) < 2 else "")})
        return ProviderResult({"rankings": items}, 2800, 700)
    if kw["tool_name"] == "submit_coach":
        qs = [{"text": "What was the hardest part of moving into your current role?" if not es else "¿Qué fue lo más difícil al llegar a tu puesto actual?", "why": "Grounded in the other person's stated experience."},
              {"text": "How would you spend your first 90 days in this field?" if not es else "¿Cómo usarías tus primeros 90 días en este campo?", "why": "Connects to your stated goal."},
              {"text": "Which skills from your background transferred best?" if not es else "¿Qué habilidades de tu trayectoria te sirvieron más?", "why": "Invites a concrete story."}]
        return ProviderResult({"objective": "Learn how the other person navigated a similar path.", "opening": "Thanks for making time. I would love to hear how you got started.", "questions": qs}, 1200, 400)
    raise AIUnavailable("provider")

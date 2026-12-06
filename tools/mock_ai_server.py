"""TEST-ONLY ASGI app: the real Careeridian API with a MOCKED AI provider (no network, no key, no cost).
Everything produced through it is a MOCK result and must never be described as live AI.
Mode is read on every call from the file named by MOCK_AI_MODE_FILE (default /tmp/mock_ai_mode): ok | fail_rate | fail_auth | invalid | slow.
Run: CIRCL_DB=/tmp/x.db MOCK_AI_MODE_FILE=/tmp/mode python3 -m uvicorn tools.mock_ai_server:app --port 8791"""
import json
import os
import time
from pathlib import Path

os.environ["ANTHROPIC_API_KEY"] = "mock-not-a-real-key"
os.environ["CAREERIDIAN_LOAD_DOTENV"] = "0"

from backend.ai.service import AIService, AIUnavailable, ProviderResult, set_service  # noqa: E402
from backend.app import app  # noqa: E402,F401

MODE = Path(os.environ.get("MOCK_AI_MODE_FILE", "/tmp/mock_ai_mode"))
LOG = Path(os.environ.get("MOCK_AI_LOG", "/tmp/mock_ai_calls.jsonl"))

PRO = {"facts": {"currentRole": "Senior Risk Manager", "currentOrg": "Northbridge Capital (fictional)", "jobs": [
        {"title": "Senior Risk Manager", "org": "Northbridge Capital", "start": "2016", "end": "present"}, {"title": "Risk Analyst", "org": "Harbor Securities", "start": "2012", "end": "2016"}],
        "education": [{"school": "Fictional State University", "program": "MBA"}], "skills": ["Risk modeling", "Python", "SQL"], "languages": ["English", "Spanish"]},
       "inferred": {"industry": "Financial services", "functionalArea": "Risk management", "seniority": "senior"},
       "suggestions": {"specialties": ["Risk Management", "Regulatory Compliance"], "interests": ["Finance", "Technology"], "industries": ["Financial services"], "functionalAreas": ["Risk"],
                       "bio": "I lead portfolio risk and regulatory reporting and enjoy mentoring early-career analysts.", "helpWith": ["Careers in risk and compliance", "Regulatory reporting basics"],
                       "learn": ["Generative AI"], "networkingObjectives": ["Mentor international students"], "peopleToMeet": ["Students moving into risk analytics"]},
       "missing": ["availability", "preferred meeting format"], "ambiguous": [], "excerpts": []}
STU = {"facts": {"currentRole": "", "currentOrg": "", "jobs": [{"title": "Data Analyst Intern", "org": "Sample Retail Co", "start": "2023-06", "end": "2023-08"}],
        "education": [{"school": "Fictional University", "program": "M.S. Business Analytics"}], "skills": ["Python", "SQL", "Tableau"], "languages": ["Mandarin", "English"]},
       "inferred": {"industry": "Data analytics", "functionalArea": "Analytics", "seniority": "entry"},
       "suggestions": {"specialties": ["Customer Analytics"], "interests": ["Data Analytics", "Marketing"], "industries": ["Retail"], "functionalAreas": ["Analytics"],
                       "bio": "", "helpWith": [], "learn": ["Marketing Analytics", "U.S. hiring practices"], "networkingObjectives": ["Learn how analysts work in retail"], "peopleToMeet": ["Analytics managers in retail"]},
       "missing": ["work history beyond one internship"], "ambiguous": [], "excerpts": []}


class Mock:
    def complete(self, **kw):
        mode = MODE.read_text().strip() if MODE.exists() else "ok"
        with LOG.open("a") as f:
            f.write(json.dumps({"tool": kw["tool_name"], "model": kw["model"], "max_tokens": kw["max_tokens"], "mode": mode, "t": time.time()}) + "\n")
        if mode == "slow":
            time.sleep(3)
        if mode == "fail_rate":
            raise AIUnavailable("rate_limit")
        if mode == "fail_auth":
            raise AIUnavailable("auth")
        if mode == "invalid":
            return ProviderResult({"facts": "garbage"}, 1500, 40)
        if kw["tool_name"] == "submit_profile_draft":
            return ProviderResult(STU if "Role of the person: student" in kw["user"] else PRO, 2600, 650)
        from tools.mock_ai_extra import respond  # Phase 3C/3D mock responses
        return respond(kw)


set_service(AIService(provider=Mock()))

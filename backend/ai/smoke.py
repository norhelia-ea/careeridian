"""Minimal live smoke test: ONE tiny call (max 40 output tokens) with synthetic text. Prints status, model, tokens and cost only (never the key).
Run from the project folder, with ANTHROPIC_API_KEY set in your own shell or in .env:   python3 -m backend.ai.smoke"""
from __future__ import annotations

import sys
from pathlib import Path
from pydantic import BaseModel
from .config import get_config
from .service import AIService, AIUnavailable, USER_MESSAGES


class Pong(BaseModel):
    reply: str


def ensure_ai_tables() -> None:
    """Additive only: create the two Phase 3 tables (CREATE TABLE IF NOT EXISTS) if the app has not run yet. Touches no existing data."""
    from ..db import connect
    sql = (Path(__file__).resolve().parent.parent / "schema.sql").read_text(encoding="utf-8")
    con = connect()
    try:
        con.executescript(sql[sql.index("-- Phase 3: AI usage ledger"):])
    finally:
        con.close()


def main() -> int:
    cfg = get_config()
    ensure_ai_tables()
    print(f"model={cfg.model} key_configured={cfg.api_key_present} enabled={cfg.enabled}")
    svc = AIService()
    try:
        r = svc.run(feature="smoke", lang="en", cache_inputs={"smoke": 1}, system="You are a connectivity check. Answer with the tool only.",
                    user="Synthetic ping. Set reply to the single word: ok", schema_model=Pong, tool_name="pong", tool_description="Return the reply.",
                    synthetic=True, cacheable=False)
    except AIUnavailable as e:
        print(f"RESULT: unavailable ({e.kind}): {USER_MESSAGES.get(e.kind, '')}")
        if str(e) != e.kind:
            print(f"detail: {e}")
        return 1
    print(f"RESULT: live call OK  reply={r.data.reply!r}  usage={r.usage}")
    print(f"ledger: total spent so far = ${svc.spent():.6f} (application cap ${cfg.total_budget:.2f})")
    return 0


if __name__ == "__main__":
    sys.exit(main())

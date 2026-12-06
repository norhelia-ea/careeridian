"""AI configuration. Everything comes from environment variables (optionally from a project-local .env that NEVER overrides variables already set).
The API key is read only from ANTHROPIC_API_KEY, only on the backend, and is never logged, returned or stored."""
from __future__ import annotations

import os
from dataclasses import dataclass
from pathlib import Path

ROOT = Path(__file__).resolve().parents[2]


def load_dotenv(path: Path | None = None) -> None:
    """Tiny .env loader (KEY=VALUE lines). Existing environment variables always win. Disabled with CAREERIDIAN_LOAD_DOTENV=0 (tests)."""
    if os.environ.get("CAREERIDIAN_LOAD_DOTENV", "1") == "0":
        return
    p = path or ROOT / ".env"
    try:
        lines = p.read_text(encoding="utf-8").splitlines()
    except OSError:
        return
    for line in lines:
        line = line.strip()
        if not line or line.startswith("#") or "=" not in line:
            continue
        k, v = line.split("=", 1)
        k, v = k.strip(), v.strip().strip('"').strip("'")
        if k and k not in os.environ:
            os.environ[k] = v


# Verified against https://platform.claude.com/docs/en/models/overview and /about-claude/pricing (2026-12-06):
# Claude Sonnet 5.5 = API id `claude-sonnet-5-5`, $2 / MTok input, $10 / MTok output (cache read 0.05x, 5-min cache write 1.25x).
DEFAULT_MODEL = "claude-sonnet-5-5"
DEFAULT_PRICE_IN = 2.0
DEFAULT_PRICE_OUT = 10.0

FEATURES = ("profile", "matching", "coach", "evaluation")
# Proposed per-feature allocations (USD). The APPLICATION-LEVEL cap below is what actually protects the $7 balance.
FEATURE_BUDGET = {"profile": 1.50, "matching": 2.50, "coach": 1.00, "evaluation": 1.50}
# Output-token ceilings per feature (hard limit sent to the API).
MAX_OUTPUT_TOKENS = {"profile": 2200, "matching": 3200, "coach": 900, "evaluation": 1800, "smoke": 120}
PROMPT_VERSIONS = {"profile": "profile-v1", "matching": "matching-v1", "coach": "coach-v1", "smoke": "smoke-v1"}


@dataclass(frozen=True)
class AIConfig:
    api_key_present: bool
    enabled: bool
    model: str
    price_in: float
    price_out: float
    total_budget: float
    feature_budget: dict
    timeout_s: float
    max_retries: int
    max_parallel: int
    shortlist_size: int

    @property
    def configured(self) -> bool:
        return self.api_key_present and self.enabled


def _f(name: str, default: float) -> float:
    try:
        return float(os.environ.get(name, default))
    except ValueError:
        return default


def get_config() -> AIConfig:
    load_dotenv()
    fb = {f: _f(f"CAREERIDIAN_AI_BUDGET_{f.upper()}_USD", v) for f, v in FEATURE_BUDGET.items()}
    return AIConfig(
        api_key_present=bool(os.environ.get("ANTHROPIC_API_KEY", "").strip()),
        enabled=os.environ.get("CAREERIDIAN_AI_ENABLED", "1") != "0",
        model=os.environ.get("CAREERIDIAN_AI_MODEL", DEFAULT_MODEL).strip() or DEFAULT_MODEL,
        price_in=_f("CAREERIDIAN_AI_PRICE_IN_PER_MTOK", DEFAULT_PRICE_IN),
        price_out=_f("CAREERIDIAN_AI_PRICE_OUT_PER_MTOK", DEFAULT_PRICE_OUT),
        # Conservative application cap: $7 balance - >= $2 reserve = at most $4.50 spendable by the app, regardless of the per-feature numbers.
        total_budget=min(_f("CAREERIDIAN_AI_BUDGET_TOTAL_USD", 4.50), 5.0),
        feature_budget=fb,
        timeout_s=_f("CAREERIDIAN_AI_TIMEOUT_S", 45.0),
        max_retries=int(_f("CAREERIDIAN_AI_MAX_RETRIES", 1)),
        max_parallel=max(1, int(_f("CAREERIDIAN_AI_MAX_PARALLEL", 2))),
        shortlist_size=max(4, min(16, int(_f("CAREERIDIAN_AI_SHORTLIST", 10)))),
    )

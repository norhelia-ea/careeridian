# Architecture

```
Browser (React)  ──HTTP──►  FastAPI  ──►  backend/ai/service.py  ──►  Anthropic SDK (lazy import)
   no key ever                routes          cache · ledger · budget · dedupe          key read from env by the SDK only
```
- **Key handling.** `ANTHROPIC_API_KEY` is read from the process environment (or a git-ignored `.env`, loaded without overriding existing variables). Code only checks *presence*; the SDK reads the value. Status, health, ledger, cache, logs and responses contain no key (tests assert this). `.env` is in `.gitignore`; `.env.example` has placeholders only.
- **Structured output.** Each feature forces one tool call whose `input_schema` is the pydantic model's JSON schema; the reply is validated with pydantic and then by a feature-specific semantic check (`post_validate`) **before** it is cached. Invalid output → `invalid_response` → deterministic fallback; no retry (so no surprise cost).
- **No DB lock during network calls.** AI routes (`backend/ai_routes.py`) open short, separate SQLite connections; they do not use the request-wide write transaction.
- **Limits.** Per-feature output-token caps (profile 2200, matching 3200, coach 900), SDK timeout 45 s, SDK retries 1, max 2 parallel provider calls, identical concurrent requests share one call (per-key lock + cache re-check).
- **Budget.** Before each call a pessimistic cost estimate is checked against the feature cap (profile $1.50, matching $2.50, coach $1.00, evaluation $1.50) and the total cap (default **$4.50**, hard maximum $5.00, leaving ≥ $2 of a $7 balance in reserve). Exhausted → `budget`, no call. No auto-reload or purchase exists in the code.
- **Ledger (`ai_usage`)**: feature, model, prompt version, status, cache status, tokens, latency, cost, user id, synthetic flag. **No prompts, resumes or profile text.**
- **Cache (`ai_cache`)**: key = SHA-256 of feature, prompt version, model id, language and feature inputs. Only schema-valid, semantically valid results are stored. See below.

## Cache behavior
| Feature | Key includes | Invalidated when |
|---|---|---|
| Profile | resume text hash (redacted), role, intents, target | different resume or intent; explicit refresh |
| Matching | seeker role, profile hashes of seeker and every candidate, ordered candidate ids, filter signature, language | any relevant profile edit, different shortlist/filters/language, model or prompt version change, explicit refresh |
| Coach | requester role, both profile hashes, language | profile edit, language, model/prompt change, explicit refresh |
Page loads, navigation and reloads never call the AI. The browser result is also tied to filters/language/seeker profile and is dropped when they change. Stale entries are never deleted automatically (they are simply not reachable once the key changes).

## Hybrid matching boundary
Deterministic code (backend `eligible_ids` + the frontend's filters, capacity, relationship and price/availability filters) decides who may appear. The frontend sends its top candidates (shortlist ≤ 10, configurable 4–16 via `CAREERIDIAN_AI_SHORTLIST`); the backend drops anything not currently eligible, and the model only sees anonymous aliases (`c1…`). The AI response must contain exactly the shortlist (unknown, duplicate, missing refs or scores outside 0–100 are rejected). Ties break by the prior enhanced order. The AI routes are read-only: tests assert that no request, match, booking, notification, pass or profile row changes.

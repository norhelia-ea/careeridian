# Phase 3: Live AI integration (local academic prototype)

Branch `v3-phase3`. Status of each stage and what was actually verified. **No live Anthropic API call has been made by the build process** (see "Live API usage"). Everything below that touches a model was tested against a **mocked provider** and is labeled that way.

| Stage | Delivered | Verified with |
|---|---|---|
| 3A AI infrastructure | `backend/ai/` service, `GET /api/ai/status`, `.env` loader, ledger, budget caps, cache, de-duplication, smoke script | 19 unit tests (mocked provider) |
| 3B Smart Profile Builder | consent + career intent + PDF/DOCX upload + one structured call + review/apply UI (EN/ES) | 31 backend tests (synthetic PDF/DOCX, mocked provider) + browser checks (mock) |
| 3C Intelligent Matching | method C "Live AI re-rank" on top of unchanged A baseline and B enhanced rules | 15 backend tests + browser checks (mock) |
| 3D Conversation Coach | explicit "Generate with live AI" beside the unchanged rule-based coach | 6 backend tests + browser checks (mock) |
| 3E Validation | security/failure tests, evaluation harness with blinded human-rating sheets, analytics export | 7 security tests, 48 browser checks, harness run in MOCK mode |

Model id: `claude-sonnet-5-5` ($2 / $10 per million input/output tokens, from Anthropic docs fetched 2026-12-06). Override with `CAREERIDIAN_AI_MODEL`.

## Live API usage
- Live calls performed by Claude during the build: **0** (the key lives only on your computer; I never read it).
- Tokens / cost so far: **0 / $0.00** live. Mock "costs" in test databases are simulated token counts and are not real spend.
- To validate with the real model you run, on your computer: `python3 -m backend.ai.smoke` (one call, max 40 output tokens, prints status only), then the evaluation harness (below). See `RUN_LOCALLY.md`.

## What a user sees
- Labels everywhere AI output could appear: **Baseline rules**, **Enhanced rules**, **Live AI**, **Rule-based fallback**, **Cached AI result**.
- If the key is missing, invalid, out of credits, rate-limited, slow, or returns malformed output, the app keeps working with the deterministic features and says so in plain language. Registration and normal networking are never blocked.

## Files
`ARCHITECTURE.md` · `PRIVACY_SECURITY.md` · `METHODS_AND_PROMPTS.md` · `TEST_RESULTS.md` · `EVALUATION.md` · `RUN_LOCALLY.md` · `LIMITATIONS.md` · `PHASE4_READINESS.md` · `evaluation/mock/` (pipeline-validation outputs) · `evidence/` (browser-check JSON) · `../../screenshots/phase3/`.

# Appendix C. AI use record (how AI contributed to building Careeridian)

**Provenance and limits.** AI assistants (Claude, in claude.ai chat and in Claude Code) wrote most of the code and documents. This record uses only **available development records**: the planning chat (last updated 2026-11-21), the Git history (every commit from `99cc634` onward carries a Claude co-author trailer), project documents (`docs/phase2-1/ROOT_CAUSES.md`, `docs/phase3/*`), the evaluation outputs, and the owner's instructions as preserved in the working session. **No conversation is reconstructed.** The full transcripts of the earlier Claude Code sessions were not available to this record, so Phases 1 to 3 are documented from commits and documents, not from the original prompts. Quotes below are the owner's own words, short, and marked. This record was drafted by the AI assistant; the owner should review it before submission.

## 1. Representative development prompts (owner's words, from available records)

| Date source | Prompt (quoted or closely paraphrased, marked) | Purpose |
|---|---|---|
| Planning chat, 2026-11-21 | Idea described as a professional "Tinder" for an international student who struggles to get coffee chats because she needs a referral (paraphrase of the first message) | Ideation |
| Planning chat, 2026-11-21 | "si quiero que me ayudes a crear esta plataforma, necesitamos un plan alternativo" | Ask for a plan to get real professionals |
| Planning chat, 2026-11-21 | "solo hazme el plan y el prompt" (she would build in VS Code with Claude) | Scope: plan plus a build prompt |
| Phase 3 approval (working session) | Continue on the existing branch; no push, no deploy; "Do not claim customer validation based on synthetic profiles or automated tests." | Guardrails for live testing |
| Same session | "Never print, expose, log, commit, or transmit the API key outside the official provider authentication mechanism." | Security rule |
| Same session | "pero estas pruebas no las puedes hacer tu?" | Human push to reduce her manual work |
| Final tasks (this package) | Fix years overestimation, rerun, validate Spanish, produce workbook, analytics, appendices, ZIP; "Do not fabricate human ratings or claim that AI is superior without supporting evidence." | Final evidence package |

## 2. AI recommendations and what happened to them

| AI recommendation (source) | Outcome | What the human or the evidence changed |
|---|---|---|
| "A swipe app with no logic is a mockup"; justify AI against a plain filter (planning chat) | **Accepted** | AI scoped to ordering with explanation, resume to profile, and conversation prep; rules kept as baseline |
| Build prompt: Next.js or Vite+React, SQLite or Supabase (planning chat) | **Modified** | Built with Vite + React + TypeScript and FastAPI + SQLite |
| Human approval before any outreach (planning chat) | **Accepted** | "Offer to meet" and "Let's connect" are explicit actions; the AI "never contacts anyone for you" |
| AI-drafted introduction message (planning chat) | **Not built** | Messaging was explicitly out of scope later; no drafting feature exists |
| 25+ case evaluation harness (planning chat) | **Partly met** | 7 matching scenarios, 3 coach scenarios, 8 resume scenarios (18) plus the automated test suite (206 tests); fewer than 25 |
| Dated CHANGELOG.md as build-history evidence (planning chat) | **Not followed** | No changelog file; this appendix is reconstructed from Git |
| Recruit real professionals; log a LinkedIn baseline (planning chat) | **No record in the project** | The repository has no such data; customer validation is therefore **not claimed** |
| Force the model to call a tool for structured output (Phase 3A design) | **Rejected by the model, then modified** | HTTP 400 on the live model; replaced by automatic tool choice plus pydantic validation |
| Show the model's score as a percentage | **Rejected in design** | Shown as a "relevance rating"; never a probability |
| Count year-only dates as January to December | **Found wrong by testing** | Replaced by a mid-year convention (see section 5) |

## 3. Human decisions and corrections (documented)
- Scope control: no new features beyond the product (no messaging, real payments, subscriptions), local commits only, no push or deployment.
- Safety: the API key lives only in her computer's environment file; the key is never typed in chat; a lower approved budget with a hard cap; "Use temporary databases and synthetic identities for testing."
- Data protection: preserve registered users, photos and the existing database; never restore an older database.
- Honesty rules set by the owner: label mocks as mocks; no claims of improvement without comparative evidence; independent human reviewers; do not start the next phase.
- She chose to run local terminal steps herself because the assistant's environment could not call the API with her key.

## 4. Verification methods used
- **Automated tests** on temporary databases: 206 backend tests pass at the final commit; TypeScript type check clean.
- **Mock-provider browser suite** (48 checks) before any live call; later **live browser walkthroughs** on a local server with a temporary database.
- **Ledger reconciliation:** every AI call is recorded (feature, status, tokens, latency, cost); costs in the reports come from the ledger.
- **Server-side checks of AI output:** IDs must belong to the approved shortlist; hard constraints re-validated; invalid output never cached.
- **Synthetic ground truth** for resumes (role, organization, years, languages, injected instructions).
- **Blind human-rating sheets** (labels X/Y/Z, key kept in a separate file). **No ratings exist yet.**

## 5. Meaningful failures (kept on purpose)
1. **Forced tool choice rejected** by the model (HTTP 400) on the first live smoke test (`83f07c1`).
2. **Python 3.9 incompatibility** (`Path | None`) found only on the owner's computer.
3. **Missing AI table** in the real database (fixed additively; no data touched).
4. **First partial evaluation run lost** its results (spent but unrecorded); the harness now saves partial results at exit.
5. **Matching truncated** at 1800 output tokens with 10 candidates (live), then **`null` in an optional field** rejected by the validator (live); both fell back to rules with a visible label and were fixed with tests.
6. **Coach C3 failed once** (`invalid_response`); a retry was accepted; the cause was not diagnosed.
7. **Years over-count:** the AI-extracted dates were fine, but my deterministic calculation treated year-only dates as January to December. In addition, two of the first reference values (15 and 8) were loose. Corrected reference: 14, 12, 7, 5, 4, 0. Result after the fix: 6 of 6 exact in the live rerun.
8. **A stale "no AI model is connected" message** stayed on screen after live AI existed; reworded.
9. **Spanish gaps:** field classification and several texts only understood English; main fixes made, residual English listed in the limitations.
10. **Two tests that failed depending on the hour** (Eastern Time vs UTC); the product was right, the tests were fragile; fixed.

## 6. Examples by area
- **Coding:** FastAPI backend and migrations (`99cc634`); AI service layer with validation and budget caps (`df0d004`); attribution of the recommendation method on connection requests (`aea68d4`); null handling in validators (`ebe12b7`); years calculation (`1751706`).
- **Design:** two-sided landing and six-step onboarding (`19f08c4`); status labels (Baseline, Enhanced, Live AI, Cached AI, Rule-based fallback); consent screen before any resume leaves the computer.
- **Testing:** security and failure tests, mock-provider browser suite, then live validation; time-stable tests.
- **Evaluation:** seven matching scenarios with identical pools for Methods A, B and C; coach comparison; resume extraction against synthetic ground truth; blinded rating sheets.

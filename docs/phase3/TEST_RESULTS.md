# Test results (by type, with the real execution environment)

| Type | Result | Environment |
|---|---|---|
| Backend unit + API + regression (pytest) | **201 passed** (123 pre-existing + 78 new: 3A 19, 3B 31, 3C 15, 3D 6, 3E 7) | Anthropic cloud workspace, Python 3.13, temp SQLite DBs; also re-run on the project's Mac VM (Python 3.10) at the 3A+3B checkpoint: 173 passed |
| TypeScript | `tsc --noEmit` clean; `vite build` OK | cloud workspace (the Mac VM cannot run Vite/esbuild binaries) |
| Deterministic suggestions | 8/8 (`node tools/check_suggestions.mjs`) | cloud |
| Browser, Phase 3 (**MOCKED AI provider**) | **48/48** (`tools/e2e_phase3.py`; `docs/phase3/evidence/`) | cloud Chromium (Playwright), temp DB, throw-away ports |
| Browser regression Phase 2.2 (no key configured) | **125/125** (one assertion text updated from "Coming soon" to "Not available") | same |
| Browser regression Phase 2.1 | **52/52** | same |
| Live API (real model) | **not run** | requires your key on your computer |
| Synthetic scenario harness | run in **MOCK** mode only (`evaluation/mock/`) | cloud |
| Human evaluation | **not done**; blinded sheet generated, ratings empty | n/a |

Failure scenarios covered with mocked providers (backend and browser): missing key; invalid/rejected key; insufficient credits; rate limit; timeout; network error; invalid structured response (wrong shape, unknown/duplicate/missing refs, score out of range, duplicate coach questions); budget exhaustion (including the status endpoint); concurrent identical requests (one provider call); cache hit/miss/invalidation (profile edits of seeker or candidate, language, filters, shortlist, model change, explicit refresh); prompt injection in a resume and in a profile; unreadable/scanned/fake/oversized files; key and resume text absent from responses, ledger, cache, logs. Not exercised against the real provider: actual error classes raised by the Anthropic SDK (mapped by `AnthropicProvider` but only unit-exercised through the stable codes).

Mock caveat: the mock provider returns canned/heuristic output. Passing mock tests shows the plumbing, validation and fallbacks work. It says nothing about the quality of the real model's suggestions, rankings or questions.

Observed during testing (kept as honest evidence): a first browser run failed because results were served from cache across scenarios (the test, not the product, was wrong: it re-used one student for a failure case); a "You're connected" modal intercepted clicks in the coach test; the first years-of-experience expectation in the test was wrong (year-only dates count as whole years, giving 15 for 2012-present); a regression run on a reused database produced two false failures that disappeared on a clean database. One product change came from testing: the unavailable-resume badge now says "Not available · AI not set up here" instead of "Coming soon".

# Phase 3.1 test results

Counts are per suite; suites overlap in what they exercise and are **not** added together.

| Suite | Environment | AI | Result |
|---|---|---|---|
| Backend pytest (`backend/tests`) | VM, Python 3.10, temp DBs | mocked | **222 passed**, 0 failed (Phase 3 baseline 206; +16 in `test_phase31.py` and one budget assertion updated 2200 → 3600) |
| TypeScript `tsc --noEmit` | VM | n/a | clean |
| Playwright E2E `tools/e2e_phase31.py` | founder's Mac, headless Chromium, temp DB, synthetic identities | **live** | **60 / 60 checks passed** on the final run (earlier runs: 36/38 then 58/60; the failures were script defects, fixed) |
| Phase 3.1 evaluation, matching/coach/resume | founder's Mac | **live** | see `LIVE_AI_EVALUATION.md` (22 calls) |
| Mock evaluation (pipeline only) | VM | mocked | 9/9 matching, 4/4 coach, 9 extractions; says nothing about AI quality |
| Real-resume founder UAT `tools/uat_real_resume.py` | founder's Mac | live (cached on the final run) | 8/8 checks pass (see below) |

## Honest notes on the E2E script
- Two of the 60 assertions are weak: **A2** ("studies not listed as a job") and **A9** ("one profile after double click") do not really test what their names say (A2 is always true; A9 is not observable through the public API because registered users are not listed). The student-status rule is tested in `backend/tests/test_phase31.py`; the double click was checked by hand (one request sent, one profile) and in A5/B1 (one profile reachable). Count them as 58 meaningful checks.
- C5 asserts only that the rule-based panel exists (`count >= 0` is always true); it was verified visually in screenshot 07.
- Responsive checks are overflow checks at 390/768/1280/1440 on Discover, Profile, Chats, Register; they do not check visual quality. Screenshots exist for 390 and 1440.
- Spanish was checked only for the profile photo copy (script) and by looking at screenshots 13 and 14. The rest of the Spanish UI was not re-verified screen by screen in Phase 3.1.

## Real-resume founder UAT (the founder's own CV; analysed and discarded, not saved)
Passed: no student status as job/current role; SBS supervisor and both intern roles kept; GWU "in progress" not completed; contact data absent; nothing about nationality/immigration inferred; no "future" claims; years in range. Found during this test: a real defect (response truncated at 2,200 output tokens → fixed to 3,600, found because a real CV is longer than the synthetic ones) and two minor extraction issues (see `KNOWN_LIMITATIONS.md`).

## Classification of evidence
Automated tests and mock AI: backend suite, mock evaluation. Live AI on synthetic data: evaluation run, E2E. Founder UAT: built-in browser walk-through and the real-resume run. Independent human evaluation: **none**. Real customer validation: **none**.

## Regression tests added for defects found
Student status as job, summary fallback, past dates, cached-object mutation, interest mapping, expected graduation, people-to-meet persistence and migration, partial update, prompt date, cache key vs identity fields, no identifiers in the AI prompt, over-long lists trimmed, background field from industry.

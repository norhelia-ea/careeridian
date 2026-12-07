# Final verification notes (Phase 3.1 completion)

## 1. Graduation date reported as unreadable
- Reproduced locally (no external AI, no personal data printed). PDF text extraction **did** contain the Bachelor's date. The redaction step then removed it: the street-address pattern matched a year at the end of one line plus the next heading as "number + words + PL" (Place) because it crossed line breaks and ignored case, producing `[address removed]`. The AI therefore never saw the date.
- Fix: address pattern now matches only within one line and only capitalised words; identifier pattern now needs a digit (plain words after "visa"/"id" were also being redacted). The founder's CV now keeps "December 2017"; email, link and phone are still removed.
- Truncation: `ParsedResume.truncated` is detected and reported; the CV (7.6k chars) is not truncated. No OCR is performed; scans fail safely with `no_text`.
- Verified by 2 unit tests and a local parse. **Not verified end to end** (the AI step was not re-run with the real CV; it needs her explicit approval).

## 2. Years of experience (9 vs 7)
The calculator takes the union of job intervals including internships; year-only dates count as mid-year; overlaps are counted once; "present" = current month. The CV's own text says 7 years for the full-time supervision role; internships from 2016-04 make 9. The review screen now explains this in the user's language and the value is editable. Nothing is hard-coded to her history.

## 3. Ranking attribution
Requests now record the real position at which the person was first shown in the list (position map keyed by method and list identity), so skipping a card does not renumber others. Verified: skip one, connect to the next -> stored position 2, method `enhanced`. Not re-run in the browser: AI-ordered lists. Older rows are unchanged.

## 4. Spanish localization
`tx()` (English text -> Spanish, falling back to English) added for the older post-login screens, plus vocabulary (days, languages, industries, goals, specialties, meeting formats) and rule-based explanations. Scan of 11 pages: only user-written content (and synthetic profile quotes) remains in English. Not covered: dialogs, notifications, error/validation messages, the Evaluation page. Live AI follows the selected language; user content is never translated.

## 5. Regression report (counts are per suite, never summed)
| Suite | Env | AI | Executed | Passed | Failed | Notes |
|---|---|---|---|---|---|---|
| Backend pytest | VM py3.10, temp DBs | mocked | 230 | 230 | 0 | Final. Historical: Phase 3 = 206; Phase 3.1 earlier = 222/224 |
| TypeScript `tsc --noEmit` | VM | n/a | 1 | clean | 0 | |
| Vite production build | not run in VM (macOS node_modules lack the Linux rollup binary) | n/a | 0 | — | — | **Run `npm run build` on the Mac** |
| Playwright `e2e_phase31.py` | founder's Mac | live (synthetic) | 60 | 60 | 0 | 2 weak assertions (A2, A9) and 1 vacuous (C5) |
| Playwright `e2e_phase31_uat2.py` (UAT round 2, synthetic CV) | founder's Mac | live (3 calls, ~USD 0.05) | 26 | 26 | 0 | Run 1: 25/26 (U7 clipping, fixed in 087e91d); run 2: all PASS. Items 38 and 45 not covered |
| Playwright `e2e_phase31_final.py` | founder's Mac | none | 32 | 32 | 0 | ES pages 13, rank 3, responsive 16 |
| Real-resume UAT | founder's Mac | live (cached on final run) | 8 | 8 | 0 | founder's CV, not committed |
| Frontend unit tests | — | — | 0 | — | — | none exist |
Skipped/blocked: independent human ratings (none collected), real-customer validation (none).

## 6. Additional live AI in this stage
None. No new paid calls were made after the Phase 3.1 evaluation (22 calls, ~USD 0.32 estimated). Figures are estimates from token counts, not billing records.

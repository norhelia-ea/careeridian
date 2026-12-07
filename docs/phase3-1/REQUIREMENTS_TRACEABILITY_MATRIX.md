# Requirements traceability matrix (Phase 3.1 completion)

**Provenance.** The original Phase 3.1 prompt text was not re-read verbatim in this stage; requirements are reconstructed from the Phase 3.1 root-cause register, user-acceptance notes, readiness report, and the completion brief (sections 3–24). IDs are therefore mine, and the list is material requirements (51), not every sentence of the prompts.
A requirement is "verified" only if a test, script run, or reviewed screenshot supports it, not because code was modified.

**Totals:** Implemented and verified **37** · Implemented but not fully verified **11** · Partially implemented **4** · Not implemented **0** · Not applicable **2** (total 54).

| ID | Requirement | Status | File / function | Verification method | Evidence / UAT item | Remaining limitation | Decision |
|---|---|---|---|---|---|---|---|
| R01 | Resume data flow: student status separate from work experience | Implemented and verified | ai/profile.py reconcile; ResumeAssist.tsx | tests + E2E + real-resume UAT | UAT #1 | — | Keep |
| R02 | Past dates not described as future; date supplied to model | Implemented and verified | ai/profile.py | test_phase31; live eval | UAT #2 | Text heuristic | Keep |
| R03 | Graduation date survives redaction | Implemented but not fully verified | ai/resume.py _STREET | 2 unit tests; local parse | UAT #3 | AI step not re-run with the real CV (needs approval) | Founder to re-run once |
| R04 | Experience years: methodology explained and editable | Implemented and verified | profile.py years_of_experience; ra.yearsNote | unit tests; doc | UAT #4 | Definition-dependent (9 vs 7) | Keep |
| R05 | Truncation handled safely and budget sufficient | Implemented and verified | ai/config.py; Capped | log + real CV | UAT #5 | Very long résumés | Keep |
| R06 | Industry preferred over functional area | Implemented and verified | ai_routes.py | real CV; weak unit test | UAT #6 | Weak test | Keep |
| R07 | People to Meet saved for students and used | Implemented and verified | student_profiles.people_to_meet | E2E B2; migration copy test | UAT #7 | Migration not yet applied to real DB | Apply per instructions |
| R08 | No duplicate objectives; no invented goals | Implemented and verified | ResumeAssist/Onboard | tests | UAT #8 | — | Keep |
| R09 | No repeated/administrative questions | Implemented but not fully verified | prompt + server filter | live eval 0 admin questions | UAT #9 | Not counted in browser | Document |
| R10 | Learning text from approved topics | Implemented and verified | Onboard.tsx | E2E A6,B1 | UAT #10 | — | Keep |
| R11 | Review shows everything that will be saved | Implemented and verified | Onboard.tsx | E2E A7 | UAT #11 | Seven fields checked | Keep |
| R12 | Back/forward keeps conversation choices | Implemented and verified | Onboard.tsx | E2E A8 | UAT #12 | — | Keep |
| R13 | Resume suggestions are not pre-selected | Implemented and verified | ResumeAssist.tsx | E2E A6 (user ticks) | — | Applying with nothing ticked applies nothing (UX note) | Document |
| R14 | Matching uses prior experience, goals, people-to-meet | Implemented and verified | ai/matching.py | E2E C1,C2; live eval | UAT #13 | Quality not human-rated | Keep |
| R15 | Mutual-value explanation quality | Implemented but not fully verified | ai/matching.py | live eval only | UAT #14 | 0 human ratings | Pending pilot |
| R16 | Bidirectional matching (student↔professional) | Implemented and verified | matching.ts; ai/matching.py | E2E E1; live eval M9 | — | One professional-side scenario | Keep |
| R17 | Deterministic safeguards on AI ranking (no ineligible/duplicate ids) | Implemented and verified | ai/matching.py validation | live eval 0 violations in 9/9 | — | — | Keep |
| R18 | Request records real rank position and method | Implemented and verified | LiveRank.tsx positionOf; Discover.tsx; app.py | final e2e RANK (position 2, 'enhanced') | UAT #29 | AI-order path not re-run in browser; old rows NULL/1 | Keep |
| R19 | Skipping does not reset original rank | Implemented and verified | LiveRank.tsx | final e2e RANK | UAT #29 | — | Keep |
| R20 | Discover: single AI label, single re-rank control | Implemented and verified | LiveRank.tsx | E2E C3,C4 | UAT #16,#17 | — | Keep |
| R21 | AI explanation primary, rule-based secondary, score as detail | Implemented and verified | WhyPanel.tsx | screenshot 07 | UAT #18,#19 | Visual only | Keep |
| R22 | No duplicate tags on cards | Implemented but not fully verified | ProfileCard.tsx | code only | UAT #15 | No check | Document |
| R23 | Cache invalidation on profile/constraint change | Implemented but not fully verified | ai cache key; LiveRank key | unit tests only | UAT #30 | No browser test | Founder to test |
| R24 | My Profile: all fields editable, no unrelated overwrite | Implemented but not fully verified | Profile.tsx | partial (B1,B2) | — | Not exhaustively tested | Document |
| R25 | Photo layout, preview/confirm, replace/remove | Implemented and verified | PhotoManager.tsx | E2E B4; screenshot 05 | UAT #21,#22 | Replace/remove flows partly tested | Keep |
| R26 | Photo persistence after reload | Implemented and verified | /api/profile/photo | E2E B4 | UAT #25 | Sign-in persistence not tested | Keep |
| R27 | Counterpart-facing photo and nav avatar | Implemented but not fully verified | ProfileCard.tsx | not tested | UAT #26 | Not tested | Document |
| R28 | Internal ID hidden in normal UI | Implemented and verified | Profile.tsx | E2E B3 | UAT #23 | Shown for synthetic profiles in Demo Mode | Keep |
| R29 | Long text readable; sticky Save not covering fields | Implemented and verified | ResumeAssist.tsx AutoText; Profile.tsx | uat2 U7 | UAT #24,#37 | Review screen only; My Profile not retested | Keep |
| R30 | Demo Mode panel layout | Implemented and verified | Shell.tsx | screenshot 15 | UAT #20 | — | Keep |
| R31 | Complete Spanish localization | Partially implemented | i18n.ts tx(); es.json; es-ui.json | final e2e ES scan (11 pages) | UAT #28 | Dialogs, notifications, error messages, Evaluation page not scanned | Do not claim full ES support |
| R32 | Language switch does not reset selections | Implemented but not fully verified | i18n.ts | not tested | — | Not tested | Document |
| R33 | Conversation Coach: grounded, 3 questions, no promises (student) | Implemented and verified | ai/coach.py | E2E D6-D8; live eval 4/4 | — | Professional-side coach not exercised | Keep |
| R34 | Investigate earlier undiagnosed coach failure | Implemented but not fully verified | — | no evidence available | — | No historical log retained for it | Documented as unresolved |
| R35 | Student journey (17 steps) | Partially implemented | — | E2E A–D | — | Sign-out/in, notifications, saved profiles not covered | Document |
| R36 | Professional journey (15 steps) | Partially implemented | — | E2E E1, ES walkthrough, API respond | — | Pro resume onboarding and availability editing not re-run | Document |
| R37 | Marketplace integrity (duplicate request, mutual, booking) | Implemented and verified | app.py | E2E D1-D5 | — | — | Keep |
| R38 | Database migration safe and idempotent | Implemented and verified | db.py migrate | copy-DB test: idempotent, all rows preserved | — | Not applied to real DB | Instructions provided |
| R39 | Existing data preserved (real DB untouched) | Implemented and verified | — | row-level compare with backup; file hash unchanged | — | — | Keep |
| R40 | Live AI reliability and cost safeguards | Implemented but not fully verified | ai/service.py, config | earlier phases' tests; live eval | — | Not re-tested this stage | Document |
| R41 | Responsive 390/768/1280/1440, no overflow | Implemented and verified | — | E2E F (4 pages, EN) + final (EN+ES, 5–6 pages × 4 widths) | — | Overflow only; visual quality not assessed | Keep |
| R42 | Founder UAT checklist with evidence | Implemented and verified | docs | this stage | — | — | Keep |
| R43 | Regression report with separated counts | Implemented and verified | docs | this stage | — | — | Keep |
| R44 | Comparative workbook Phase 3.1 sheets; blank blind sheets; separate key | Implemented and verified | docs/phase3-1/xl | files inspected | — | Ratings empty by design | Keep |
| R45 | Marketing analytics: populations separated | Partially implemented | docs/phase3-1/xl | workbook | — | No customer data exists | Keep |
| R46 | Privacy audit and temp-file cleanup | Implemented and verified | — | uat_tmp removed; scans | — | See PRIVACY_AUDIT.md | Keep |
| R47 | Final evidence ZIP v2 verified | Implemented and verified | repo root | inventory + checks | — | — | Keep |
| R48 | No push, no deploy, local commits only | Implemented and verified | git | git log/remote untouched | — | — | Keep |
| R49 | .env and API key preserved, not committed | Implemented and verified | .gitignore | git check-ignore | — | — | Keep |
| R52 | Coach: one generation control, AI first, rule-based for comparison, Copy copies active set, second-person wording | Implemented and verified | CoachPanel.tsx; ai/coach.py | uat2 U9-U13 | UAT #39-#43 | One synthetic pair | Keep |
| R53 | Onboarding scroll reset between steps | Implemented and verified | Onboard.tsx | uat2 U14 | UAT #44 | 1280 px only | Keep |
| R54 | Running stack matches the checkpoint (health build / prompt version) | Implemented but not fully verified | app.py /api/health | demo stack verified; founder stack as found was stale | UAT #45 | Founder stack not yet restarted | Founder to restart and confirm |
| R50 | Messaging | Not applicable | — | — | — | Outside product scope; absent by design | Documented, not built |
| R51 | Payments | Not applicable | — | — | — | No payment processing by design | Documented, not built |

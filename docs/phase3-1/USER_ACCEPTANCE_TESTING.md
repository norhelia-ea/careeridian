# User acceptance testing (founder, Phase 3.1)

Tester: the founder, with Claude driving the built-in browser and Playwright. Data: synthetic ("Lucia Test", a graduate student with 7 years in securities regulation), plus the founder's own CV for the resume step only. Temporary database. Dates: 2026-12-06/07.

| # | Journey | Result |
|---|---|---|
| 1 | Student, resume path: intent → consent → upload (docx) → analysis | Works. Review has sections; nothing saved yet (checked: no new profile before "Create my profile"). Suggestions are **not** pre-selected; the person ticks what to use. |
| 2 | Professional Background | Shows the 7-year regulatory summary, not "Student, M.S. …". Field "Which field was that experience in?" now follows industry (Finance), after a defect found here. |
| 3 | Make it personal | Approved interests, custom interest as learning topic, specialties, people to meet, objectives (deduplicated) all arrive; "What do you want to learn" is the editable summary of topics. |
| 4 | Conversations | Languages from resume pre-ticked (English, Spanish: stated in the CV), preferred language, "prioritize" disabled while "No preference", days/time/format; survive back/forward. |
| 5 | Review | Grouped sections with Edit links; matches saved data; double-click on "Create my profile" → one profile. |
| 6 | My Profile | Everything persisted after reload, including people to meet; long text readable; photo component vertical with the requested copy; DB id not shown; upload and reload keep the photo (synthetic PNG). |
| 7 | Discover | Rules by default; "Re-rank with live AI" disabled while running; result labelled Live AI; AI explanation first with "what they could gain" and "Limits"; rule-based explanation collapsed. One "Get a fresh AI result" control. |
| 8 | Connect | Double click → one request; duplicate rejected via API; mutual acceptance creates one match; booking inside the professional's slots; second scheduled booking rejected; not completed prematurely. |
| 9 | Conversation Coach | 3 distinct questions, no hiring/referral language, labelled Live or Cached AI. |
| 10 | Professional side | Discovery and live AI explanation work (a new-match dialog must be dismissed first). |
| 11 | Responsive/bilingual | No horizontal overflow at 390/768/1280/1440 on four screens; Spanish photo copy and screenshots checked. |
| 12 | Demo panel | Single readable column; prototype/synthetic disclosures kept (screenshot 15). |

Not done: paid-booking price change flow in the browser (covered by backend tests), sign-out/sign-in through the UI (profile reload and a fresh browser context with the same session id were used instead), full Spanish pass on every screen, a professional resume journey in the browser (professional resume suggestions are covered by the evaluation and backend tests), and any test with a person other than the founder.

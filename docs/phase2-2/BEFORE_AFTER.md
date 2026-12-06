# Before / after evidence and value hypotheses
Screenshots: `screenshots/phase2-2/after/` (before = Phase 2.1 landing in `before/`). Value statements are **hypotheses to test**, not results: technical tests do not show product-market fit or marketing effectiveness, and no conversion rate has been measured.

| Improvement | Evidence | Hypothesis (customer value) |
|---|---|---|
| Sign In + account menu + Sign Out | 08_sign_in_1280, 12_account_dropdown_1280, account_menu_*_{390,768,1280,1440} | Returning users reach their profile without hunting through demo tools → lower access friction |
| Two-sided landing | 01_landing_1280, 02/03_value_*, landing_390 | Separate student and professional promises → clearer reason for professionals to join (acquisition) |
| Portrait composition | 01_landing_1280 | A larger, connected visual communicates "mutual connection" faster |
| First step = name + role | 04_onboarding_step1_1280 | Starting with who you are feels like an introduction, not a form |
| Method choice (resume path shown as upcoming) | 05_method_selection_1280 | Signals a lower-effort future path; manual path works today → possible time reduction once Phase 3 exists |
| Suggested topics | 06_suggested_topics_student_1280, 10_pro_step4_suggestions_1280 | Chips instead of blank fields → reduced manual effort and fewer abandoned steps |
| Wider layout, step list, sticky actions | 09_pro_step3_1280, 11_pro_step5_1280, onboarding_step4_* | Less scrolling and whitespace; always-visible Continue |
| Review step with edit links | 07_review_student_1280 | Confidence before creating the profile |
| Funnel events (started, step completed, method, topics, completed + duration) | `test_phase22.py`, e2e checks | Lets the owner measure drop-off per step and, in Phase 3, manual vs AI-assisted onboarding on real users |

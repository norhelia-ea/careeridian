# Appendix A. Build history of Careeridian

**Rules for reading this appendix.** Dates come from two verifiable sources only: (1) Git commit timestamps in the project repository, and (2) the last-updated timestamp of the claude.ai planning chat. Screenshots are cited by the commit that first added them to Git, which is *not necessarily* the day the screen was captured or built. Where no verifiable date exists, the text says so. Product name: **Careeridian** (earlier names appear only where they are visible in the records: "Bridge" in the planning chat, "Circl" in the code baseline and early screenshots).

**Honesty note on dates.** The Git history starts with a baseline snapshot commit on 2026-12-06. Versions v1 and v2 of the prototype were not committed one by one, so their build dates cannot be verified from Git. All 15 commits to date fall on 2026-12-06 and 2026-12-07 (UTC); it does not show how many days the earlier versions took.

| # | Stage | Verifiable date(s) | Evidence |
|---|---|---|---|
| 1 | Ideation and problem discovery | Planning chat last updated 2026-11-21 | claude.ai chat "App de networking profesional" |
| 2 | Initial MVP | Commit `cfaa5a1`, 2026-12-06 02:01 (-05:00) | Git, screenshots/before, screenshots/after |
| 3 | Two-sided marketplace | `99cc634` 2026-12-06 02:25 (-05:00); `0d6db08` 03:00 (-05:00) | Git, screenshots/phase2 |
| 4 | Product and brand refinement | `f9d0335`, `e1708af`, `a399b3d` 2026-12-06 09:12 UTC; `19f08c4` 14:39 UTC | Git, screenshots/phase2-1, phase2-2 |
| 5 | Live AI integration | `df0d004` 15:34 UTC; `13dd92b` 16:02 UTC; `83f07c1` 17:05 UTC; `aea68d4` 17:24 UTC; `ebe12b7` 18:02 UTC | Git, screenshots/phase3 |
| 6 | Testing and validation | `bbbf039` 18:06 UTC (2026-12-06); `1751706` 2026-12-07 04:29 UTC; later commits in this package | Git, docs/phase3, live evaluation folders |

---

## 1. Ideation and problem discovery

**Objective.** Turn a first-hand problem into a product idea that fits the course requirements (a working system, not a mockup; a baseline; evidence of testing).

**What happened (from the planning chat, last updated 2026-11-21).**
- The owner, an international student in the U.S., described the idea as a professional "Tinder": people willing to help are matched with students who want help, so both sides know a support meeting will happen. Her stated pain: coffee chats are hard to get because she must find a referral, and today that is done by cold LinkedIn contact.
- The assistant read the course brief and mapped it to the rubric: one deck of 12 slides plus Appendices A to D; a working system; a baseline; at least 25 evaluation cases for an agentic system or at least 5 users for a customer product; graduate-level extras (scenarios, architecture alternative, scale risks, a $250,000 question).

**Important design decisions.**
- The product promise: **the professional has already agreed to help**, which removes the cold message.
- AI must be justified against a plain filter. The chosen roles for AI: relevance ordering with explanation, profile building from a resume, and conversation preparation.
- A human always decides who to contact (no automatic outreach).

**Problems discovered.**
- A swipe interface with no logic is a mockup and would not count.
- Two-sided marketplace: both sides are needed for any test.
- Competitors exist (LinkedIn, alumni networks and others named in the chat); the chat recommended verifying which are still active.

**Improvements / outputs.** A plan to recruit both sides, a baseline idea (log of the owner's own recent LinkedIn outreach), a week-by-week timeline, and a build prompt for Claude Code.

**Screenshots.** None. This stage has no product screens; it is conceptual.

---

## 2. Initial MVP

**Objective.** A clickable, working front end to test the matching idea, with two transparent rule sets.

**Functionality introduced (baseline commit `cfaa5a1`, 2026-12-06).** Frontend-only prototype named "Circl": onboarding, Discover cards with a "why you might connect" panel, a match moment, My Matches, a demo evaluation screen that compared **Baseline** and an **AI-enhanced (simulated)** mode. Baseline and Enhanced rules live in `src/lib/matching.ts`.

**Design decisions.** Rule sets kept explicit and explainable; the "AI-enhanced" mode was clearly labeled as **simulated**, and the evaluation screen stated that demo numbers come from one person clicking synthetic profiles and are not evidence.

**Problems discovered.** No backend or persistence; one browser equals one user; the "AI" was not real.

**Improvements implemented later.** Stages 3 and 5 (backend, real AI).

**Screenshots.** `screenshots/A1_initial_discover_circl.png` (the `before` set, Circl sidebar layout), `A2_match_moment.png`, `A3_demo_evaluation_screen_simulated.png`. Date basis: first added to Git in `cfaa5a1` (2026-12-06), not a capture date.

---

## 3. Two-sided marketplace development

**Objective.** Make both sides real: independent registration for students and professionals, bidirectional discovery, persistent data.

**Functionality introduced.**
- `99cc634` (2026-12-06): FastAPI + SQLite backend, independent registration, bidirectional discovery (students find professionals, professionals find students).
- `0d6db08` (2026-12-06): 60-profile **synthetic** population (20 professionals, 40 students), importer with dry-run, optional specialties, 60 synthetic portraits, photo upload for registered users, evaluation scenarios, and 86 backend tests.

**Design decisions.** Synthetic profiles are labeled as such; the registered users and uploaded photos are never overwritten; additive and idempotent migrations; the importer repaired 46 generated sentences and one non-ASCII id (`docs/phase2/DATASET_CHANGES.md`).

**Problems discovered.** Data quality issues in the supplied dataset (grammar such as "1 years", non-ASCII ids that break URLs across macOS forms).

**Improvements implemented.** Repairs above; backups kept private and ignored by Git (`def013f`).

**Screenshots.** `A4_student_discover_portraits_specialties.png`, `A5_student_matches.png` (set `phase2`, first added in `0d6db08`).

---

## 4. Product and brand refinement

**Objective.** Fix review findings, make the flows coherent, and introduce the Careeridian brand.

**Functionality introduced.**
- `f9d0335`, `e1708af`, `a399b3d` (2026-12-06 09:12 UTC), Phase 2.1: Careeridian brand, "My Connections" terminology, notifications, a booking price recorded at booking time, Eastern-Time slots, a guard against completing future chats, demo-only simulation flagged.
- `19f08c4` (2026-12-06 14:39 UTC), Phase 2.2: account menu with Sign Out, Sign In, two-sided landing, a single six-step onboarding for both roles, deterministic suggested topics, onboarding funnel events (no free text), English and Spanish dictionaries.

**Important design decisions.** Price is stored on the booking (an agreed price never changes on reschedule); a server check returns 409 if the price changed in the meantime; the resume path was shown as unavailable behind a capability flag until it truly existed.

**Problems discovered** (`docs/phase2-1/ROOT_CAUSES.md`; the record does not say who first spotted each):
- A professional saw herself in the scheduling modal instead of the student.
- The celebration dialog offered "Schedule a coffee chat" even after one was booked.
- A professional's price flipped from free to $15 on merely toggling "Paid", and every screen showed the current price instead of the agreed one.
- Time-zone and slot handling were inconsistent.

**Improvements implemented.** Each defect has a documented root cause and fix; the counterpart is now shown to each side; the call to action derives from persisted bookings; price is a draft saved explicitly.

**Screenshots.** `A6_landing_before_phase22.png` (previous landing), `A7_landing_phase22.png`, `A8_scheduling_modal_student_free.png`, `A9_my_connections_student.png`, `A10_method_selection.png`, `A11_sign_in.png` (first added in `a399b3d` and `19f08c4`).

---

## 5. Live AI integration

**Objective.** Add three AI features that are optional, transparent, validated and budget-capped, with deterministic fallbacks.

**Functionality introduced.**
- `df0d004` (3A, 3B): AI service layer (lazy SDK import, structured output validated by pydantic, timeouts, bounded retries, usage ledger, budget caps, cache), resume upload (PDF or DOCX, 5 MB, no OCR, in memory only, contact redaction), one structured call for extraction and suggestions, deterministic years calculation, a review screen with consent and no auto-selected items.
- `13dd92b` (3C, 3D, 3E): matching re-ranking of a bounded, server-validated shortlist under anonymous aliases; Conversation Coach; evaluation harness with blinded human-rating sheets; documentation. At this commit all provider results were **mocked**.
- `83f07c1`, `aea68d4`, `ebe12b7` (2026-12-06, 17:05 to 18:02 UTC): first real calls and the fixes they exposed; attribution of the recommendation method on every connection request.

**Important design decisions.** Rules decide who may be shown; AI only reorders up to ten people and explains. AI output is cached only after validation. The model's relevance score is shown as a "relevance rating", never as a probability. Labels: Baseline rules, Enhanced rules, Live AI, Cached AI, Rule-based fallback.

**Problems discovered by running live** (not visible with the mock):
- The model rejects a forced tool choice (HTTP 400); the provider now uses automatic tool choice plus an explicit instruction, with validation afterwards.
- A Python 3.9 incompatibility on the owner's computer.
- A missing AI table in an existing database (now created additively).
- Matching output truncated at 1800 tokens with 10 candidates.
- The model returned `null` in an optional text field, which the validator rejected.

**Improvements implemented.** Each of the above has a fix and a test (see Appendix C and the technical summary).

**Screenshots.** `A12_MOCK_extraction_review.png` (MOCK), `A13_MOCK_rule_based_fallback.png` (MOCK), `A14_REAL_live_ai_matching_insight.jpg`, `A15_REAL_coach_live_ai_vs_rule_based.jpg`. Each filename says REAL or MOCK.

---

## 6. Testing and validation

**Objective.** Produce credible, honest evidence; fix what testing exposes; freeze the prototype.

**Functionality / work introduced.**
- `bbbf039` (2026-12-06): live evaluation report and real-labeled screenshots.
- `1751706` (2026-12-07 04:29 UTC): years-of-experience correction, Spanish field mapping, clearer status wording, partly translated strings, time-stable tests.
- Later commits in this package: raw outputs, comparative workbook, analytics export, final documents.

**Design decisions.** Synthetic identities and temporary databases only; no human ratings fabricated; blind sheets with a separate key; costs reconciled from the usage ledger.

**Problems discovered.**
- The years calculation over-counted year-only dates by about one year (5 of 6 scored resumes against a corrected reference; the first reference itself had two loose values).
- A Spanish classification bug (functional area shown as "Other industries").
- Two test failures that depended on the time of day (default booking calendar is Eastern Time, tests assumed UTC).
- A contradictory status text beside a live AI insight.

**Improvements implemented.** Fixed with tests; repeated the live resume evaluation (6 of 6 exact on years). Details in the technical summary.

**Screenshots.** `A16_REAL_professional_live_ai_insight.jpg`, `A17_REAL_paid_booking_confirmed.jpg`, `A18_REAL_mobile_rerank_fallback_failure.jpg`, `A19_REAL_mobile_rerank_after_fix.jpg`. The Spanish live-AI onboarding and Discover re-rank were verified in the browser on 2026-12-07 but those screen captures were not saved to files, so none is included.

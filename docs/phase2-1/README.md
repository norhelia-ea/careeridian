# Careeridian Phase 2.1: rebrand, UX refinement and workflow corrections

Branch `v3-phase2-1`, local only (no push, no deploy, no live AI, no Phase 3).

## What changed
- **Brand**: Circl. is now Careeridian everywhere a person can see it (landing, onboarding, registration, nav, browser title and favicon, metadata, messages, README). The logo is cropped unchanged from the supplied artwork (`public/brand/`). Tagline: "Professional connections without borders." Internal identifiers (`circl.db`, `CIRCL_*`, storage keys, API paths, table names) are intentionally unchanged.
- **Positioning**: U.S. job market only, international students first, 20-minute mutually agreed coffee chats, multilingual support kept. No recruiting, immigration or placement claims.
- **Terminology**: My Matches → My Connections, "It's a match!" → "You're connected!", Matched → Connected. Internal match tables untouched.
- **Notifications** (in-app, stored in the database): request received, request accepted, booking scheduled/rescheduled/cancelled. Bell with unread count, nav badges, mark-as-read, refresh every 8 s and on focus, deduplicated by `UNIQUE(user, kind, ref)`. The celebration shows once per side.
- **Scheduling/booking fixes** (see ROOT_CAUSES.md): counterpart shown correctly, CTA follows the persisted booking, agreed price preserved, Eastern Time label, future chats cannot be completed.
- **Explanations and starters**: rule-based templates rewritten; no verbatim repetition of long inputs; three distinct starters (career story, skills/transition, skill in use) in English and Spanish. Scoring weights unchanged.
- **UX**: wider layout (1400 px), side-by-side profile card with uncropped portrait, Requests cards with "Full profile" disclosure and bottom-aligned Accept/Pass, two-column My Profile, compact demo dock (bottom-left, one small button), ids and identity switching only in Demo mode, Availability price needs an explicit Save.
- **Demo simulation**: Demo mode → "Simulate accept/decline" on pending requests sent to a **synthetic** profile. Never for registered people, flagged `simulated`, excluded from Evaluation metrics (counted separately), creates no booking, chat or feedback.

## Schema (additive, idempotent)
`bookings.price`, `connection_requests.simulated_response`, `evaluation_events.simulated`, table `notifications`. Fresh installs get them from `schema.sql`; existing databases via `db.migrate()` on start.

Other files: ROOT_CAUSES.md, TEST_RESULTS.md, DATA_PRESERVATION.md, RUN_LOCALLY.md, LIMITATIONS.md. Screenshots: `screenshots/phase2-1/` (before = Phase 2, after = Phase 2.1, synthetic identities only).

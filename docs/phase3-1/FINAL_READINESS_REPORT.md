# Phase 3.1 final readiness report

**Decision: feature freeze recommended**, with the conditions at the end. No Phase 4 work was started.

## What changed (no new features)
Resume → profile data flow now keeps previous professional experience (not studies), keeps every approved item (bio is professional-only; summary, specialties, topics, interests, objectives, people to meet), never infers authorization/nationality, uses an explicit current date, and saves nothing until the end. Onboarding and Review are consistent; Discover has one clear AI control and an evidence-based explanation; profile photo and Demo panel layouts fixed; photo component is bilingual. One additive DB column (`people_to_meet`). Root causes: `ROOT_CAUSES.md`; field mapping: `DATA_FLOW_VALIDATION.md`.

## Evidence (kept by type)
Backend 222 passed; `tsc` clean; Playwright E2E 60/60 (58 meaningful) with live AI on synthetic data; live evaluation 22 calls: 9/9 rankings accepted, 0 violations, coach 4/4, resume 9 extractions with 0 student-status/future-date/administrative-question issues; founder UAT incl. her own CV. **No independent human evaluation, no real-customer validation.** Phase 3 results are unchanged and separate.

## Data
Real database untouched (row-level hash identical to the backup; migration not yet applied to it). Details in `DATA_PRESERVATION.md`.

## Cost
Live AI spend in Phase 3.1 is estimated at about USD 1.0–1.2 in total (two evaluation runs ≈ 0.65, E2E runs and browser checks ≈ 0.3, resume tests ≈ 0.1); exact figures are in the `ai_usage` table of the temporary demo database (`/tmp/careeridian_live_demo.db`) until the next `start`. Not reconciled against the provider console.

## Remaining defects: see `KNOWN_LIMITATIONS.md` (no Critical; High: no messaging feature, no human evaluation, demo identity is not authentication).

## Conditions for the freeze
1. Founder starts the normal API once on the real database to apply the migration and checks her profiles still open.
2. At least one independent person rates the blinded sheets before any claim about AI quality.
3. Before submission: `bash tools/live_demo.sh stop`, delete `.env` and `uat_tmp/` (contains her real CV), revoke the `norhe-api-key` in the provider console.

## Branch
`v3-phase3-1` (base `v3-phase3` @ `aecb811`, start tag `phase3-1-start`); review tag `phase3-1-review`. Nothing pushed or deployed.

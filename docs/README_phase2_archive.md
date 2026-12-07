# Careeridian

**Professional connections without borders.**

Careeridian connects international students with professionals who help them understand and navigate the **U.S. job market**, through
20-minute coffee chats that both people agree to (mutual opt-in). The MVP covers the U.S. job market only; multilingual support is kept.
It is not a recruiting, immigration-advice or job-placement service, and it is not a dating or traditional mentorship marketplace.
(Formerly "Circl."; internal identifiers such as the `circl.db` file, `CIRCL_*` variables and the browser storage keys are unchanged on purpose so no data or path breaks.)

> **Prototype honesty notes**
> - Accounts are **local demo identities**: no passwords, no tokens. The browser sends `X-User-Id`. This is **not secure authentication** and must not be deployed.
> - The 20 professionals and 40 students that ship with the app are **synthetic and fictional** (`is_synthetic = 1`, labelled in the UI). Registered users are separate rows and are never mixed up with them.
> - "Enhanced Rules (rule-based)" is local weighted rules and templates. **No AI model is called**, no API key exists in the project.
> - Scheduling creates no calendar event or video link. No payments exist. Evaluation numbers are demo clicks, not evidence.
> - Notifications are in-app only (stored in the database). No email, SMS or push service exists.

See `docs/phase2-1/` for what changed in Phase 2.1 (rebrand, terminology, notifications, booking/price fixes, demo simulation).

## Phase 2 additions

**Synthetic population.** `backend/seed_data.json` now holds 20 professionals + 40 students + 4 demo requests (the original 15 ids and 4 requests are preserved). The supplied dataset was normalised, not rewritten: see `docs/phase2/DATASET_CHANGES.md` (one non-ASCII id made ASCII, 46 generated sentences repaired, optional `specialties` added).

**Importer** (`backend/importer.py`): transactional and idempotent; the whole file is validated with the same models the API uses before anything is written; any rejection or error rolls everything back.
```bash
python3 -m backend.importer backend/seed_data.json --dry-run     # exact report on a COPY of the db; writes nothing
python3 -m backend.importer backend/seed_data.json               # insert missing synthetic profiles/requests only
python3 -m backend.importer backend/seed_data.json --update      # also update existing SYNTHETIC profiles whose data changed
```
Reports inserted / updated / unchanged / rejected. It can never touch registered users (`is_synthetic = 0`, ids `u-…`), and never deletes requests, matches, bookings, saves, passes or evaluation events. Ids must be ASCII `s-…` / `p-…`. On normal startup only *missing* synthetic profiles are inserted; to apply enriched data to the 15 original profiles in an existing database run the `--update` command once.

**Specialties.** Optional `specialties` (max 12, 60 chars each) for both roles: 17 suggestions plus custom entries, in onboarding, Profile editing, Discover cards and request details. Stored as a JSON column added by a safe migration. They are **not** used by Baseline or Enhanced Rules scoring (weights unchanged); they are exposed to a future provider through `toProviderProfile()`.

**Portraits.** `public/portraits/<profile-id>.jpg` for all 60 synthetic profiles, cropped by `tools/process_portraits.py` from the five supplied grids (borders detected from the separators, native resolution, no upscaling). Mapping: `docs/phase2/portrait-assignment.csv`. Tiles were paired with profiles by apparent seniority (professionals) and first-name gender convention only; nothing about nationality or language was inferred from faces, and each image file is used once. Swap two rows in the script's tables to re-pair. Missing portrait → monogram.

**Photo upload (registered users).** Profile → choose → preview → upload / replace / remove. JPG, PNG or WebP, 5 MB max; content is decoded with Pillow (extension and Content-Type are ignored), re-encoded as an optimised JPG ≤ 640 px without metadata, never upscaled. Files are named only from the validated user id and stored in `backend/uploads/profile-photos/` (override with `CIRCL_PHOTO_DIR`), which is git-ignored and separate from synthetic portraits. Endpoints: `POST/DELETE /api/profile/photo`, `GET /api/photos/{id}`. Photos survive restarts; deleting registered users also deletes their photos.
> **Not secure authentication.** Identity is still the `X-User-Id` header of a local demo identity. Anyone who knows or guesses a registered id can replace or delete that user's photo; there is no production-grade ownership protection.

**Evaluation preparation** (`evaluation/`, nothing has been run): 19 provisional scenarios, metrics (Precision@5, Recall@5, NDCG@5, groundedness, latency, cost), a results schema and `METHODOLOGY.md`. No AI results exist.

**Hero images.** `public/hero-landing.jpg` / `hero-onboarding.jpg` were not supplied and no image-generation capability was available, so the existing hero design/fallback is unchanged.

Tests: `npm run test:api` (backend tests), `npm run typecheck`, `npm run build`.

## Run it locally (two terminals, from this folder)

```bash
# one-time setup
pip3 install -r backend/requirements.txt
npm install

# terminal 1: API on http://127.0.0.1:8765  (creates backend/circl.db on first start)
npm run api            # = python3 -m uvicorn backend.app:app --host 127.0.0.1 --port 8765

# terminal 2: web app on http://localhost:5173  (Vite proxies /api to the API)
npm run dev
```

Checks: `npm run test:api` (backend tests), `npm run typecheck`, `npm run build`.
Port 8765 is used on purpose (8000/8001 are often taken). To use another database file: `CIRCL_DB=/path/to/file.db npm run api`.
You never need to delete `backend/circl.db`: on start the API upgrades an older database in place (additive migrations) and inserts any missing synthetic profiles. Delete it only for a completely fresh start.

## Architecture

```
Browser (React 18 + Vite + TS + Tailwind)
  src/state/store.tsx   API-backed store. Keeps only the chosen demo identity + recommendation mode in localStorage.
  src/api.ts            typed fetch client (X-User-Id header)
  src/lib/matching.ts   baseline + enhanced-rules scoring, both directions (rank / rankStudents) and grounded explanations
  src/lib/aiProvider.ts MatchingProvider interface + registry (baseline, enhanced-rules, non-functional live-AI placeholder)
        |  /api  (Vite proxy)
        v
FastAPI (backend/app.py)  ->  SQLite (backend/circl.db, WAL)   schema: backend/schema.sql, seed: backend/seed_data.json
```

Rules enforced **server-side** (the UI only reflects them):

| Rule | Where |
|---|---|
| No self-connection, same-role connection, unknown target | `POST /api/requests` |
| One request row per student/professional pair (`UNIQUE(student_id, pro_id)`), so no duplicate or crossed requests | schema + `create_request` |
| Mutual consent: a match exists only after the *other* side accepts. If the other side already asked, "connect" **is** the acceptance | `create_request`, `respond` |
| The initiator cannot accept their own request | `respond` |
| One match per pair (`UNIQUE`) | schema + `_accept` |
| Monthly capacity (UTC calendar month) checked when a request is made and again when a match is created; full professionals disappear from discovery | `pro_at_capacity`, `eligible_ids` |
| Bookings: future date in the caller's timezone, weekday in the professional's open days, time in their slots, one scheduled booking per match, a professional cannot be double-booked (partial unique indexes) | `_validate_slot`, schema |
| A student's last name is only returned to that student | `student_out` |
| Every write runs in one transaction that is committed **before** the response is sent | `TxRoute` |

## Database schema (SQLite)

| Table | Purpose / key columns |
|---|---|
| `users` | `id` (unique: `u-<hex>` registered, `p-…`/`s-…` synthetic), `role`, `display_name`, `is_synthetic`, `created_at` |
| `student_profiles` | `user_id` FK, name, university, level, field_of_study, **background**, **background_field**, interests, goals, **wants_to_learn**, **networking_objectives**, languages, preferred_language, prefer_same_language, availability_days, time_windows, meeting_format, avatar_color |
| `professional_profiles` | `user_id` FK, name, title, industry, field (functional area), years, background, bio, expertise, can_help, interested_in, interests, transition_from, networking_objectives, languages, preferred_language, prefer_same_language, availability_days, times, **monthly_capacity**, price, avatar_color |
| `connection_requests` | `id`, `student_id`, `pro_id`, **`initiated_by`** (student/professional), `status` (pending/accepted/passed), `mode`, `demo_seed`, `created_at`, `responded_at`; `UNIQUE(student_id, pro_id)` |
| `matches` | `id`, `student_id`, `pro_id`, `coach_variant`, `celebrated_student`, `celebrated_pro`; `UNIQUE(student_id, pro_id)` |
| `bookings` | `id`, `match_id`, `student_id`, `pro_id`, `date`, `time`, `tz`, `status`, notes, reflection, follow_up_draft, reminder_date; unique `(pro_id,date,time)` and one per match **while scheduled** |
| `evaluation_events` | `id`, `user_id`, `role`, `type`, `mode` (baseline/enhanced), `payload` (JSON), `created_at`. Surveys are events of type `survey` |
| `saves`, `passes` | `(user_id, target_id)` |

List-valued columns are JSON text. Timestamps are epoch milliseconds.

## API summary

`GET /api/health` · `GET /api/identities` · `POST /api/register/student` · `POST /api/register/professional` · `GET /api/bootstrap?user_id=` ·
`GET /api/discover` · `PUT /api/profile` · `POST /api/requests` · `POST /api/requests/{id}/respond` · `POST /api/matches/{id}/celebrated|regen` ·
`POST /api/saves/{id}` · `POST /api/passes/{id}` · `POST /api/events` · `POST /api/bookings` · `POST /api/bookings/{id}/reschedule|cancel|complete` · `PATCH /api/bookings/{id}` ·
`POST /api/demo/reset-activity` and `POST /api/demo/delete-registered` (both need `{"confirm": true}`; the UI asks twice for the latter).
Interactive docs: http://127.0.0.1:8765/docs

## Matching

- **Baseline** (kept unchanged as the comparison): industry match +3, +2 per shared interest, language +3 (preferred language + prioritize on) or +2 (any shared language), +1 if available.
- **Enhanced Rules (simulated)**: shared interests ×1.5, field match +1.5, `canHelp` ↔ what the student wants to learn ×2.5, shared background transition +4 (with the "Explore career transitions" goal) or +1.5, language +4 (prioritized) or +1, available +0.5, overlapping open days +0.5.
- Both directions exist: students rank professionals (`rank`), professionals rank students (`rankStudents`, using the professional's own language preference).
- Explanations are built only from true overlaps between the two profiles. The earlier hard-coded "moving into analytics" sentence is gone.
- Future AI: implement `MatchingProvider` (see `src/lib/aiProvider.ts`) behind a backend service; the UI will not change.

## Portraits

Optional files at `public/portraits/<profile-id>.jpg` (e.g. `p-sarah.jpg`, `s-mateo.jpg`, `u-1a2b3c4d5e.jpg`), matched by unique id, never by first name.
Works for both roles. Without a file a monogram is shown. The profile id is displayed on the Profile page. This project does not generate or download images.

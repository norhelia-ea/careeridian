# Circl. V3, Phase 1: Application Foundation

Professional networking for international students, built around mutual opt-in coffee chats.
This phase turns the frontend-only prototype into a functioning local application: a FastAPI backend, a SQLite database,
independent registration for students and professionals, bidirectional discovery and a rules-based matching layer.

> **Prototype honesty notes**
> - Accounts are **local demo identities**: no passwords, no tokens. The browser sends `X-User-Id`. This is **not secure authentication** and must not be deployed.
> - The 12 professionals and 3 students that ship with the app are **synthetic** (`is_synthetic = 1`, labelled in the UI). Registered users are separate rows and are never mixed up with them.
> - "Enhanced Rules (simulated)" is local weighted rules. **No AI model is called**, no API key exists in the project.
> - Scheduling creates no calendar event or video link. No payments exist. Evaluation numbers are demo clicks, not evidence.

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
Delete `backend/circl.db` for a completely fresh start (it is re-seeded with the synthetic people).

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

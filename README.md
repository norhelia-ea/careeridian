# Careeridian

**Professional connections without borders.**

Careeridian is a working prototype of a **two-sided marketplace** that gives international graduate students a *warm* path into the U.S. job market: one **mutually agreed, 20-minute coffee chat** with a professional who has relevant experience, instead of a cold message. Students and professionals each build a profile, discover the other side, and a conversation exists only when **both** people agree.

Built by **Norhelia Echevarria** for *MKTG 6258, AI Applications in Marketing Strategy* (Independent AI Venture & Transformation Challenge), George Washington University, Fall 2026.

> **Resumen en español.** Careeridian conecta a estudiantes internacionales con profesionales en EE. UU. mediante charlas de 20 minutos que ambas personas aceptan (consentimiento mutuo). Tiene IA opcional (Anthropic Claude) para armar el perfil desde un CV, ordenar recomendaciones y preparar la conversación; sin IA, todo funciona con reglas. La interfaz está disponible en inglés y español. Es un prototipo local con datos ficticios: no es autenticación segura ni se debe desplegar tal cual. Instrucciones abajo.

---

## Contents

1. [What it is, and what it is not](#what-it-is-and-what-it-is-not)
2. [Honesty notes (read first)](#honesty-notes-read-first)
3. [How it works](#how-it-works)
4. [The three AI capabilities](#the-three-ai-capabilities)
5. [Marketplace rules enforced by the server](#marketplace-rules-enforced-by-the-server)
6. [Architecture and stack](#architecture-and-stack)
7. [Run it locally](#run-it-locally)
8. [Configuration](#configuration)
9. [Testing](#testing)
10. [Privacy and safety design](#privacy-and-safety-design)
11. [Evidence, evaluation and limitations](#evidence-evaluation-and-limitations)
12. [Business model (proposed, not implemented)](#business-model-proposed-not-implemented)
13. [Repository layout](#repository-layout)
14. [Documentation index](#documentation-index)
15. [Roadmap](#roadmap)

---

## What it is, and what it is not

**Problem.** International students need relevant people in the U.S. job market, not another contact list. Cold outreach feels transactional and uncertain, and professionals want control over their time and over whom they meet.

**Idea.** Replace one-sided outreach with **mutual acceptance**:

- A student or a professional can start a connection; it becomes a *match* only after the other side accepts.
- Professionals set monthly capacity, open days, time windows and (optionally) a price. Free or paid participation is supported in the data model.
- Optional AI helps with three jobs only: building a profile from a CV, re-ranking an eligible shortlist, and preparing the conversation. The marketplace remains fully usable with ordinary rules when AI is off or fails.

**Scope.** U.S. job market only for the MVP, with English and Spanish interface. It is **not** a recruiting, immigration-advice or job-placement service, and not a dating or traditional mentorship marketplace.

*(Formerly "Circl". Internal identifiers such as `circl.db`, `CIRCL_*` environment variables and browser storage keys are kept on purpose so no data or path breaks.)*

## Honesty notes (read first)

- **Not secure authentication.** Accounts are **local demo identities**: no passwords, no tokens. The browser sends an `X-User-Id` header. This must **not** be deployed publicly as it is.
- **Synthetic population.** The 20 professionals and 40 students that ship with the app are **fictional** (`is_synthetic = 1`, labelled in the UI). Registered users are separate rows and are never mixed with them. Portraits for synthetic profiles are project assets, not real people.
- **No customer validation.** Evaluation numbers come from synthetic scenarios, scripted tests and one founder; they are technical evidence, not demand or customer evidence. No independent human ratings exist yet.
- **No payments, no messaging, no calendar.** Scheduling creates no calendar event or video link. Notifications are in-app only. Pricing in this README is a *proposal*.
- **AI is optional and labelled.** Every AI result is labelled (Live AI, cached, or rule-based fallback). The AI never contacts anyone, books, or pays.

## How it works

### Student journey
1. **Onboarding (6 steps):** introduction, how to start (upload a CV or build manually), about you, make it personal, conversations, review.
2. **Review and approve:** with a CV, the app proposes facts (university, program, previous work, topics, objectives). You edit, select or reject each item; nothing is saved until you finish.
3. **Discover:** ranked professionals with an explanation of why. Filters by industry, language, interests, availability and free/paid.
4. **Connect:** send a request or accept one. A match exists only with mutual consent.
5. **Schedule:** pick a slot inside the professional's open days and times; confirm price if any.
6. **Prepare:** the Conversation Coach suggests three questions grounded in both profiles.

### Professional journey
Onboarding (expertise, CV or manual, review, availability and pricing) → requests from students (accept or pass) or discover students → set monthly capacity → manage bookings → complete a chat and add a reflection.

### Pages
`Landing` · `Register` · `Onboard` (student) · `ProPages` (professional onboarding and dashboard) · `Discover` · `Matches` · `Chats` (scheduling, coach, follow-up) · `Profile` (editing, photo) · `Evaluation` (demo metrics). Language switch EN/ES on every page.

## The three AI capabilities

All AI runs **only on the backend** (`backend/ai/`). The API key is read from the environment, never logged, returned, or sent to the browser.

| Capability | What it does | Safeguards |
|---|---|---|
| **Smart Profile Builder** (`/api/ai/resume/upload`, `/api/ai/profile/suggest`) | Reads a PDF/DOCX CV, extracts facts and suggests a summary, topics, interests and objectives | Explicit consent before any external call; contact details (email, phone, links, addresses, identifiers) redacted first; original file not retained; suggestions are editable and never saved automatically; "today's date" is sent so past dates are not called future |
| **Intelligent Matching** (`/api/ai/matching/rank`) | Re-ranks an **eligible shortlist** (default 10) and explains why, using both profiles | Server validates candidate IDs and eligibility; invalid or truncated output falls back to rules; no ineligible or duplicate ids can appear; relevance score is shown as a detail, not as probability |
| **Conversation Coach** (`/api/ai/coach/generate`) | Three preparation questions, a goal and an opening line for one specific pair | Grounded in both approved profiles; no promises of jobs or referrals; second-person wording ("you"); one generation control; rule-based questions stay available for comparison |

**Shared AI layer** (`backend/ai/service.py`):
- Model: `claude-sonnet-5-5` by default (`CAREERIDIAN_AI_MODEL` to change).
- **Cost control:** every call is recorded in an `ai_usage` ledger; an application-level cap (default **USD 4.50**) and per-feature budgets stop spending; hard output-token ceilings per feature.
- **Cache:** results are cached (`ai_cache`) by a hash of the inputs plus the prompt version (`3.1.1`), so profile or constraint changes invalidate stale results.
- **Fallback:** any `AIUnavailable` condition (no key, disabled, budget, timeout, invalid output) returns the rule-based path, and the UI says so.
- `GET /api/health` reports `build` (short git hash at process start) and `promptVersion`, so a stale API process is detectable.

**Rule-based modes** (no AI, always available): *Baseline Rules* (industry, shared interests, language, availability) and *Enhanced Rules* (adds field match, "can help" vs "wants to learn", career-transition overlap, language priority, overlapping open days). Explanations are built only from true overlaps between the two profiles.

## Marketplace rules enforced by the server

The UI only reflects these; the backend enforces them.

| Rule | Where |
|---|---|
| No self-connection, same-role connection, or unknown target | `POST /api/requests` |
| One request per student/professional pair (no duplicate or crossed requests) | schema `UNIQUE` + `create_request` |
| **Mutual consent:** a match exists only after the *other* side accepts; if the other side already asked, "connect" is the acceptance | `create_request`, `respond` |
| The initiator cannot accept their own request | `respond` |
| One match per pair | schema + `_accept` |
| Monthly capacity (UTC month) checked at request and at match; full professionals leave discovery | `pro_at_capacity`, `eligible_ids` |
| Bookings: future date in the caller's timezone, weekday in open days, time in slots, one scheduled booking per match, no double-booking a professional | `_validate_slot`, partial unique indexes |
| A student's last name is only returned to that student | `student_out` |
| Every write is one transaction committed before the response | `TxRoute` |
| Request records the **real rank position** and method (baseline / enhanced / live AI); skipping a card does not rewrite the original position | `LiveRank.tsx` (`positionOf`), `Discover.tsx` |

## Architecture and stack

```
Browser: React 18 + Vite 5 + TypeScript + Tailwind (hash router)
  src/state/store.tsx      API-backed store (demo identity + recommendation mode in localStorage)
  src/api.ts               typed fetch client (X-User-Id header)
  src/lib/matching.ts      baseline + enhanced rules, both directions, grounded explanations
  src/lib/i18n.ts          EN/ES: tx() translation layer + JSON dictionaries (src/i18n/*.json)
  src/components/          LiveRank, WhyPanel, CoachPanel, ResumeAssist, PhotoManager, ProfileCard, ...
        |  /api  (Vite proxy)
        v
FastAPI (backend/app.py, backend/ai_routes.py)  ->  SQLite (backend/circl.db, WAL)
  backend/ai/   service.py, config.py, resume.py, profile.py, matching.py, coach.py
  backend/db.py  additive, idempotent migrations run at startup (init_db)
```

- **Frontend:** React 18, Vite 5, TypeScript, Tailwind CSS, lucide-react, Plus Jakarta Sans.
- **Backend:** FastAPI, Pydantic 2, standard-library `sqlite3`, Pillow (photos), `pypdf` and `python-docx` (CV parsing), `anthropic` SDK.
- **Data:** SQLite. Tables: `users`, `student_profiles`, `professional_profiles`, `connection_requests`, `matches`, `bookings`, `evaluation_events`, `saves`, `passes`, plus AI tables `ai_usage` and `ai_cache`. List-valued columns are JSON text; timestamps are epoch milliseconds. Full schema: `backend/schema.sql`.

### API summary
`GET /api/health` · `GET /api/identities` · `POST /api/register/student|professional` · `GET /api/bootstrap?user_id=` · `GET /api/discover` · `PUT /api/profile` · `POST /api/requests` · `POST /api/requests/{id}/respond` · `POST /api/saves/{id}` · `POST /api/passes/{id}` · `POST /api/events` · `POST /api/bookings` and `/{id}/reschedule|cancel|complete` · `POST/DELETE /api/profile/photo` · `GET /api/photos/{id}` · AI: `GET /api/ai/status`, `POST /api/ai/resume/upload`, `DELETE /api/ai/resume/{id}`, `POST /api/ai/profile/suggest`, `POST /api/ai/matching/rank`, `POST /api/ai/coach/generate`. Interactive docs at `http://127.0.0.1:8765/docs`.

## Run it locally

Requirements: **Node 18+**, **Python 3.9+**.

```bash
# one-time setup
pip3 install -r backend/requirements.txt
npm install

# terminal 1: API on http://127.0.0.1:8765 (creates backend/circl.db on first start)
npm run api

# terminal 2: web app on http://localhost:5173 (Vite proxies /api to the API)
npm run dev
```

Open <http://localhost:5173>. On first start the API creates the database and inserts the synthetic profiles. An older database is upgraded in place by additive migrations; you never need to delete it except for a fresh start.

**Live AI is optional.** Without a key the app runs fully on rules and says so. To enable it, copy `.env.example` to `.env` and set `ANTHROPIC_API_KEY` (see [Configuration](#configuration)). **Never commit `.env`**; it is git-ignored.

### Separate demo stack (temporary database, own ports)
```bash
bash tools/live_demo.sh start     # web 5191, API 8791, temporary DB in /tmp (start wipes it)
bash tools/live_demo.sh status
bash tools/live_demo.sh stop
```
It refuses to start if a port is busy and never kills processes it did not start. `python3 -m tools.make_demo_resumes` writes **synthetic** CV files to `/tmp/careeridian_demo_resumes` for testing the resume flow without personal data.

### Seed data importer
```bash
python3 -m backend.importer backend/seed_data.json --dry-run   # report on a COPY; writes nothing
python3 -m backend.importer backend/seed_data.json             # insert missing synthetic profiles
python3 -m backend.importer backend/seed_data.json --update    # also update changed SYNTHETIC profiles
```
Transactional and idempotent; it can never touch registered users or delete requests, matches or bookings.

## Configuration

| Variable | Default | Purpose |
|---|---|---|
| `ANTHROPIC_API_KEY` | none | Enables live AI (backend only; read from the environment or a local `.env`) |
| `CAREERIDIAN_AI_ENABLED` | `1` | `0` disables AI entirely |
| `CAREERIDIAN_AI_MODEL` | `claude-sonnet-5-5` | Model id |
| `CAREERIDIAN_AI_BUDGET_TOTAL_USD` | `4.50` | Application-level spending cap |
| `CAREERIDIAN_AI_SHORTLIST` | `10` | Candidates sent to the re-ranker |
| `CAREERIDIAN_AI_TIMEOUT_S` | `45` | Per-call timeout |
| `CIRCL_DB` | `backend/circl.db` | Database file |
| `CIRCL_PHOTO_DIR` | `backend/uploads/profile-photos` | Registered users' photos (git-ignored) |

Variables already set in your shell are never overwritten by `.env`.

Hosted demo (Render, Docker): access protection, live-AI rate limits and serving the built frontend are controlled by further
variables that are all inactive locally. Settings, variables and the limits of SQLite on the free instance:
[docs/deploy/RENDER.md](docs/deploy/RENDER.md).

## Testing

```bash
npm run typecheck      # TypeScript
npm run test:api       # backend tests (pytest): 230 passing, AI mocked
npm run build          # typecheck + production build
```

Browser end-to-end scripts (Playwright for Python, in `tools/`) run against a running instance, never against your real database:
- `e2e_phase31.py` (60 checks, live AI on synthetic profiles), `e2e_phase31_final.py` (32 checks, no AI: Spanish walkthrough, rank attribution, responsive overflow), `e2e_phase31_uat2.py` (26 checks: resume data flow, redaction, clipping, scroll, Coach controls).
- Report suites **separately**; overlapping checks are not additive.

## Privacy and safety design

- **Consent before external AI.** A CV is analysed only after explicit consent, and the user can reject every suggestion.
- **Redaction before sending.** Email, phone, links, street addresses and identifiers are replaced before text leaves the backend. Redaction is heuristic and **imperfect**; see `docs/phase3-1/PRIVACY_AUDIT.md`.
- **No original retention by design.** Parsed text is not stored as a file; only approved profile fields are saved.
- **Never auto-act.** The AI cannot contact, book, or pay; the user approves every connection and booking.
- **Validated output.** Candidate ids, eligibility and structure are checked server-side; invalid output falls back to rules.
- **Secrets.** `.env`, databases, uploads and private backups are git-ignored.

## Evidence, evaluation and limitations

- Live evaluation on **synthetic** scenarios (separate from mocked regression tests): matching 9/9 rankings accepted, 0 constraint violations; coach 4/4 accepted; AI changed the top result in 1–2 of 9 scenarios. Estimated cost of 22 live calls ≈ USD 0.32. Median latency: matching 8.3 s, résumé 6.8 s, coach 3.9 s.
- **Not proven:** that AI recommendations are *better* than rules. Blind rating sheets exist but contain no ratings.
- Founder UAT checklist: 35 PASS, 10 NOT VERIFIED, 0 FAIL across 45 items (`docs/phase3-1/FOUNDER_UAT_FINAL_CHECKLIST.md`); every PASS names its evidence.
- Spanish covers the 11 post-login pages scanned; dialogs, notifications and error messages were not fully scanned. Do not claim complete Spanish support.
- Before any paid or public launch: secure authentication, professional verification, abuse reporting, payment and refund controls, work-authorization review. See `docs/phase3-1/KNOWN_LIMITATIONS.md`.

## Business model (proposed, not implemented)

Free to connect, pay for more value. Proposed: Student Free $0 / Plus $4.99 per month; Professional Free $0 (20% on paid sessions) / Pro $9.99 per month (10% commission). Monthly scenarios (illustrative planning assumptions, not observed): downside revenue $325, base $3,097, upside $12,491. No billing exists in the code. Go-to-market hypothesis: win one campus first, recruit about 30 professionals, then invite about 100 students; all funnel numbers are pilot targets. Proposed first funding stage: a $10,000 controlled pilot with explicit gates (5 real target users, at least 20 useful chats, at least 10 percentage points top-3 relevance lift vs rules, no hard-constraint violations).

## Repository layout

```
backend/            FastAPI app, schema, importer, photos, tests
  ai/               AI layer: service, config, resume, profile, matching, coach
  tests/            pytest suites (AI mocked), synthetic résumés
src/                React app (pages, components, state, lib, i18n)
public/             brand assets and synthetic portraits
tools/              demo stack, e2e scripts, portrait processing, mock AI server
evaluation/         evaluation scenarios, metrics and methodology
docs/               phase documentation and evidence (phase2 ... phase3-1)
```

## Documentation index

Start with `docs/phase3-1/`:
`FINAL_READINESS_REPORT.md` · `FINAL_VERIFICATION.md` · `FOUNDER_UAT_FINAL_CHECKLIST.md` · `REQUIREMENTS_TRACEABILITY_MATRIX.md` · `ROOT_CAUSES.md` · `PRIVACY_AUDIT.md` · `LIVE_AI_EVALUATION.md` · `KNOWN_LIMITATIONS.md` · `MIGRATION_VERIFICATION.md` · `DEMO_GUIDE.md` · `SEVEN_MINUTE_DEMO_GUIDE.md` · `TEST_RESULTS.md`.
Earlier phases: `docs/phase2*/`, `docs/phase3/`. The previous phase-2 README is archived at `docs/README_phase2_archive.md`.

## Roadmap

Nothing below is built. It is the order in which risks would be retired.
1. Real pilot with target users; collect completed chats, usefulness and repeat use.
2. Blind human relevance ratings of baseline vs enhanced vs live-AI recommendations.
3. Secure authentication, professional verification and abuse reporting.
4. Payments and refunds, only after repeat use and viable unit economics.
5. Full Spanish coverage (dialogs, notifications, errors).

## License

No license has been chosen yet. Until one is added, all rights are reserved by the author.

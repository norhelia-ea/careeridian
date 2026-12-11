# Deploying Careeridian on Render (free Docker Web Service): public academic demo

A public academic prototype: one container serves the built React frontend and the FastAPI API from the same origin, with no
password, so a professor and reviewers can open the link directly. The hosted database starts with the bundled synthetic demo
population only. Live AI is off until you turn it on. Read "Public prototype: privacy, authentication and security limitations"
below before sharing the link.

## What goes into the image

`.dockerignore` is a whitelist. Only these reach the build: `package.json`, `package-lock.json`, `index.html`, the Vite/TS/Tailwind
configs, `src/`, `public/` (brand assets and the 60 synthetic portraits) and `backend/`, minus `backend/tests/`, `backend/uploads/`,
any `*.db*`, `.env*`, `*.zip`, `*.pdf` and `*.docx`. Render builds from the GitHub repository, so files that are not committed
(your local `backend/circl.db`, `backend/uploads/`, `.env`, `backups-private/`, `uat_tmp/`) never reach Render anyway.

Build stages: `node:22-slim` runs `npm ci && npm run build` (which includes `tsc --noEmit`), then `python:3.12-slim` installs
`backend/requirements.txt` and runs Uvicorn as a non-root user with one worker on `0.0.0.0:$PORT`.

## Render settings

**New → Web Service → connect `norhelia-ea/careeridian`:**

| Setting | Value |
|---|---|
| Name | `careeridian` (any) |
| Language / Runtime | **Docker** (not Node: the Node defaults `npm install && npm run build` / `yarn start` must not be used) |
| Branch | `main` |
| Region | any (e.g. Oregon or Virginia) |
| Root Directory | *(empty)* |
| Dockerfile Path | `./Dockerfile` |
| Docker Build Context Directory | `.` |
| Docker Command | *(empty: the Dockerfile's `CMD` is used)* |
| Instance Type | **Free** |
| Health Check Path (Advanced) | `/api/health` |
| Auto-Deploy | your choice (`On Commit` redeploys on every push to `main`, which also wipes the data: see below) |

Do **not** add a persistent disk (not available on Free) and do not set a start command.

## Environment variables (Render dashboard → Environment)

**None are required** for the public demo with rule-based features: the Dockerfile sets every default.
Do not set `CAREERIDIAN_ACCESS_USER` or `CAREERIDIAN_ACCESS_PASSWORD` (setting the password would put the whole site behind a
browser password prompt again).

To turn on the three live AI capabilities, add exactly these:

| Key | Value | Notes |
|---|---|---|
| `ANTHROPIC_API_KEY` | your key | Mark as secret. Read only by the backend from the environment; never sent to the browser, logged or stored. |
| `CAREERIDIAN_AI_ENABLED` | `1` | Live AI is **off by default** in the image (`0`). |
| `CAREERIDIAN_AI_BUDGET_TOTAL_USD` | `2.00` | App-level spend cap per container lifetime (default 4.50, hard maximum 5.00). Resets on restart: see below. |

Already set by the Dockerfile (override only with a reason):

| Key | Default | Meaning |
|---|---|---|
| `PORT` | `10000` | Render sets this itself; the container binds `0.0.0.0:$PORT`. |
| `CAREERIDIAN_REQUIRE_AUTH` | `0` | Public access (no password). |
| `CAREERIDIAN_PUBLIC_HARDENING` | `1` | Request budgets, size limits, registration cap, security headers, no `/docs` (below). |
| `CAREERIDIAN_MAX_REGISTERED_USERS` | `300` | Ceiling on registered profiles; beyond it registration answers 503 and suggests "Explore the demo". |
| `CAREERIDIAN_AI_ENABLED` | `0` | Live AI off until you set `1`. |
| `CAREERIDIAN_AI_RATE_GLOBAL_HOUR` | `40` | Live AI calls per hour for the whole service. |
| `CAREERIDIAN_AI_RATE_GLOBAL_DAY` | `150` | Live AI calls per 24 h for the whole service. |
| `CAREERIDIAN_AI_RATE_PER_USER_HOUR` | `6` | Live AI calls per hour per demo identity (matching and coach). |
| `CAREERIDIAN_AI_RATE_PER_CLIENT_HOUR` | `0` (off) | Per-address cap. Off: behind Render's proxy all requests share the proxy's address (see below). |
| `CAREERIDIAN_DEMO_MAINTENANCE` | `0` | "Reset demo activity" and "Delete registered users" are refused (403) and hidden. |
| `CIRCL_DB` | `/app/data/circl.db` | SQLite file (ephemeral). |
| `CIRCL_PHOTO_DIR` | `/app/data/uploads/profile-photos` | Uploaded profile photos (ephemeral). |
| `CAREERIDIAN_STATIC_DIR` | `/app/dist` | Built frontend served by FastAPI. |
| `CAREERIDIAN_LOAD_DOTENV` | `0` | No `.env` file is read inside the container. |

Request budgets (per hour, for the whole service; only writes are counted, reads are never limited):

| Key | Default | Covers |
|---|---|---|
| `CAREERIDIAN_LIMIT_REGISTER_HOUR` | `60` | New student/professional registrations |
| `CAREERIDIAN_LIMIT_UPLOAD_HOUR` | `60` | Profile-photo and resume uploads |
| `CAREERIDIAN_LIMIT_AI_REQUESTS_HOUR` | `600` | Requests to the three AI endpoints, cached or not (live calls have their own caps above) |
| `CAREERIDIAN_LIMIT_SIGNIN_LOOKUP_HOUR` | `300` | Returning-user name look-ups |
| `CAREERIDIAN_LIMIT_WRITE_HOUR` | `5000` | All other changes (requests, bookings, events, saves, profile edits) |

## Server-side safeguards in the public image

- **Live-AI spending**, from strongest to weakest:
  1. **A monthly spend limit in the Anthropic Console** on a key or workspace used only for this demo. This is the only limit
     that survives restarts. Treat it as the real cap.
  2. The app budget (`CAREERIDIAN_AI_BUDGET_TOTAL_USD` and per-feature budgets), checked before each call from the ledger in SQLite.
  3. Global live-call caps: 40 per hour, 150 per day, plus 6 per hour per demo identity.
  4. The result cache: repeating the same request is served from the cache at no cost and does not count against any cap.
  Whenever a cap or budget is reached, the feature falls back to its rule-based version and the UI says so.
- **Automated abuse:** global hourly budgets per kind of write (table above) answer 429 with a readable message. Request bodies are
  limited to 256 KB (6 MB for uploads; photos and resumes keep their own 5 MB limit). A request without `Content-Length` is
  refused (411). Registered profiles are capped at 300. Resumes are parsed in memory, never written to disk, and discarded after 15 minutes.
- **No trust in forwarding headers:** `X-Forwarded-For` can be forged by any caller, so it is never used: Uvicorn runs with
  `--no-proxy-headers`. This is why all budgets are global rather than per visitor.
- **Destructive maintenance off:** "Reset demo activity" and "Delete registered users" return 403 and are hidden in the menu.
  To reset the hosted demo, restart or redeploy the service in Render (the data is recreated). "Simulate reply" stays available
  (it only answers requests sent to synthetic people); set `CIRCL_DEMO_TOOLS=0` to hide it.
- **Browser hardening:** `X-Content-Type-Options: nosniff`, `Referrer-Policy: no-referrer`, `X-Frame-Options: DENY`,
  a restrictive `Permissions-Policy` and `Content-Security-Policy: frame-ancestors 'none'; object-src 'none'; base-uri 'self'; form-action 'self'`.
  The interactive API documentation (`/docs`, `/redoc`, `/openapi.json`) is disabled.
- **The API key** stays in the backend's environment. It is never sent to the browser, written to the database or logged.

## Public prototype: privacy, authentication and security limitations

Share these with reviewers. The app itself shows a short bilingual (English/Spanish) notice on the landing page, at the start of
registration and before any resume upload: it is an academic prototype, only fictional information and synthetic resumes should be
entered, and resume text is processed by Anthropic, an external AI provider.

- **There is no authentication.** Anyone with the link can use the site. Registration creates a demo identity, and "sign in"
  only looks up a registered name: anyone who types the same first and last name can open that profile and act as that person.
  Anyone can also act as any of the 60 synthetic people via "Explore the demo".
- **Do not enter real personal information.** Profiles are visible to every visitor, and registered names can be found by name.
  Reviewers should use fictional details and photos.
- **Resumes:** with live AI on, an uploaded resume's text is sent to Anthropic's API for analysis (after a consent step and
  automatic redaction of emails, phone numbers, links, street addresses and ID numbers; names and employers are not removed). It is not stored by the app. Reviewers should upload only fictional resumes.
- **Shared budgets can be used up by others.** Because limits are global, one heavy or automated user can exhaust a budget
  (for example the hour's registrations or live-AI calls) for everyone until it resets. The app keeps working with rule-based
  features. Render's free plan has no firewall or bot protection, and a determined flood of read requests can still slow the
  instance down.
- **Not production software:** no accounts, no encryption at rest, no audit trail, no data-retention controls, one small instance.

## Limitations of SQLite on the free instance

- **All data is temporary.** The free instance has no persistent disk. The container's filesystem is reset on every deploy,
  restart and spin-down. A free service spins down after about 15 minutes without traffic, so in practice data can disappear
  between two review sessions.
- On each start the database is recreated with the **60 synthetic profiles and seed requests only**. Lost on reset: registered
  people, uploaded photos, requests, matches, bookings, notes, evaluation events and onboarding analytics.
- **The AI budget and rate limits reset too.** The usage ledger lives in SQLite and the counters live in memory, so every
  restart starts from $0 spent and zero calls. The app-level budget is therefore a per-container-lifetime cap, not a monthly one.
  Use the Anthropic Console limit (above) as the real protection.
- The AI result cache is also lost, so the first request after a restart is a new (paid) call.
- Cold start: the first visit after a spin-down waits roughly a minute while the container starts.
- One instance, one worker: fine for a handful of reviewers at a time, not for load.

## Optional: password-protected mode

Setting `CAREERIDIAN_ACCESS_PASSWORD` (12+ characters; optional `CAREERIDIAN_ACCESS_USER`, default `demo`) puts every page and API
call except `/api/health` behind HTTP Basic authentication checked by the server. Adding `CAREERIDIAN_REQUIRE_AUTH=1` makes a
missing or short password fail closed (503). Wrong passwords are slowed in one global queue (1 s apart) without lockout.

## Local development is unchanged

`npm run api` + `npm run dev` still work as before. None of the protection is active locally unless you set its variables, and
the local `.env` is still read by the backend on your computer (it is never copied into the image).

To try the production container locally (requires Docker):

```bash
docker build -t careeridian .
docker run --rm -p 10000:10000 careeridian
# open http://localhost:10000
```

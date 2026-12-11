# Deploying Careeridian on Render (free Docker Web Service)

A restricted academic demo: one container serves the built React frontend and the FastAPI API from the same origin, behind a
shared password. SQLite holds only the bundled synthetic demo population at startup. Live AI is off until you turn it on.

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

Required:

| Key | Value | Notes |
|---|---|---|
| `CAREERIDIAN_ACCESS_PASSWORD` | a random password, **12+ characters** | Shared demo password. Without it every page returns 503. |
| `CAREERIDIAN_ACCESS_USER` | e.g. `demo` | Optional. Username for the browser sign-in prompt (default `demo`). |

Only when you want live AI (leave these out to run the rule-based demo at zero cost):

| Key | Value | Notes |
|---|---|---|
| `ANTHROPIC_API_KEY` | your key | Mark as secret. Read only by the backend from the environment; never sent to the browser, logged or stored. |
| `CAREERIDIAN_AI_ENABLED` | `1` | Live AI is **off by default** in the image (`0`). |
| `CAREERIDIAN_AI_BUDGET_TOTAL_USD` | e.g. `2.00` | App-level spend cap per container lifetime (default 4.50, hard maximum 5.00). Resets on restart: see below. |

Already set by the Dockerfile (override only with a reason):

| Key | Default | Meaning |
|---|---|---|
| `PORT` | `10000` | Render sets this itself; the container binds `0.0.0.0:$PORT`. |
| `CAREERIDIAN_REQUIRE_AUTH` | `1` | Fail closed when no password is configured. |
| `CAREERIDIAN_AI_RATE_GLOBAL_HOUR` | `40` | Live AI calls per hour for the whole service (the enforced AI limit). |
| `CAREERIDIAN_AI_RATE_GLOBAL_DAY` | `150` | Live AI calls per 24 h for the whole service. |
| `CAREERIDIAN_AI_RATE_PER_CLIENT_HOUR` | `0` (off) | Per-address cap. Off on Render: behind Render's proxy all requests share the proxy's address (see below). |
| `CAREERIDIAN_DEMO_MAINTENANCE` | `0` | "Reset demo activity" and "Delete registered users" are refused (403) and hidden. |
| `CAREERIDIAN_AUTH_FAIL_DELAY_S` | `1` | Each wrong password waits this long in one global queue (no lockout). |
| `CAREERIDIAN_AUTH_FAIL_QUEUE` | `30` | Wrong-password queue length; beyond it, wrong passwords get 429 at once. |
| `CIRCL_DB` | `/app/data/circl.db` | SQLite file (ephemeral). |
| `CIRCL_PHOTO_DIR` | `/app/data/uploads/profile-photos` | Uploaded profile photos (ephemeral). |
| `CAREERIDIAN_STATIC_DIR` | `/app/dist` | Built frontend served by FastAPI. |
| `CAREERIDIAN_LOAD_DOTENV` | `0` | No `.env` file is read inside the container. |
| `CAREERIDIAN_AI_ENABLED` | `0` | Live AI off until you set `1`. |

## Access protection

- HTTP Basic authentication, checked by the server (`backend/deploy.py`) on every request: pages, assets and API. Only
  `GET /api/health` is open, so Render's health check works. Render serves HTTPS, so the password is not sent in clear.
- Fails closed: with no password, or one shorter than 12 characters, every request except the health check returns 503.
  Use a random password of 20+ characters from a password manager.
- Wrong passwords are slowed down globally (one queue, 1 s apart), so guessing cannot be parallelised. There is no lockout,
  so nobody can lock reviewers out, and a correct password is never delayed.
- `X-Forwarded-For` and similar headers can be forged by any caller, so they are never used for security decisions: Uvicorn
  runs with `--no-proxy-headers` and the server only sees the TCP peer (Render's proxy). This is why AI limits are global.
- The browser shows its own sign-in prompt and remembers the password until it is closed. Share the password only with reviewers.
- This is one shared password, not per-person accounts. Inside the app, people still pick or register **demo identities**
  (the `X-User-Id` header), which are not authentication: anyone with the password can act as any demo identity.
- Destructive maintenance ("Reset demo activity", "Delete registered users") is disabled on the hosted demo: the server refuses
  it with 403 and the menu hides it. To reset the hosted demo, restart or redeploy the service in Render (the data is recreated).
  "Simulate reply" stays available (it only answers requests sent to synthetic people); set `CIRCL_DEMO_TOOLS=0` to hide it.
- To revoke access, change `CAREERIDIAN_ACCESS_PASSWORD` in Render (the service restarts).

## Live AI: the three capabilities and their limits

Resume-assisted profile, AI matching re-rank and the conversation coach work exactly as locally. Each falls back to the
rule-based version when live AI is off, over budget or rate-limited, and the UI says so. Cache hits never count against limits.

Spending protection, from strongest to weakest:
1. **Set a monthly spend limit in the Anthropic Console** on a key or workspace used only for this demo. This is the only limit
   that survives restarts. Treat it as the real cap.
2. App budget (`CAREERIDIAN_AI_BUDGET_TOTAL_USD`, per-feature budgets): enforced before each call from the ledger in SQLite.
3. Global rate limits above (40 live calls per hour, 150 per day): kept in memory.

## Limitations of SQLite on the free instance (read before sharing the link)

- **All data is temporary.** The free instance has no persistent disk. The container's filesystem is reset on every deploy,
  restart and spin-down. A free service spins down after about 15 minutes without traffic, so in practice data can disappear
  between two review sessions.
- On each start the database is recreated with the **60 synthetic profiles and seed requests only**. Lost on reset: registered
  people, uploaded photos, requests, matches, bookings, notes, evaluation events and onboarding analytics.
- **The AI budget and rate limits reset too.** The usage ledger lives in SQLite and the rate-limit counters live in memory, so
  every restart starts from $0 spent and zero calls. The app-level budget is therefore a per-container-lifetime cap, not a
  monthly one. Use the Anthropic Console limit (above) as the real protection.
- The AI result cache is also lost, so the first request after a restart is a new (paid) call.
- Cold start: the first visit after a spin-down waits roughly a minute while the container starts.
- One instance, one worker: fine for a handful of reviewers at a time, not for load.
- Export anything you need for the evaluation (for example with the analytics tools, locally) before relying on the hosted copy.

## Local development is unchanged

`npm run api` + `npm run dev` still work as before. None of the protection is active locally unless you set its variables, and
the local `.env` is still read by the backend on your computer (it is never copied into the image).

To try the production container locally (requires Docker):

```bash
docker build -t careeridian .
docker run --rm -p 10000:10000 -e CAREERIDIAN_ACCESS_PASSWORD='choose-a-long-one' careeridian
# open http://localhost:10000  (user: demo)
```

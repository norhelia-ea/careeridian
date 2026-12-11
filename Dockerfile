# Careeridian: single-container build for a Render Docker Web Service (free plan), public academic demo.
# Stage 1 builds the React/Vite frontend; stage 2 runs FastAPI, which serves the API and the built frontend from one origin.
# Only the files whitelisted in .dockerignore reach the build: no .env, no database, no uploads, no CVs, no docs/tools/evidence.

# ---------- stage 1: frontend build ----------
FROM node:22-slim AS web
WORKDIR /web
COPY package.json package-lock.json ./
RUN npm ci --no-audit --no-fund
COPY index.html vite.config.ts tsconfig.json tailwind.config.js postcss.config.js ./
COPY src ./src
COPY public ./public
RUN npm run build

# ---------- stage 2: runtime ----------
FROM python:3.12-slim AS app
ENV PYTHONDONTWRITEBYTECODE=1 \
    PYTHONUNBUFFERED=1 \
    PIP_NO_CACHE_DIR=1 \
    PIP_DISABLE_PIP_VERSION_CHECK=1
WORKDIR /app
COPY backend/requirements.txt backend/requirements.txt
# tzdata: zoneinfo data for America/New_York scheduling, independent of the base image's OS packages.
RUN pip install -r backend/requirements.txt tzdata
COPY backend ./backend
COPY --from=web /web/dist ./dist
RUN useradd --create-home --uid 10001 app && mkdir -p /app/data && chown app:app /app/data
USER app

# Safe production defaults. Override in the Render dashboard (Environment), never in this file.
#   - SQLite and uploaded photos live in /app/data: EPHEMERAL on Render's free plan (see docs/deploy/RENDER.md).
#   - The database is created at startup with the bundled SYNTHETIC demo population only.
#   - Public access: no password. (Optional: setting CAREERIDIAN_ACCESS_PASSWORD, 12+ chars, puts the whole site behind HTTP Basic auth.)
#   - Public hardening: server-wide budgets per kind of write, request size limits, a cap on registered profiles,
#     security headers, no interactive API docs (see backend/deploy.py and docs/deploy/RENDER.md).
#   - Live AI is OFF until CAREERIDIAN_AI_ENABLED=1 and ANTHROPIC_API_KEY are set as Render environment variables.
#   - Destructive demo maintenance (reset activity, delete registered users) is disabled: 403 and hidden in the UI.
ENV CAREERIDIAN_STATIC_DIR=/app/dist \
    CIRCL_DB=/app/data/circl.db \
    CIRCL_PHOTO_DIR=/app/data/uploads/profile-photos \
    CAREERIDIAN_LOAD_DOTENV=0 \
    CAREERIDIAN_REQUIRE_AUTH=0 \
    CAREERIDIAN_PUBLIC_HARDENING=1 \
    CAREERIDIAN_MAX_REGISTERED_USERS=300 \
    CAREERIDIAN_AI_ENABLED=0 \
    CAREERIDIAN_DEMO_MAINTENANCE=0 \
    CAREERIDIAN_AI_RATE_PER_CLIENT_HOUR=0 \
    CAREERIDIAN_AI_RATE_PER_USER_HOUR=6 \
    CAREERIDIAN_AI_RATE_GLOBAL_HOUR=40 \
    CAREERIDIAN_AI_RATE_GLOBAL_DAY=150 \
    PORT=10000
EXPOSE 10000

# One worker on purpose: SQLite and the in-memory rate limits must live in a single process.
# --no-proxy-headers: X-Forwarded-For can be forged by any caller, so it is never used for security decisions (global AI caps apply).
CMD ["sh", "-c", "exec uvicorn backend.app:app --host 0.0.0.0 --port \"${PORT:-10000}\" --workers 1 --no-proxy-headers"]

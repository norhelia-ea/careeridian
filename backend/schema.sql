-- Careeridian schema (internal names such as circl.db are kept on purpose) (SQLite). Arrays/objects are stored as JSON text.
-- is_synthetic = 1 marks the built-in demo seed people. Registered users always have is_synthetic = 0.
-- Identity is a local DEMO identity (no passwords): this is not production authentication.

CREATE TABLE IF NOT EXISTS users (
  id            TEXT PRIMARY KEY,
  role          TEXT NOT NULL CHECK (role IN ('student','professional')),
  display_name  TEXT NOT NULL,
  is_synthetic  INTEGER NOT NULL DEFAULT 0,
  created_at    INTEGER NOT NULL,
  photo_updated_at INTEGER  -- NULL = no uploaded photo (registered users only; monogram fallback)
);

CREATE TABLE IF NOT EXISTS student_profiles (
  user_id              TEXT PRIMARY KEY REFERENCES users(id) ON DELETE CASCADE,
  first_name           TEXT NOT NULL,
  last_name            TEXT NOT NULL DEFAULT '',
  university           TEXT NOT NULL DEFAULT '',
  level                TEXT NOT NULL DEFAULT '',
  field_of_study       TEXT NOT NULL DEFAULT '',
  background           TEXT NOT NULL DEFAULT '',
  background_field     TEXT NOT NULL DEFAULT '',
  interests            TEXT NOT NULL DEFAULT '[]',
  goals                TEXT NOT NULL DEFAULT '[]',
  wants_to_learn       TEXT NOT NULL DEFAULT '',
  networking_objectives TEXT NOT NULL DEFAULT '',
  specialties          TEXT NOT NULL DEFAULT '[]',
  people_to_meet       TEXT NOT NULL DEFAULT '[]',   -- Phase 3.1: approved types of people the student wants to meet (free text chips)
  learn_topics         TEXT NOT NULL DEFAULT '[]',   -- Phase 2.2: topics the student wants to learn about (chips); not used by matching
  languages            TEXT NOT NULL DEFAULT '[]',
  preferred_language   TEXT NOT NULL DEFAULT '',
  prefer_same_language INTEGER NOT NULL DEFAULT 0,
  availability_days    TEXT NOT NULL DEFAULT '[]',
  time_windows         TEXT NOT NULL DEFAULT '[]',
  meeting_format       TEXT NOT NULL DEFAULT '',
  avatar_color         TEXT NOT NULL DEFAULT '#6850C9'
);

CREATE TABLE IF NOT EXISTS professional_profiles (
  user_id              TEXT PRIMARY KEY REFERENCES users(id) ON DELETE CASCADE,
  first_name           TEXT NOT NULL,
  last_name            TEXT NOT NULL DEFAULT '',
  title                TEXT NOT NULL DEFAULT '',
  industry             TEXT NOT NULL DEFAULT '',
  field                TEXT NOT NULL DEFAULT '',
  years                INTEGER NOT NULL DEFAULT 0,
  background           TEXT NOT NULL DEFAULT '',
  bio                  TEXT NOT NULL DEFAULT '',
  expertise            TEXT NOT NULL DEFAULT '[]',
  can_help             TEXT NOT NULL DEFAULT '[]',
  interested_in        TEXT NOT NULL DEFAULT '',
  interests            TEXT NOT NULL DEFAULT '[]',
  transition_from      TEXT NOT NULL DEFAULT '[]',
  networking_objectives TEXT NOT NULL DEFAULT '',
  specialties          TEXT NOT NULL DEFAULT '[]',
  languages            TEXT NOT NULL DEFAULT '[]',
  preferred_language   TEXT NOT NULL DEFAULT '',
  prefer_same_language INTEGER NOT NULL DEFAULT 0,
  availability_days    TEXT NOT NULL DEFAULT '[]',
  times                TEXT NOT NULL DEFAULT '[]',
  monthly_capacity     INTEGER NOT NULL DEFAULT 2,
  price                INTEGER NOT NULL DEFAULT 0,
  avatar_color         TEXT NOT NULL DEFAULT '#6850C9'
);

-- One row per student/professional pair, whoever initiated. This prevents duplicate and crossed requests.
CREATE TABLE IF NOT EXISTS connection_requests (
  id            TEXT PRIMARY KEY,
  student_id    TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  pro_id        TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  initiated_by  TEXT NOT NULL CHECK (initiated_by IN ('student','professional')),
  status        TEXT NOT NULL CHECK (status IN ('pending','accepted','passed')),
  mode          TEXT NOT NULL DEFAULT 'baseline',
  demo_seed     INTEGER NOT NULL DEFAULT 0,
  simulated_response INTEGER NOT NULL DEFAULT 0,  -- 1 = answered by the demo-only simulator (synthetic professional), never by a person
  rank_method   TEXT,                             -- baseline | enhanced | live_ai | cached_ai | rule_based_fallback | unverified | NULL (older rows / not from a ranked list)
  rank_position INTEGER,
  created_at    INTEGER NOT NULL,
  responded_at  INTEGER,
  CHECK (student_id <> pro_id),
  UNIQUE (student_id, pro_id)
);

CREATE TABLE IF NOT EXISTS matches (
  id                   TEXT PRIMARY KEY,
  student_id           TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  pro_id               TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  created_at           INTEGER NOT NULL,
  coach_variant        INTEGER NOT NULL DEFAULT 0,
  celebrated_student   INTEGER NOT NULL DEFAULT 0,
  celebrated_pro       INTEGER NOT NULL DEFAULT 0,
  CHECK (student_id <> pro_id),
  UNIQUE (student_id, pro_id)
);

CREATE TABLE IF NOT EXISTS bookings (
  id             TEXT PRIMARY KEY,
  match_id       TEXT NOT NULL REFERENCES matches(id) ON DELETE CASCADE,
  student_id     TEXT NOT NULL,
  pro_id         TEXT NOT NULL,
  date           TEXT NOT NULL,            -- YYYY-MM-DD
  time           TEXT NOT NULL,            -- HH:MM
  tz             TEXT NOT NULL DEFAULT '',
  status         TEXT NOT NULL CHECK (status IN ('scheduled','completed','cancelled')),
  notes          TEXT NOT NULL DEFAULT '',
  reflection     TEXT NOT NULL DEFAULT '',
  follow_up_draft TEXT NOT NULL DEFAULT '',
  reminder_date  TEXT NOT NULL DEFAULT '',
  created_at     INTEGER NOT NULL,
  price          INTEGER                  -- price agreed when the chat was booked (whole dollars). NULL = booked before prices were recorded
);
-- A professional cannot be double-booked, and a match has at most one active booking.
CREATE UNIQUE INDEX IF NOT EXISTS bookings_pro_slot ON bookings(pro_id, date, time) WHERE status = 'scheduled';
CREATE UNIQUE INDEX IF NOT EXISTS bookings_match_active ON bookings(match_id) WHERE status = 'scheduled';

CREATE TABLE IF NOT EXISTS evaluation_events (
  id          TEXT PRIMARY KEY,
  user_id     TEXT,
  role        TEXT,
  type        TEXT NOT NULL,
  mode        TEXT NOT NULL DEFAULT 'baseline',
  payload     TEXT NOT NULL DEFAULT '{}',
  created_at  INTEGER NOT NULL,
  simulated   INTEGER NOT NULL DEFAULT 0   -- 1 = produced by the demo-only simulator, kept apart from genuine behaviour
);

-- Phase 2.2: makes a registration safe to submit twice (double click, retry, refresh): same key -> same profile, never a second one.
CREATE TABLE IF NOT EXISTS registration_keys (
  key        TEXT PRIMARY KEY,
  user_id    TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  created_at INTEGER NOT NULL
);

-- In-app notifications (local persistence only: no email/SMS/push). UNIQUE(user_id, kind, ref) prevents duplicates.
CREATE TABLE IF NOT EXISTS notifications (
  id         TEXT PRIMARY KEY,
  user_id    TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  kind       TEXT NOT NULL,
  ref        TEXT NOT NULL,
  payload    TEXT NOT NULL DEFAULT '{}',
  created_at INTEGER NOT NULL,
  read_at    INTEGER,
  UNIQUE (user_id, kind, ref)
);
CREATE INDEX IF NOT EXISTS notifications_user ON notifications(user_id, read_at);

CREATE TABLE IF NOT EXISTS saves  (user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE, target_id TEXT NOT NULL, created_at INTEGER NOT NULL, PRIMARY KEY (user_id, target_id));
CREATE TABLE IF NOT EXISTS passes (user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE, target_id TEXT NOT NULL, created_at INTEGER NOT NULL, PRIMARY KEY (user_id, target_id));

-- Phase 3: AI usage ledger (metadata only: never prompts, resumes or profile text) and result cache.
CREATE TABLE IF NOT EXISTS ai_usage (
  id            TEXT PRIMARY KEY,
  feature       TEXT NOT NULL,
  model         TEXT NOT NULL,
  prompt_version TEXT NOT NULL DEFAULT '',
  status        TEXT NOT NULL,            -- ok | cache_hit | error:<kind> | budget_blocked | invalid_response | not_configured
  cache_status  TEXT NOT NULL DEFAULT 'miss',  -- miss | hit | n/a
  input_tokens  INTEGER NOT NULL DEFAULT 0,
  output_tokens INTEGER NOT NULL DEFAULT 0,
  latency_ms    INTEGER NOT NULL DEFAULT 0,
  cost_usd      REAL NOT NULL DEFAULT 0,
  user_id       TEXT,
  synthetic     INTEGER NOT NULL DEFAULT 0,   -- 1 = scripted/synthetic/test caller, kept apart from genuine use
  created_at    INTEGER NOT NULL
);
CREATE INDEX IF NOT EXISTS ai_usage_feature ON ai_usage(feature, created_at);

CREATE TABLE IF NOT EXISTS ai_cache (
  cache_key     TEXT PRIMARY KEY,         -- sha256 of (feature, prompt version, model, language, canonical inputs)
  feature       TEXT NOT NULL,
  model         TEXT NOT NULL,
  prompt_version TEXT NOT NULL,
  value         TEXT NOT NULL,            -- validated structured output (no raw resume text)
  created_at    INTEGER NOT NULL
);

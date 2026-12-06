-- Evaluation RESULTS store (separate from the app database; created only when a comparison is actually run). Nothing here is read by the app.
-- Each run is one algorithm answering one query in one session. Records are separated by user, role, session, algorithm, algorithm version and timestamp.
CREATE TABLE IF NOT EXISTS eval_runs (
  run_id            TEXT PRIMARY KEY,
  user_id           TEXT NOT NULL,         -- query profile id (synthetic scenario query or a registered participant)
  role              TEXT NOT NULL CHECK (role IN ('student','professional')),
  session_id        TEXT NOT NULL,
  scenario_id       TEXT,                  -- NULL for live participant sessions
  algorithm         TEXT NOT NULL CHECK (algorithm IN ('baseline','enhanced_rules_simulated','real_ai')),
  algorithm_version TEXT NOT NULL,         -- e.g. weights file hash / model id + prompt version
  created_at        INTEGER NOT NULL,      -- ms epoch
  latency_ms        INTEGER,
  api_cost_usd      REAL                   -- NULL until live AI exists (Phase 3); never estimated
);
CREATE TABLE IF NOT EXISTS eval_rankings (
  run_id       TEXT NOT NULL REFERENCES eval_runs(run_id),
  rank         INTEGER NOT NULL,
  candidate_id TEXT NOT NULL,
  score        REAL,
  explanation  TEXT,
  groundedness REAL,                       -- 0-1, human rubric (lexical screen in metrics.py is only a pre-check)
  PRIMARY KEY (run_id, rank)
);
CREATE TABLE IF NOT EXISTS eval_user_ratings (
  run_id       TEXT NOT NULL REFERENCES eval_runs(run_id),
  rater_id     TEXT NOT NULL,
  candidate_id TEXT NOT NULL,
  rating       INTEGER NOT NULL CHECK (rating BETWEEN 1 AND 5),   -- user-rated relevance
  created_at   INTEGER NOT NULL,
  PRIMARY KEY (run_id, rater_id, candidate_id)
);
CREATE INDEX IF NOT EXISTS eval_runs_by_algo ON eval_runs(algorithm, algorithm_version, user_id);

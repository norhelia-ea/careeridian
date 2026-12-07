# Data preservation (Phase 3.1)

| Item | Before Phase 3.1 | After |
|---|---|---|
| Real database `backend/circl.db`: users / students / professionals | 63 / 43 / 20 | 63 / 43 / 20 |
| connection_requests / matches / bookings | 9 / 1 / 1 | 9 / 1 / 1 |
| ai_usage / ai_cache rows | 9 / 3 | 9 / 3 |
| Row-level content hash of every table (backup vs current) | d349958cb8974615 | d349958cb8974615 (identical) |
| Uploaded photos | 1 | 1 |

Backup: `backups-private/phase3-1-20261207-044858/` (circl.db + uploads; git-ignored; not in the evidence ZIP). The byte hash of the two database files differs while every row is identical: the backup copy was written about a minute after the file was last touched, so this is file-level, not data-level (the cause was not investigated further).

**Migration.** One additive column: `student_profiles.people_to_meet TEXT NOT NULL DEFAULT '[]'`, added by `backend/db.py` the first time the API opens a database (idempotent; test `test_migration_adds_people_to_meet_to_an_old_database`). The real database has **not** been opened by the Phase 3.1 API yet, so it does not have the column until the founder starts the normal API (`npm run api`); existing students then get `[]`.

**All testing used temporary databases** (`/tmp/careeridian_live_demo.db`, recreated by `tools/live_demo.sh start`) and synthetic identities. The founder's real resume was analysed for founder UAT only: it was uploaded, analysed and discarded; no profile was created from it; no screenshot of it was taken.

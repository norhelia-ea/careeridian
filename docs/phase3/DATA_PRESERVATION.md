# Data preservation check (real local database)

Compared `backend/circl.db` with the private backup taken at the start of Phase 3 (`backups-private/phase3-start-*`, git-ignored): table row counts are **identical** (users 61, student_profiles 41, professional_profiles 20, connection_requests 16, matches 1, bookings 1, saves 1, evaluation_events 38, notifications 0, passes 0) and the database file's modification time predates all Phase 3 work. Phase 3 development and every test ran on temporary databases; the real database was never opened for writing.

On your next API start, additive migrations apply to it (`learn_topics`, `registration_keys` from Phase 2.2; `ai_usage`, `ai_cache` from Phase 3). No existing rows are changed or removed.

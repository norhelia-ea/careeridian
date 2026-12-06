# Data preservation
- Backup before any change: `backups-private/phase2-2-start-20261206-093242/` (circl.db + photos + MANIFEST.json, sha256). `backups-private/` is git-ignored; nothing private is committed.
- The real database (`backend/circl.db`) was the source of truth; no older database was restored; no automated test opened it (all tests/browser checks use temporary databases).
- Verification after implementation and Mac-side testing (2026-12-06, copy of the live DB read with sqlite):

| Item | At backup | After Phase 2.2 work |
|---|---|---|
| users (all / registered) | 61 / 1 | 61 / 1 (registered: Norhelia, student) |
| connection_requests, matches, bookings, saves, passes | 16, 1, 1, 1, 0 | 16, 1, 1, 1, 0 |
| notifications, evaluation_events | 0, 38 | 0, 38 |
| photos | `u-005ce496b7.jpg` sha256 6257e340…d203 | identical hash |

- **Discrepancy to report:** the prompt mentions a registered professional named "Milena Angeles". No such profile exists in the database file visible to this environment (only one registered user). If you created it after this copy was taken, or in a different database file, it has not been touched by this work; please check your running app.
- Schema changes are additive and run when the API starts: new column `student_profiles.learn_topics` (default `[]`) and new table `registration_keys`. Existing rows are not rewritten. The migration has been exercised on temporary databases only; it will first run on your real database the next time you start `npm run api` (the backup lets you roll back).

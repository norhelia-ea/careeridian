# Database migration and data preservation (verification)

## What was tested (2026-12-07)
1. The real database (`backend/circl.db`) was copied to a scratch location; the real file was never opened for writing.
2. `db.init_db()` (which runs the additive migrations) was run on the copy **twice**.
3. Result: the only change is one added column, `student_profiles.people_to_meet` (default `'[]'`). No table added or removed.
4. Every original row in every table was compared (all original columns) before and after: **identical**. The second run changed nothing (**idempotent**).
5. The real database was compared row by row with the private backup taken at the start of Phase 3.1 (`backups-private/phase3-1-20261207-044858/`): **identical rows in every table**. The real file's hash was the same before and after the copy test.
6. Record counts in the real database: 63 users (43 students, 20 professionals), 9 connection requests, 1 match, 1 booking. Photos are files under `backend/uploads/` referenced by users; the migration does not touch them.

## What was NOT done
The migration has **not** been applied to the real database. It will be applied automatically the next time the normal API starts (`init_db` runs at startup). Existing profiles, photos, requests, connections, bookings and preferences are not modified by it.

## Safe steps to start the normal API and apply the migration
```
cd ~/Documents/Careeridian
mkdir -p backups-private/before-migration && cp -p backend/circl.db backups-private/before-migration/circl.db && cp -pR backend/uploads backups-private/before-migration/uploads 2>/dev/null || true
lsof -nP -iTCP:8765 -sTCP:LISTEN        # nothing should be listening; if something is, it is not mine: leave it
npm run api                             # first start applies the additive column
# in another terminal:
sqlite3 backend/circl.db "pragma table_info(student_profiles);" | grep people_to_meet
npm run dev                             # http://localhost:5173
```
Rollback if ever needed: stop the API and copy `backups-private/before-migration/circl.db` back. Never reset or reseed the database.

## Existing attribution rows
Earlier requests keep their stored values (no invented history): 4 rows with no method/position, 3 `baseline` position 1, 2 `cached_ai` position 1. New requests record the real position.

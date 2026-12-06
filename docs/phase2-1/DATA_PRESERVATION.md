# Data preservation

Private backup (git-ignored, mode 700): `backups-private/phase2-1-start/` (database, photo, manifest). Nothing mutable is in Git.

Verification run on **copies** of `backend/circl.db` (the real database was not opened by the app or by tests):

| | backup | current real DB | real DB copy after new migration + 2 app starts |
|---|---|---|---|
| users | 61 (60 synthetic, 1 registered) | 61 | 61 |
| connection_requests | 16 | 16 | 16 |
| matches | 1 | 1 | 1 |
| bookings | 1 | 1 | 1 (price NULL, shown as Free) |
| saves | 1 | 1 | 1 |
| evaluation_events | 35 | 35 | 35 |

The uploaded photo has the same SHA-256 in the backup and in `backend/uploads` (6257e340…). The new columns/table are added the first time you start the API with this code; counts stay the same. Tests ran only on temporary databases.

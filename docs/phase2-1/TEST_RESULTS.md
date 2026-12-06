# Test results (actual runs, 2026-12-06)

| Check | Where | Result |
|---|---|---|
| `python3 -m pytest backend -q` (86 existing + 19 new Phase 2.1 tests) | project copy on the Mac VM, Python 3.10, temporary databases | **105 passed** |
| `npx tsc --noEmit` | Mac VM | passed (no errors) |
| `npm run build` (typecheck + Vite build) | cloud scratch copy (the Mac VM has no Vite binary for its platform) | passed |
| Browser checks, full flow (`tools/e2e_phase21.py`) | cloud scratch copy, Chrome + Playwright, throw-away DB and ports | **52/52** (`browser-checks-full.json`) |
| Browser checks, layouts with synthetic identities only (`SHOTS_ONLY=1`) | same | **28/28**: no horizontal overflow on 7 screens at 390, 768, 1280 and 1440 px (`browser-checks-layouts.json`) |

New backend tests cover: no remaining "Circl" branding, brand assets and titles, notification persistence/deduplication/read state, acceptance notice and per-side celebration, booking notices to the counterpart only, both sides seeing the same booking, price recorded and kept after reschedule or a later price change, stale-price rejection, legacy price, reschedule/cancel slot release and double-booking, future chats not completable, ET storage, capacity, simulated accept/decline (flagged, no booking, never for registered people, wrong sender rejected, can be disabled), migration idempotence, numpy dev dependency.

Not covered by automated tests: visual quality of every page (a sample of screenshots was inspected by eye), the Mac browser, and the Spanish text of the starters beyond a manual read.

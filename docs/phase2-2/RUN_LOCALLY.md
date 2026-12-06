# Run locally (macOS)
```bash
cd ~/Documents/Careeridian
git checkout v3-phase2-2
npm install            # first time only
npm run api            # terminal 1: API on 127.0.0.1:8765 (data stays in circl.db; new columns/tables are added automatically and additively)
npm run dev            # terminal 2: open http://localhost:5173  (not port 8765)
```
Existing profiles keep working. To try Sign Out → Sign In: account menu → Sign Out → "Sign In" → pick your profile under "Profiles on this device" (or type your first name).

## Repeat the automated checks
```bash
python3 -m pytest backend -q          # 123 tests, all on temporary databases
npx tsc --noEmit && npm run build
node tools/check_suggestions.mjs      # suggestion logic
# Browser checks (needs: pip install playwright && python3 -m playwright install chromium). Uses a TEMPORARY database, never circl.db:
CIRCL_DB=/tmp/p22.db CIRCL_PHOTO_DIR=/tmp/p22ph python3 -m uvicorn backend.app:app --port 8791 &
CIRCL_API_PORT=8791 npx vite --port 5191 --strictPort &
python3 tools/e2e_phase22.py http://127.0.0.1:5191 http://127.0.0.1:8791 /tmp/shots22
```

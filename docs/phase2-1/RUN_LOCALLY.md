# Run locally without interfering with other projects
```bash
cd ~/Documents/Careeridian
pip3 install -r backend/requirements-dev.txt   # includes numpy and test tools
npm install
# check the ports are free first (nothing printed = free)
lsof -nP -iTCP:8765 -sTCP:LISTEN; lsof -nP -iTCP:5173 -sTCP:LISTEN
npm run api      # API on 127.0.0.1:8765
npm run dev      # web on http://localhost:5173
```
If a port is busy, pick others: `python3 -m uvicorn backend.app:app --port 8791` and `CIRCL_API_PORT=8791 npx vite --port 5191`.
Tests: `python3 -m pytest backend -q`, `npm run typecheck`, `npm run build`. Tests use temporary databases and never touch `backend/circl.db`.
Browser checks (needs Playwright; use a throw-away DB): `CIRCL_DB=/tmp/x.db python3 -m uvicorn backend.app:app --port 8791` then `python3 tools/e2e_phase21.py http://127.0.0.1:5191 http://127.0.0.1:8791 /tmp/shots`.
Demo mode: small button at the bottom-left → switch on "Demo mode".

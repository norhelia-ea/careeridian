#!/usr/bin/env bash
# Starts/stops a SEPARATE Careeridian instance for live-AI testing and screenshots.
#  - temporary database and photo folder in /tmp (your real backend/circl.db is never touched)
#  - own ports (API 8791, web 5191); refuses to start if either is busy; never kills processes it did not start
#  - the Anthropic key is read from the environment or the project's .env by the backend only
# Usage:  bash tools/live_demo.sh start | stop | status
set -u
cd "$(dirname "$0")/.."
PIDS=/tmp/careeridian_live_demo.pids
API=8791; WEB=5191
export CIRCL_DB=/tmp/careeridian_live_demo.db CIRCL_PHOTO_DIR=/tmp/careeridian_live_demo_photos CIRCL_DEMO_TOOLS=1 CIRCL_API_PORT=$API
busy() { lsof -nP -iTCP:"$1" -sTCP:LISTEN >/dev/null 2>&1; }
case "${1:-}" in
  start)
    [ -f "$PIDS" ] && { echo "Ya hay una instancia registrada. Usa: bash tools/live_demo.sh stop"; exit 1; }
    for p in $API $WEB; do busy $p && { echo "El puerto $p esta ocupado. No arranco nada."; exit 1; }; done
    rm -rf "$CIRCL_DB" "$CIRCL_DB-wal" "$CIRCL_DB-shm" "$CIRCL_PHOTO_DIR"; mkdir -p "$CIRCL_PHOTO_DIR"
    nohup python3 -m uvicorn backend.app:app --host 127.0.0.1 --port $API >/tmp/careeridian_live_api.log 2>&1 &
    echo $! > "$PIDS"; sleep 4
    python3 -m backend.importer backend/seed_data.json >/dev/null 2>&1
    nohup npx vite --port $WEB --strictPort >/tmp/careeridian_live_web.log 2>&1 &
    echo $! >> "$PIDS"; sleep 5
    curl -s http://127.0.0.1:$API/api/health; echo
    echo "Listo: http://localhost:$WEB   (API $API, base de datos temporal)";;
  api-restart)   # restarts ONLY the API (keeps the temporary database and the web server)
    [ -f "$PIDS" ] || { echo "No hay instancia registrada. Usa start."; exit 1; }
    apid=$(sed -n 1p "$PIDS"); wpid=$(sed -n 2p "$PIDS")
    pkill -P "$apid" 2>/dev/null; kill "$apid" 2>/dev/null; sleep 2
    busy $API && { echo "El puerto $API sigue ocupado; no reinicio."; exit 1; }
    nohup python3 -m uvicorn backend.app:app --host 127.0.0.1 --port $API >/tmp/careeridian_live_api.log 2>&1 &
    printf '%s\n%s\n' "$!" "$wpid" > "$PIDS"; sleep 4; curl -s http://127.0.0.1:$API/api/health; echo;;
  stop)
    [ -f "$PIDS" ] || { echo "No hay instancia registrada."; exit 0; }
    while read -r pid; do pkill -P "$pid" 2>/dev/null; kill "$pid" 2>/dev/null; done < "$PIDS"
    rm -f "$PIDS"; echo "Detenido (solo lo que arranque este script).";;
  status) [ -f "$PIDS" ] && echo "registrada: $(tr '\n' ' ' < $PIDS)" || echo "ninguna"; busy $API && echo "API $API en uso"; busy $WEB && echo "web $WEB en uso";;
  *) echo "uso: bash tools/live_demo.sh start|stop|status";;
esac

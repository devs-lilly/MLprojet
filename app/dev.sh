#!/usr/bin/env bash
# Start the API and the frontend together. Ctrl-C stops both.
#   ./app/dev.sh                       (API on :8000, site on :5173)
#   API_PORT=9000 WEB_PORT=3000 ./app/dev.sh
set -euo pipefail

ROOT="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
cd "$ROOT"
API_PORT="${API_PORT:-8000}"
WEB_PORT="${WEB_PORT:-5173}"

if [ ! -f app/backend/artifacts/samples.npz ] || ! ls app/backend/artifacts/models/*.joblib >/dev/null 2>&1; then
  echo "App artifacts are missing. Build them once (needs notebooks 01-09 run first):" >&2
  echo "  python app/backend/scripts/build_samples.py && python app/backend/scripts/export_artifacts.py" >&2
  exit 1
fi
command -v node >/dev/null || { echo "Node.js is required for the frontend." >&2; exit 1; }
[ -d app/frontend/node_modules ] || (cd app/frontend && npm install)

pids=()
cleanup() {
  trap - INT TERM EXIT
  echo; echo "Stopping API and frontend..."
  kill "${pids[@]}" 2>/dev/null || true
  wait 2>/dev/null || true
}
trap cleanup INT TERM EXIT

python3 -m uvicorn app.backend.main:app --port "$API_PORT" --reload --reload-dir app/backend --reload-dir src &
pids+=($!)
(cd app/frontend && VITE_API_PORT="$API_PORT" exec ./node_modules/.bin/vite --host 127.0.0.1 --port "$WEB_PORT" --strictPort) &
pids+=($!)

echo
echo "  Site: http://localhost:$WEB_PORT      API docs: http://localhost:$API_PORT/docs      (Ctrl-C to stop)"
echo
wait -n          # if either process exits (for example a busy port), stop the other too

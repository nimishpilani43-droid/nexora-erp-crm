#!/usr/bin/env bash
set -euo pipefail
SCRIPT_DIR="$(cd "$(dirname "$0")" && pwd)"
if [[ -f "${SCRIPT_DIR}/package.json" && -f "${SCRIPT_DIR}/server/package.json" ]]; then
  APP_DIR="$SCRIPT_DIR"
else
  APP_DIR="$(cd "${SCRIPT_DIR}/.." && pwd)"
fi
cd "$APP_DIR"

if [[ ! -d "server/node_modules" || ! -d "web/node_modules" ]]; then
  echo "First run detected — running setup..."
  exec bash "${APP_DIR}/installers/Nexora-Mac.sh"
fi

if [[ ! -f "server/dist/server/src/index.js" ]]; then npm run build:server; fi
if [[ ! -f "web/.next/BUILD_ID" ]]; then npm run build:web; fi

npm run start:server &
API_PID=$!
npm run start:web &
WEB_PID=$!
trap 'kill $API_PID $WEB_PID 2>/dev/null || true' EXIT INT TERM
sleep 3
open "http://localhost:3000" 2>/dev/null || true
echo "Nexora ERP & CRM is running at http://localhost:3000 (demo: admin@nexora.io / password123)"
echo "Press Ctrl+C to stop."
wait "$API_PID" "$WEB_PID"

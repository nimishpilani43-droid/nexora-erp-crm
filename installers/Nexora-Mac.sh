#!/usr/bin/env bash
set -euo pipefail

REPO_OWNER="nimishpilani43-droid"
REPO_NAME="nexora-erp-crm"
ZIP_URL="https://github.com/${REPO_OWNER}/${REPO_NAME}/archive/refs/heads/main.zip"
INSTALL_DIR="${HOME}/Nexora-ERP-CRM"

echo ""
echo "====================================================="
echo "   Nexora ERP & CRM - macOS Installer & Launcher     "
echo "====================================================="
echo ""

# 1. Check Node.js
if ! command -v node >/dev/null 2>&1; then
  echo "[!] Node.js not found."
  if command -v brew >/dev/null 2>&1; then
    echo "[..] Installing Node.js LTS via Homebrew..."
    brew install node
  else
    echo "[X] Please install Node.js LTS from https://nodejs.org/ (or install Homebrew) and re-run."
    exit 1
  fi
fi
echo "[OK] Detected Node.js $(node --version)"

# 2. Detect local repo vs standalone download
SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]:-$0}")" && pwd)"
PARENT_DIR="$(cd "${SCRIPT_DIR}/.." 2>/dev/null && pwd || echo "")"

if [[ -n "$PARENT_DIR" && -f "${PARENT_DIR}/package.json" && -f "${PARENT_DIR}/server/package.json" ]]; then
  APP_DIR="$PARENT_DIR"
  echo "[OK] Using local Nexora directory: ${APP_DIR}"
elif [[ -f "$(pwd)/package.json" && -f "$(pwd)/server/package.json" ]]; then
  APP_DIR="$(pwd)"
  echo "[OK] Using current directory: ${APP_DIR}"
else
  echo "[..] Downloading latest Nexora ERP & CRM from GitHub..."
  TMP_DIR="$(mktemp -d)"
  trap 'rm -rf "$TMP_DIR"' EXIT
  curl -fsSL "$ZIP_URL" -o "${TMP_DIR}/nexora.zip"
  unzip -q "${TMP_DIR}/nexora.zip" -d "${TMP_DIR}"
  EXTRACTED="$(find "$TMP_DIR" -maxdepth 1 -mindepth 1 -type d | head -n 1)"
  rm -rf "$INSTALL_DIR"
  mv "$EXTRACTED" "$INSTALL_DIR"
  APP_DIR="$INSTALL_DIR"
  echo "[OK] Installed to ${APP_DIR}"
fi

cd "$APP_DIR"

# 3. Install dependencies & build
if [[ ! -d "server/node_modules" || ! -d "web/node_modules" ]]; then
  echo "[..] Installing dependencies (first run takes 1-2 minutes)..."
  npm run install:all
fi

if [[ ! -f "server/dist/server/src/index.js" || ! -f "web/.next/BUILD_ID" ]]; then
  echo "[..] Building production bundles..."
  npm run build
fi

# 4. Create double-click Desktop launcher
DESKTOP_LAUNCHER="${HOME}/Desktop/Start Nexora ERP & CRM.command"
if [[ -d "${HOME}/Desktop" ]]; then
  cat > "$DESKTOP_LAUNCHER" <<EOF
#!/usr/bin/env bash
set -euo pipefail
cd "${APP_DIR}"
echo "Starting Nexora ERP & CRM..."
npm run start:server &
API_PID=\$!
npm run start:web &
WEB_PID=\$!
cleanup() {
  echo ""
  echo "Stopping Nexora ERP & CRM..."
  kill \$API_PID \$WEB_PID 2>/dev/null || true
}
trap cleanup EXIT INT TERM
sleep 3
open "http://localhost:3000" 2>/dev/null || true
echo ""
echo "Nexora ERP & CRM is running at http://localhost:3000"
echo "Demo login: admin@nexora.io / password123"
echo "Press Ctrl+C (or close this window) to stop."
wait \$API_PID \$WEB_PID
EOF
  chmod +x "$DESKTOP_LAUNCHER"
  echo "[OK] Created Desktop launcher: ${DESKTOP_LAUNCHER}"
fi

# 5. Launch now
echo ""
echo "[OK] Starting Nexora ERP & CRM..."
echo "     Demo login: admin@nexora.io / password123"
echo "     Press Ctrl+C to stop both servers."
echo ""
npm run start:server &
API_PID=$!
npm run start:web &
WEB_PID=$!
cleanup() {
  echo ""
  echo "Stopping Nexora servers..."
  kill "$API_PID" "$WEB_PID" 2>/dev/null || true
}
trap cleanup EXIT INT TERM
sleep 3
if command -v open >/dev/null 2>&1; then
  open "http://localhost:3000" || true
fi
wait "$API_PID" "$WEB_PID"

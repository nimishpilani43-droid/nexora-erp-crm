#!/usr/bin/env bash
# Double-click this file on macOS Finder to install & launch Nexora ERP & CRM
SCRIPT_DIR="$(cd "$(dirname "$0")" && pwd)"
if [[ -f "${SCRIPT_DIR}/Nexora-Mac.sh" ]]; then
  exec bash "${SCRIPT_DIR}/Nexora-Mac.sh"
else
  exec bash -c "$(curl -fsSL https://raw.githubusercontent.com/nimishpilani43-droid/nexora-erp-crm/main/installers/Nexora-Mac.sh)"
fi

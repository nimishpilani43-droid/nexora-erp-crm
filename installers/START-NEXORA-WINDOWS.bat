@echo off
title Nexora ERP & CRM Launcher
setlocal
set "SCRIPT_DIR=%~dp0"
if exist "%SCRIPT_DIR%package.json" (
  cd /d "%SCRIPT_DIR%"
) else (
  cd /d "%SCRIPT_DIR%.."
)

if not exist "server\node_modules" (
  echo First run detected - launching full setup...
  call "%CD%\installers\Nexora-Setup-Windows.bat"
  exit /b %ERRORLEVEL%
)

if not exist "server\dist\server\src\index.js" call npm run build:server
if not exist "web\.next\BUILD_ID" call npm run build:web

echo Starting Nexora API + WebSocket Server (port 4000)...
start "Nexora API (port 4000)" /min cmd /k "npm run start:server"

echo Starting Nexora Web PWA (port 3000)...
start "Nexora Web PWA (port 3000)" /min cmd /k "npm run start:web"

timeout /t 4 /nobreak >nul
start "" "http://localhost:3000"

echo.
echo Nexora ERP ^& CRM is running at http://localhost:3000
echo Demo login: admin@nexora.io / password123
echo Close the two minimized Nexora terminal windows to stop the app.
pause

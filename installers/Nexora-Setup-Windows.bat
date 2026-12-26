@echo off
title Nexora ERP & CRM - Windows Setup
echo =====================================================
echo    Nexora ERP ^& CRM - One-Click Windows Installer
echo =====================================================
echo.

if exist "%~dp0Nexora-Windows.ps1" (
  powershell -NoProfile -ExecutionPolicy Bypass -File "%~dp0Nexora-Windows.ps1"
) else (
  echo Downloading and running Nexora Windows installer from GitHub...
  powershell -NoProfile -ExecutionPolicy Bypass -Command "irm https://raw.githubusercontent.com/nimishpilani43-droid/nexora-erp-crm/main/installers/Nexora-Windows.ps1 | iex"
)

if %ERRORLEVEL% NEQ 0 (
  echo.
  echo Setup encountered an issue. Review the message above.
  pause
)

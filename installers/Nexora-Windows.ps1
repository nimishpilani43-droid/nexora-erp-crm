<#
.SYNOPSIS
    Nexora ERP & CRM — One-Click Windows Installer & Launcher
.DESCRIPTION
    Checks Node.js, downloads/extracts Nexora from GitHub (if run standalone),
    installs dependencies, builds the production app, creates a Desktop shortcut,
    and launches both the API/WebSocket server and Next.js PWA.
#>
$ErrorActionPreference = "Stop"

$RepoOwner = "nimishpilani43-droid"
$RepoName  = "nexora-erp-crm"
$ZipUrl    = "https://github.com/$RepoOwner/$RepoName/archive/refs/heads/main.zip"
$InstallDir = Join-Path $env:USERPROFILE "Nexora-ERP-CRM"

Write-Host ""
Write-Host "=====================================================" -ForegroundColor Cyan
Write-Host "   Nexora ERP & CRM - Windows Installer & Launcher   " -ForegroundColor Cyan
Write-Host "=====================================================" -ForegroundColor Cyan
Write-Host ""

# 1. Check Node.js (v18+ recommended, v22 LTS best)
if (-not (Get-Command node -ErrorAction SilentlyContinue)) {
    Write-Host "[!] Node.js not found. Attempting install via winget..." -ForegroundColor Yellow
    if (Get-Command winget -ErrorAction SilentlyContinue) {
        winget install --id OpenJS.NodeJS.LTS -e --accept-source-agreements --accept-package-agreements
        $env:Path = [System.Environment]::GetEnvironmentVariable("Path","Machine") + ";" + [System.Environment]::GetEnvironmentVariable("Path","User")
    }
    if (-not (Get-Command node -ErrorAction SilentlyContinue)) {
        Write-Host "[X] Please install Node.js LTS from https://nodejs.org/ and re-run this installer." -ForegroundColor Red
        Read-Host "Press Enter to exit"
        exit 1
    }
}
$nodeVer = node --version
Write-Host "[OK] Detected Node.js $nodeVer" -ForegroundColor Green

# 2. Detect if running inside the repo or standalone downloader
$ScriptDir = if ($PSScriptRoot) { $PSScriptRoot } else { (Get-Location).Path }
$LocalRoot = Split-Path $ScriptDir -Parent

if ((Test-Path (Join-Path $LocalRoot "package.json")) -and (Test-Path (Join-Path $LocalRoot "server\package.json"))) {
    $AppDir = $LocalRoot
    Write-Host "[OK] Using local Nexora directory: $AppDir" -ForegroundColor Green
} elseif ((Test-Path (Join-Path (Get-Location).Path "package.json")) -and (Test-Path (Join-Path (Get-Location).Path "server\package.json"))) {
    $AppDir = (Get-Location).Path
    Write-Host "[OK] Using current directory: $AppDir" -ForegroundColor Green
} else {
    Write-Host "[..] Downloading latest Nexora ERP & CRM from GitHub..." -ForegroundColor Cyan
    $TempZip = Join-Path $env:TEMP "$RepoName.zip"
    $TempExtract = Join-Path $env:TEMP "$RepoName-extract"
    if (Test-Path $TempExtract) { Remove-Item $TempExtract -Recurse -Force }
    Invoke-WebRequest -Uri $ZipUrl -OutFile $TempZip -UseBasicParsing
    Expand-Archive -Path $TempZip -DestinationPath $TempExtract -Force
    $ExtractedFolder = Get-ChildItem -Path $TempExtract -Directory | Select-Object -First 1
    if (Test-Path $InstallDir) {
        Write-Host "[..] Updating existing installation at $InstallDir" -ForegroundColor Yellow
        Remove-Item $InstallDir -Recurse -Force
    }
    Move-Item -Path $ExtractedFolder.FullName -Destination $InstallDir
    Remove-Item $TempZip -Force -ErrorAction SilentlyContinue
    Remove-Item $TempExtract -Recurse -Force -ErrorAction SilentlyContinue
    $AppDir = $InstallDir
    Write-Host "[OK] Installed to $AppDir" -ForegroundColor Green
}

Set-Location $AppDir

# 3. Install dependencies & build if needed
if (-not (Test-Path "server\node_modules") -or -not (Test-Path "web\node_modules")) {
    Write-Host "[..] Installing server and frontend dependencies (first run takes 1-2 min)..." -ForegroundColor Cyan
    npm run install:all
}

if (-not (Test-Path "server\dist\server\src\index.js") -or -not (Test-Path "web\.next\BUILD_ID")) {
    Write-Host "[..] Building production bundles..." -ForegroundColor Cyan
    npm run build
}

# 4. Create Desktop shortcut launcher
$DesktopLauncher = Join-Path ([Environment]::GetFolderPath("Desktop")) "Start Nexora ERP & CRM.bat"
$LauncherContent = @"
@echo off
title Nexora ERP & CRM Launcher
cd /d "$AppDir"
echo Starting Nexora API + WebSocket Server (port 4000)...
start "Nexora API (port 4000)" /min cmd /k "npm run start:server"
echo Starting Nexora Web PWA (port 3000)...
start "Nexora Web PWA (port 3000)" /min cmd /k "npm run start:web"
timeout /t 4 /nobreak >nul
echo Opening http://localhost:3000 in your browser...
start "" "http://localhost:3000"
echo.
echo Nexora ERP & CRM is running! Close the minimized terminal windows to stop it.
"@
Set-Content -Path $DesktopLauncher -Value $LauncherContent -Encoding ASCII
Write-Host "[OK] Created Desktop launcher: $DesktopLauncher" -ForegroundColor Green

# 5. Launch now
Write-Host ""
Write-Host "[OK] Launching Nexora ERP & CRM..." -ForegroundColor Green
Write-Host "     Demo login: admin@nexora.io / password123" -ForegroundColor Cyan
Write-Host ""
Start-Process -FilePath "cmd.exe" -ArgumentList "/c `"$DesktopLauncher`""

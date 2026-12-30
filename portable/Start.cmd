@echo off
cd /d "%~dp0" || exit /b 1
node -e "process.exit(Number(process.versions.node.split('.')[0]) >= 22 ? 0 : 1)" >nul 2>nul
if errorlevel 1 (
  powershell.exe -NoProfile -File ".\Start.ps1" %*
) else (
  node server.js %*
)
if errorlevel 1 (
  pause
  exit /b 1
)

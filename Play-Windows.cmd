@echo off
cd /d "%~dp0"
where npm >nul 2>nul
if errorlevel 1 (
  echo Install Node.js 24 from https://nodejs.org/ first. Then reopen this file.
  pause
  exit /b 1
)
if not exist node_modules\.bin\vite.cmd (
  call npm ci --include=dev
  if errorlevel 1 goto fail
)
call npm run build
if errorlevel 1 goto fail
echo Keep this window open. Open http://localhost:3000 in your browser.
call npm start
:fail
pause

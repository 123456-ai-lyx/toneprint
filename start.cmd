@echo off
setlocal
cd /d "%~dp0"
where py.exe >nul 2>&1
if errorlevel 1 (
  python -I serve.py %*
) else (
  py -3 -I serve.py %*
)
if errorlevel 1 pause

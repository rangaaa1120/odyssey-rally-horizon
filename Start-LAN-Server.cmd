@echo off
setlocal
cd /d "%~dp0"
if exist "%~dp0Odyssey Rally Horizon.exe" (
  set ELECTRON_RUN_AS_NODE=1
  "%~dp0Odyssey Rally Horizon.exe" "%~dp0lan-server/server.cjs" %*
) else (
  node "%~dp0lan-server/server.cjs" %*
)
pause

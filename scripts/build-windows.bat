@echo off
setlocal
echo ==============================================
echo Packaging Odyssey Rally Horizon Windows (.exe)
echo ==============================================

cd /d "%~dp0\.."

powershell.exe -ExecutionPolicy Bypass -File "scripts\package-windows.ps1"
if %errorlevel% neq 0 (
    echo Error: Windows packaging failed.
    pause
    exit /b %errorlevel%
)

echo.
pause

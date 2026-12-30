@echo off
setlocal
cd /d "%~dp0" || exit /b 1
set "CARETRACE_PORT=5050"
set "CARETRACE_DATA_DIR=%~dp0artifacts\ui-preview"
set "YOLO_CONFIG_DIR=%~dp0data\models"
set "PYTHONUTF8=1"
set "URL=http://127.0.0.1:%CARETRACE_PORT%"

if not exist ".venv\Scripts\python.exe" goto missing
if not exist "frontend\dist\index.html" goto missing

rem Never initialize a second worker against the running demo database.
curl.exe --noproxy 127.0.0.1 --silent --max-time 3 --output NUL "%URL%/api/health"
if not errorlevel 1 (
    echo A service is already running at %URL%/
    exit /b 0
)
if "%errorlevel%"=="7" goto launch
echo Unable to check %URL%/. Check the existing server before restarting.
pause
exit /b 1

:launch
echo CareTrace demo: %URL%/
echo Keep this window open during the demo. Press Ctrl+C to stop.
".venv\Scripts\python.exe" -u -m caretrace.app
if errorlevel 1 pause
exit /b

:missing
echo Run scripts\setup.ps1 from PowerShell first.
pause
exit /b 1

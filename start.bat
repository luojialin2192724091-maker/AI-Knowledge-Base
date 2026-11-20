@echo off
cd /d "%~dp0"
netstat -ano | findstr ":3000 " >nul
if %errorlevel% neq 0 (
    start "" /b node server\index.js
)
if exist "C:\Program Files\Google\Chrome\Application\chrome.exe" (
    start "" "C:\Program Files\Google\Chrome\Application\chrome.exe" --app=http://127.0.0.1:3000 --user-data-dir="%~dp0.app_profile" --disable-extensions
) else if exist "C:\Program Files (x86)\Microsoft\Edge\Application\msedge.exe" (
    start "" "C:\Program Files (x86)\Microsoft\Edge\Application\msedge.exe" --app=http://127.0.0.1:3000 --user-data-dir="%~dp0.app_profile" --disable-extensions
) else (
    start http://127.0.0.1:3000
)
exit
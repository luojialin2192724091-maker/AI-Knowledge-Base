@echo off
cd /d "%~dp0"
if "%1"=="dev" goto rundev
if exist "AI_Knowledge_Base.exe" (
    start "" "%~dp0AI_Knowledge_Base.exe"
    exit /b 0
)
if exist "AI_Knowledge_Base_Tauri.exe" (
    start "" "%~dp0AI_Knowledge_Base_Tauri.exe"
    exit /b 0
)
:rundev
call npm run tauri dev

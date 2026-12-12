@echo off
setlocal
title AUTOPHONE CONTROL CENTER - SETUP AND START
cd /d "%~dp0"
powershell.exe -NoLogo -NoProfile -ExecutionPolicy Bypass -File "%~dp0scripts\start-local.ps1" %*
set "START_RESULT=%ERRORLEVEL%"
if not "%START_RESULT%"=="0" (
    echo.
    echo Khong the khoi dong. Xem thong bao loi o tren.
    pause
)
exit /b %START_RESULT%

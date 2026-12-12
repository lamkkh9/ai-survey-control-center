@echo off
chcp 65001 >nul
cd /d "%~dp0"
if not exist ".venv\Scripts\python.exe" (
  echo Chua co Python cua du an. Hay chay thiet lap du an truoc.
  pause
  exit /b 1
)
".venv\Scripts\python.exe" -c "import imageio_ffmpeg" >nul 2>nul
if errorlevel 1 (
  ".venv\Scripts\python.exe" -m pip install -r requirements-monitor.txt
  if errorlevel 1 (
    pause
    exit /b 1
  )
)
".venv\Scripts\python.exe" scripts\live_monitor.py --interactive %*
if errorlevel 1 pause

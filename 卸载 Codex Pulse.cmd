@echo off
chcp 65001 >nul
cd /d "%~dp0"
title Codex Pulse V1.0.1 - Uninstall
powershell.exe -NoProfile -ExecutionPolicy Bypass -File "%~dp0install.ps1" -UninstallAll
set "RC=%ERRORLEVEL%"
if not "%RC%"=="0" (
  echo.
  echo [Codex Pulse] 卸载未完成（退出码 %RC%），请先确认后台托盘与守护进程已退出后重试。
)
echo.
pause
exit /b %RC%

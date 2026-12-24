@echo off
chcp 65001 >nul
cd /d "%~dp0"
title Codex Pulse V1.0.1
echo [............] 0%% 正在准备安装，请耐心等待...
powershell.exe -NoProfile -ExecutionPolicy Bypass -File "%~dp0install.ps1" -CreateDesktopShortcut -InstallAutoStart -LaunchNow
set "RC=%ERRORLEVEL%"
if not "%RC%"=="0" echo [Codex Pulse] Install failed, exit code %RC%.
pause
exit /b %RC%

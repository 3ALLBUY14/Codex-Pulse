@echo off
cd /d "%~dp0"
set "_NODE_EXE="
for /f "delims=" %%I in ('where node 2^>nul') do if not defined _NODE_EXE set "_NODE_EXE=%%~fI"
if not defined _NODE_EXE if exist "%ProgramFiles%\nodejs\node.exe" set "_NODE_EXE=%ProgramFiles%\nodejs\node.exe"
if not defined _NODE_EXE if exist "%LOCALAPPDATA%\Programs\nodejs\node.exe" set "_NODE_EXE=%LOCALAPPDATA%\Programs\nodejs\node.exe"
if defined _NODE_EXE (
  "%_NODE_EXE%" "%~dp0host\cdp-injector.cjs" --launch-verified >nul 2>&1
)
start "" wscript.exe //nologo "%~dp0host\launch-tray.vbs"
exit /b 0

@echo off
setlocal
set PS_EXE=powershell.exe
if exist "%SystemRoot%\SysWOW64\WindowsPowerShell\v1.0\powershell.exe" (
  set PS_EXE=%SystemRoot%\SysWOW64\WindowsPowerShell\v1.0\powershell.exe
)
"%PS_EXE%" -NoProfile -ExecutionPolicy Bypass -File "%~dp0sync-smartoffice.ps1"
if errorlevel 1 (
  echo Sync failed. Check config.json and server connection.
  exit /b 1
)

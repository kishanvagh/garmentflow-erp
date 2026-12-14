@echo off
setlocal
set TASK_NAME=GarmentFlow_SmartOffice_Sync
set RUN_SCRIPT=%~dp0run-sync.bat

schtasks /Create /TN "%TASK_NAME%" /TR "\"%RUN_SCRIPT%\"" /SC DAILY /ST 10:00 /F
if errorlevel 1 (
  echo Failed to create scheduled task. Right-click install-task.bat and choose "Run as administrator".
  pause
  exit /b 1
)

echo Scheduled task "%TASK_NAME%" updated! SmartOffice attendance will sync once daily at 10:00 AM (10:00).
pause

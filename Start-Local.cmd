@echo off
setlocal
cd /d "%~dp0"
if not exist "node_modules\.bin\vite.cmd" (
  call npm.cmd ci
  if errorlevel 1 goto failed
)
call node_modules\.bin\vite.cmd --host 127.0.0.1 --port 5184 --open
if not errorlevel 1 exit /b 0
:failed
echo Could not start the local app. Check Node.js and the error above.
pause
exit /b 1

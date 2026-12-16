@echo off
chcp 65001 >nul
setlocal EnableDelayedExpansion
rem ---------------------------------------------------------------------------
rem Windows launcher for scripts/local-service.mjs
rem Keep this file ASCII-only. All Chinese messages are printed by the Node script.
rem Double click -> start. Command line -> local-service.bat start|stop|restart|status|-h
rem Delayed expansion is required so ERRORLEVEL is read at execution time,
rem not when the whole if/else block is parsed.
rem ---------------------------------------------------------------------------

set "SCRIPT=%~dp0scripts\local-service.mjs"

where node >nul 2>nul
if errorlevel 1 (
  echo [ERROR] Node.js was not found in PATH. Please install Node.js first.
  if "%~1"=="" pause
  exit /b 1
)

if "%~1"=="" (
  node "%SCRIPT%" start
  set "EXITCODE=!ERRORLEVEL!"
  echo.
  echo Press any key to close this window...
  pause >nul
) else (
  node "%SCRIPT%" %*
  set "EXITCODE=!ERRORLEVEL!"
)

endlocal & exit /b %EXITCODE%

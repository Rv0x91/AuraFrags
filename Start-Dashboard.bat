@echo off
title AuraFrags Design Manager
cd /d "%~dp0"

where node >nul 2>nul
if errorlevel 1 (
  echo.
  echo   Node.js is not installed.
  echo   Download it from https://nodejs.org and run this file again.
  echo.
  pause
  exit /b 1
)

echo.
echo   Starting AuraFrags Design Manager...
echo   (Keep this window open while you use the dashboard.)
echo.
node manage.js

echo.
echo   Manager stopped.
pause

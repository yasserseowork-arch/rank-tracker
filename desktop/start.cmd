@echo off
rem =====================================================================
rem  Rank Tracker Desktop - launcher
rem  NOTE: this file must stay 100% ASCII with CRLF line endings.
rem  Windows console cannot parse UTF-8 / Arabic inside .cmd files, and
rem  LF-only endings make cmd.exe split lines mid-way (garbage commands).
rem =====================================================================
setlocal EnableExtensions
cd /d "%~dp0"

set "NODE=node"

where node >nul 2>nul
if not errorlevel 1 goto run

if exist "%ProgramFiles%\nodejs\node.exe" set "NODE=%ProgramFiles%\nodejs\node.exe"
if exist "%ProgramFiles%\nodejs\node.exe" goto run

if exist "%ProgramFiles(x86)%\nodejs\node.exe" set "NODE=%ProgramFiles(x86)%\nodejs\node.exe"
if exist "%ProgramFiles(x86)%\nodejs\node.exe" goto run

if exist "%LOCALAPPDATA%\Programs\nodejs\node.exe" set "NODE=%LOCALAPPDATA%\Programs\nodejs\node.exe"
if exist "%LOCALAPPDATA%\Programs\nodejs\node.exe" goto run

goto nonode

:run
echo.
echo   Starting Rank Tracker ... please wait
echo.
"%NODE%" "%~dp0app\main.js" %*
if errorlevel 1 goto failed
goto end

:nonode
echo.
echo   ------------------------------------------------------------
echo    Node.js is NOT installed on this computer.
echo   ------------------------------------------------------------
echo.
echo    1. A browser page will open at https://nodejs.org
echo    2. Download the LTS version and install it
echo       ( Next - Next - Install - Finish )
echo    3. Then double click start.cmd again
echo.
echo   ------------------------------------------------------------
echo.
start "" https://nodejs.org/en/download
pause
goto end

:failed
echo.
echo   ------------------------------------------------------------
echo    Something went wrong.
echo    Copy the messages above and send them to support.
echo   ------------------------------------------------------------
echo.
pause

:end
endlocal

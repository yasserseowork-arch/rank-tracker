@echo off
chcp 65001 >nul
setlocal
cd /d "%~dp0"

rem ═══════════════════════════════════════════════════════════
rem   Rank Tracker Desktop — تشغيل التطبيق
rem ═══════════════════════════════════════════════════════════

set "NODE_EXE=node"
where node >nul 2>nul
if errorlevel 1 (
  if exist "%ProgramFiles%\nodejs\node.exe" set "NODE_EXE=%ProgramFiles%\nodejs\node.exe"
)
if "%NODE_EXE%"=="node" (
  where node >nul 2>nul
  if errorlevel 1 (
    echo.
    echo   [!] Node.js is not installed / Node.js غير مسطّب
    echo.
    echo   حمّله من: https://nodejs.org  ^(نسخة LTS^)
    echo   ثم شغّل الملف ده تاني.
    echo.
    start "" https://nodejs.org/en/download
    pause
    exit /b 1
  )
)

echo.
echo   جاري تشغيل Rank Tracker ... استنى ثانية
echo.
"%NODE_EXE%" "%~dp0app\main.js" %*

if errorlevel 1 (
  echo.
  echo   حصل خطأ أثناء التشغيل — راجع الرسالة فوق.
  pause
)
endlocal

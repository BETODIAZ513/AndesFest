@echo off
setlocal
pushd "%~dp0"
title Andesfest - Pruebas unitarias y de integracion
set "CLOUDFLARE_ENV="
set "WRANGLER_SEND_METRICS=false"
where.exe npm.cmd >nul 2>&1
if errorlevel 1 (
  echo Instala Node.js con npm para ejecutar la suite.
  goto :fallo
)
if not exist "node_modules\.bin\vitest.cmd" (
  echo Instalando las dependencias del proyecto...
  call npm.cmd install --no-fund --no-audit
  if errorlevel 1 goto :fallo
)
call npm.cmd run test:report
set "result=%ERRORLEVEL%"
if exist "reportes\Andesfest.html" start "" "%CD%\reportes\Andesfest.html"
if not "%result%"=="0" goto :fallo
popd
exit /b 0
:fallo
echo Revisa los mensajes de la ejecucion antes de cerrar esta ventana.
pause
popd
exit /b 1

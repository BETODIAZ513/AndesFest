@echo off
setlocal
set "CLOUDFLARE_ENV="
pushd "%~dp0"
title Andesfest - Desarrollo local
set "WRANGLER_SEND_METRICS=false"
where.exe npm.cmd >nul 2>&1
if errorlevel 1 (
  echo Para iniciar Andesfest instala Node.js LTS con npm.
  goto :fallo
)
if not exist "node_modules\.bin\vite.cmd" (
  echo Instalando las dependencias de Andesfest...
  call npm.cmd install --no-fund --no-audit
  if errorlevel 1 goto :fallo
)
echo Iniciando Andesfest en este equipo. Deja esta ventana abierta mientras usas la web.
call npm.cmd run dev -- --open
if errorlevel 1 goto :fallo
popd
exit /b 0
:fallo
echo No se pudo iniciar Andesfest. Revisa el mensaje anterior.
pause
popd
exit /b 1

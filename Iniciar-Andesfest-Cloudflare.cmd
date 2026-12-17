@echo off
setlocal
pushd "%~dp0"
title Andesfest - Cloudflare Desarrollo
where.exe npm.cmd >nul 2>&1
if errorlevel 1 (
  echo Para iniciar Andesfest instala Node.js LTS con npm.
  goto :fallo
)
if not exist "node_modules\.bin\vite.cmd" (
  call npm.cmd install --no-fund --no-audit
  if errorlevel 1 goto :fallo
)
echo Andesfest con D1 y R2 de desarrollo. Utiliza datos ficticios.
echo Deja esta ventana abierta mientras usas la web.
call npm.cmd run dev:cloud -- --open
if errorlevel 1 goto :fallo
popd
exit /b 0
:fallo
echo Si Andesfest ya esta abierto, entra en http://127.0.0.1:5174/ desde tu navegador.
pause
popd
exit /b 1

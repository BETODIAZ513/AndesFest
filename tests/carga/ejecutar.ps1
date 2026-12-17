$ErrorActionPreference = 'Stop'
Set-Location (Join-Path $PSScriptRoot '../..')
$exe = Get-Command k6.exe -ErrorAction SilentlyContinue | Select-Object -ExpandProperty Source
if (!$exe) { $exe = Get-ChildItem .wrangler/tools/k6 -Recurse -Filter k6.exe | Select-Object -First 1 -ExpandProperty FullName }
if (!$exe) { throw 'Instala Grafana k6 para continuar.' }
$me = Invoke-RestMethod 'http://127.0.0.1:5173/api/v1/me'
if (!$me.local -or $me.cloud) { throw 'Inicia el entorno local con npm run dev.' }
New-Item -ItemType Directory -Force reportes/k6 | Out-Null
$env:K6_WEB_DASHBOARD='true'
$env:K6_WEB_DASHBOARD_PORT='-1'
$env:K6_WEB_DASHBOARD_PERIOD='2s'
$env:K6_WEB_DASHBOARD_EXPORT='reportes/k6/andesfest.html'
& $exe run --no-usage-report --quiet --no-color --summary-export reportes/k6/resumen.json tests/carga/andesfest.js 2>&1 | Tee-Object -FilePath reportes/k6/resultados.txt
exit $LASTEXITCODE

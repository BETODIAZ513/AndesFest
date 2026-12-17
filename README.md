# AndesFest

Plataforma de artesanías, ferias y talleres de Ayacucho. Permite explorar el catálogo, gestionar pedidos, reservar talleres y emitir entradas QR.

La interfaz usa React y TypeScript. La API usa Hono sobre Cloudflare Workers, D1 para los datos y R2 para archivos. Los pagos y envíos de esta versión son simulados.

## Desarrollo local

Con Node.js y npm instalados, ejecuta desde la raíz del proyecto:

```sh
npm ci
npm run dev
```

Abre [AndesFest local](http://127.0.0.1:5173). El arranque aplica las migraciones a D1 local. Los perfiles de ejemplo están en [/perfiles](http://127.0.0.1:5173/perfiles). El entorno de desarrollo remoto requiere permisos en la cuenta de Cloudflare correspondiente.

## Pruebas

| Comando | Alcance |
| --- | --- |
| `npm run test:unit` | Pruebas unitarias |
| `npm run test:integration` | Integración |
| `npm run test:e2e` | Playwright con datos locales aislados y dos recorridos de lectura en la web publicada |
| `npm run build` | Verificación de tipos y compilación |

Para Playwright usa Chrome en Windows o instala Chromium con `npx playwright install chromium`. Las pruebas de la web publicada requieren internet.

## Carga con Grafana k6

Con la aplicación local activa y k6 disponible en el PATH, abre otra terminal PowerShell y ejecuta `./tests/carga/ejecutar.ps1`. Consulta el [escenario de carga](tests/carga/README.md).

La ejecución local desde VS Code alcanzó 20 usuarios virtuales y registró 1.376 solicitudes sin errores HTTP. El percentil 95 fue de 187,72 ms. Estos resultados corresponden a consultas de lectura de la API local.

[Captura de VS Code](docs/k6/VSCode-k6.jpg) · [Métricas de k6](docs/k6/vsc.json)

# Pruebas de Andesfest

Arquitectura de Software · Criterio 5

## Consultar el estado

- En Visual Studio instala la carga **Desarrollo de Node.js**. Abre `Andesfest.slnx` o, si tu versión no reconoce ese formato, `Andesfest.esproj`. En **Prueba → Explorador de pruebas** selecciona **Ejecutar todas**. Busca por nombre del caso, por ejemplo `último cupo` o `RF-24`.
- Para consultar la última ejecución, abre `reportes/Andesfest.html` en tu navegador. Se puede buscar por requisito, título o nombre de archivo. El enlace de cobertura abre la vista de líneas por archivo. Mantén el informe junto a la carpeta `cobertura`.
- Para volver a ejecutar las pruebas y abrir el informe en Windows, haz doble clic en `Ver-pruebas-Andesfest.cmd`. Cada informe es una captura de la ejecución que indica su fecha.
- Si el explorador de tu instalación no detecta Vitest, abre la terminal en la carpeta que contiene `package.json` y ejecuta `npm run test:report`.

## Ejecutar desde una copia nueva

Usa Node.js con npm. Se verificó con Node.js 26.13.1. Instala las dependencias de desarrollo con `npm ci` en la raíz del proyecto. Para ejecutar las pruebas con las dependencias instaladas basta con `npm test`. No necesitas iniciar Vite, abrir una sesión en Cloudflare ni disponer de Docker o de un dominio.

| Comando                        | Resultado                                                                |
| ------------------------------ | ------------------------------------------------------------------------ |
| `npm test`                     | Ejecuta todas las pruebas una vez.                                       |
| `npm run test:unit`            | Ejecuta las pruebas de reglas y funciones aisladas.                      |
| `npm run test:integration`     | Ejecuta los casos de React y de los Workers.                             |
| `npm test -- -t "último cupo"` | Ejecuta los casos cuyo nombre coincide con la búsqueda.                  |
| `npm run test:types`           | Comprueba los tipos de los archivos de prueba con TypeScript.            |
| `npm run test:coverage`        | Mide la cobertura con Istanbul.                                          |
| `npm run test:report`          | Genera HTML, cobertura, JUnit XML y resultados de Vitest en `reportes/`. |

## Qué se comprueba

**Unitarias.** `tests/unit/` prueba conciliación por importe, moneda y vendedor, reglas de acceso, imágenes propias, tarifas, manejo de tiempos y estados de la interfaz. Los dobles de prueba permiten simular fallos del proveedor sin esperar tres segundos.

**Integración del servidor.** Los archivos `.test.ts` de `tests/integration/` ejecutan el Worker localmente con Hono, D1, R2 y la caché del entorno de pruebas. La configuración de Vitest declara recursos efímeros y desactiva las conexiones remotas. Cada prueba restablece el estado, aplica las migraciones de `migrations/` y mueve las sesiones de muestra a una fecha futura para que el calendario no venza. Se espera la finalización de las tareas enviadas a `waitUntil`. Las carreras de solicitudes ocurren dentro de un mismo caso.

**Integración de interfaz.** Los archivos `.test.tsx` combinan los componentes de React, las rutas y React Query. Se usan datos en memoria en el renderizado estático y se simulan respuestas HTTP para las interacciones en jsdom. El código del servidor se comprueba por separado.

## Casos para la sustentación

| Requisito       | Archivo de integración                       | Evidencia que se debe observar                                                                                  |
| --------------- | -------------------------------------------- | --------------------------------------------------------------------------------------------------------------- |
| RF-10           | `compras.test.ts`                            | Dos personas compiten por una pieza. Una reserva tiene éxito, la otra recibe 409 y el stock vuelve al cancelar. |
| RF-11           | `compras.test.ts` e `interacciones.test.tsx` | Dos solicitudes de una misma compra conservan una clave, un pedido y un cargo.                                  |
| RF-14           | `pagos.test.ts`                              | Un pago tardío se devuelve sin anular la compra de la siguiente persona.                                        |
| RF-16           | `comprobantes.test.ts`                       | Solo el titular y el emisor pueden recuperar el archivo en R2.                                                  |
| RF-22 y RF-24   | `entradas.test.ts`                           | Una sola reserva para la última plaza y un ingreso al leer dos veces el QR.                                     |
| RF-26           | `ferias.test.ts`                             | Solo una aprobación obtiene el puesto disputado.                                                                |
| RNF-03 y RNF-05 | `tareas.test.ts`                             | Un lote fallido de D1 se revierte y una tarea fallida se puede reintentar sin duplicarla.                       |

La cobertura se calcula sobre las líneas ejecutables de `worker/`, `src/` y `shared/`, sin declaraciones de tipos ni archivos de pruebas. La proporción de casos aprobados y la proporción de líneas ejecutadas son medidas diferentes.

Las operaciones de pago, facturación, envío, correo y mapas siguen en modo de desarrollo. Las pruebas de la cola usan mensajes locales y un doble del productor. Quedan fuera las operaciones con proveedores reales, las pruebas en un navegador de extremo a extremo, las mediciones de disponibilidad y las pruebas de carga con k6.

# Prueba de carga de AndesFest

Con el servidor local de AndesFest activo en 127.0.0.1 y el puerto 5173, abre **Terminal → Ejecutar tarea → AndesFest - Prueba de carga con Grafana k6** en VS Code. La tarea local utiliza k6 2.4.0 y guarda el panel en `reportes/k6/vsc.html` y las métricas en `reportes/k6/vsc.json`. En PowerShell puedes ejecutar `./tests/carga/ejecutar.ps1` desde la raíz del proyecto.

Cada usuario virtual consulta las categorías, el catálogo, el detalle del Bolso Wayra y la agenda, con medio segundo de pausa tras cada consulta. Se comprueba que cada respuesta tenga estado HTTP 200 y el contenido esperado.

| Tiempo | Usuarios virtuales |
| --- | --- |
| 0 a 10 s | De 0 a 5 |
| 10 a 25 s | De 5 a 20 |
| 25 a 50 s | 20 |
| 50 a 60 s | De 20 a 0 |

Las iteraciones que ya empezaron pueden terminar durante la bajada. Los umbrales de referencia son un p95 inferior a 2 segundos, menos del 1 % de solicitudes HTTP fallidas y el 100 % de comprobaciones correctas.

La prueba mide el rendimiento de consultas locales de la API. Quedan fuera el renderizado del navegador, los pagos, el inicio de sesión, la contención por la última unidad y la capacidad del despliegue de Cloudflare.

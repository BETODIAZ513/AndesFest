# Plan técnico
React y Hono sobre Cloudflare Workers. Mantener D1, R2, control de roles y revisión de productos.

- HU1. Canvas calcula luminosidad media y desviación en una muestra. POST /seller/assist recibe solo esas métricas para la foto. Workers AI sugiere factores limitados y Canvas genera un JPEG para /media solo tras aceptación.
- HU2. El mismo endpoint recibe el borrador y devuelve una propuesta de Granite o una corrección local de estilo. Límite por vendedor y tiempo de espera. No registrar prompts.
- HU3. GET /seller/forecast agrupa orders e items por vendedor en cuatro intervalos de siete días cerrados a medianoche de Perú. Promedio ponderado con pesos 1, 2, 3 y 4 del más antiguo al reciente. Validar exclusiones y semanas vacías.
- HU4. Consultas guiadas sobre GET /products/:id con stock vigente y acceso a /pedidos. Evitar inferir estados privados.
- Verificación. Vitest, Playwright con D1 aislada, capturas de interfaz, compilación y verificación de requisitos de Spec Kit. La ejecución remota se documenta por separado.

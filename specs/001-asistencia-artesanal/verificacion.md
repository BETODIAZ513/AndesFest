# Guía de verificación

El commit e21930f contiene las historias, el plan y las tareas iniciales previas al código. Este registro cubre la ampliación de asistencia artesanal, no el desarrollo anterior de AndesFest.

## Reproducción en PowerShell
Desde la raíz del repositorio con las dependencias instaladas:

```powershell
npm.cmd run test:types
npm.cmd test
npm.cmd run build
npm.cmd run test:e2e -- asistencia.spec.ts
```

Para ver el pronóstico numérico se puede ejecutar el siguiente escenario aislado. Playwright crea una base local temporal por ejecución.

```powershell
$env:ANDESFEST_SALES_SAMPLE='1'
npm.cmd run test:e2e -- asistencia.spec.ts
Remove-Item Env:ANDESFEST_SALES_SAMPLE
```

Los cuatro pedidos de ejemplo tienen 4, 6, 8 y 10 unidades respectivamente. La estimación de siete días es (4×1 + 6×2 + 8×3 + 10×4) / 10 = 8 unidades. Es una prueba de cálculo, no una medida de precisión predictiva. No considera estacionalidad ni cambios de precio.

## Workers AI

Con Wrangler autenticado, activar ANDESFEST_AI=1 en el entorno de la terminal antes de iniciar npm run dev o el escenario de Playwright. Esto habilita inferencia remota y puede consumir cuota. Para volver al modo local quitar esa variable y reiniciar. El entorno web declara su propio enlace AI.

La acción de descripción envía el borrador a Granite. El ajuste de portada envía solo media y desviación de luminosidad. Una propuesta válida muestra Workers AI. Si el servicio falla o falta, se muestra Corrección básica o Ajuste automático. No se corrige desenfoque. Las propuestas requieren revisión humana.

## Trazabilidad
- HU1 y HU2. tests/integration/asistencia.test.ts cubre los permisos, los límites de entrada y la respuesta simulada del adaptador. tests/e2e/asistencia.spec.ts cubre el editor, la comparación y la aceptación de una copia local.
- HU3. Los casos de D1 verifican el aislamiento por vendedor y el estado pagado. tests/e2e/ventas-ejemplo.sql solo se carga si se solicita el ejemplo.
- HU4. La ficha consulta el catálogo público al elegir una pregunta y enlaza a los pedidos protegidos. La interfaz no es un chat abierto.


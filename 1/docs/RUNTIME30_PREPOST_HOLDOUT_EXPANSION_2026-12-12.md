# RUNTIME-30 — ampliación de evaluación neuronal independiente

Fecha: 2026-12-12  
Repositorio: `Methos48/desarrollo` · rama `main` · carpeta `1/`

## Problema comprobado

El ciclo completo de 170 fuentes comparó el checkpoint de inicialización con el entrenado sobre 6.000 puntos de código del holdout independiente (200 por idioma en el caso equilibrado), aunque el muestreo del holdout completo ya permitía hasta 24.000. La causa era un límite adicional y una división silenciosa entre cuatro en `resolveRuntime30NeuralPrePostHoldoutBudget`.

Esto reducía la evidencia usada para aceptar o rechazar una mejora, sin ahorrar trabajo de entrenamiento ni aumentar la calidad del modelo.

## Cambio aplicado

- El presupuesto máximo de comparación pre/post sube de 6.000 a 24.000 puntos de código.
- El resolver deja de dividir el holdout disponible entre cuatro: utiliza todo el presupuesto disponible hasta 24.000.
- La selección de muestras sigue equilibrada por idioma y fuente mediante `capRuntime30NeuralTrainingDocuments`.
- Antes y después usan exactamente los mismos documentos de holdout y la misma intersección del vocabulario de salida.
- El holdout completo continúa excluido de vocabulario de entrenamiento, gradientes, selección de época y actualización de parámetros.
- Se conservan el control de fuga entre fuentes, la comprobación por idioma, y la puerta de cero regresiones.

## Alcance de la afirmación

Esta modificación mejora la amplitud de la evaluación independiente de predicción del siguiente punto de código. No cambia los pesos del modelo, no incorpora nuevas fuentes y no demuestra comprensión semántica, sintáctica o pragmática. El cambio de parámetros y el aprendizaje aceptado solo se informarán después de una ejecución de entrenamiento válida con evidencia pre/post.

## Pruebas

Se actualizan las regresiones para exigir 24.000 puntos cuando estén disponibles, respetar presupuestos menores y conservar el rechazo de presupuestos inválidos. La integración exige que la comparación real no exceda el nuevo máximo. El resultado del workflow posterior a este commit se añadirá cuando esté disponible; hasta entonces, esta corrección está implementada y pendiente de validación CI.

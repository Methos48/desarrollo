# RUNTIME-30 — selección comparable de tasa neuronal

Fecha: 2026-12-12  
Ámbito: `Methos48/desarrollo`, rama `main`, carpeta `1/`

## Motivo y defecto detectado

La tasa de reconstrucción conservadora es 0,00125. Un ensayo previo con 0,001875 mostró una NLL interna agregada inferior, pero fue rechazado porque Top-1 retrocedió en griego.

La inspección posterior detectó una comparación no equivalente: el modelo base había seleccionado su mejor checkpoint tras **1 época**, mientras que el candidato alternativo se entrenó con las **3 épocas solicitadas**. Por tanto, la diferencia observada mezclaba dos variables (tasa y número de actualizaciones). El candidato ya había sido rechazado; no se promovió su checkpoint ni se contabilizó como aprendizaje aceptado.

## Corrección implementada

El candidato de tasa 1,5× (0,001875) se entrena ahora durante exactamente `selectedEpoch`, el número de épocas elegido por el modelo de tasa base en el holdout interno. El informe de selección registra explícitamente:

- `baselineEpochs`: épocas del checkpoint de tasa base seleccionado.
- `candidateEpochs`: épocas reales del candidato alternativo.
- `epochs`: valor de compatibilidad, que debe coincidir con ambos.

El ciclo aborta si el candidato no alcanza exactamente ese número de épocas o no registra cambios numéricos de parámetros.

La selección conserva todos los controles existentes:

- Métricas completas para los 30 idiomas.
- Ninguna regresión por idioma en NLL ni Top-1.
- Mejora macro NLL mínima de 0,01.
- Checkpoint candidato con cambios de parámetros verificables.
- Igual semilla, vocabulario, fuentes autorizadas y partición de entrenamiento.
- El holdout independiente de obras completas no participa en la selección de tasa ni de época.

Si el ensayo no supera todas las condiciones, se conserva la tasa 0,00125. La evaluación de obra completa sigue siendo la puerta final de aceptación.

## Pruebas

La regresión de `train-approved-literature-runtime30.test.mjs` exige que `baselineEpochs`, `candidateEpochs` y `epochs` sean exactamente iguales al `selectedEpoch` emitido por la selección interna. Esto impide volver a comparar modelos con distinto número de actualizaciones.

## Límites

La comparación mide predicción del siguiente punto de código sobre texto de validación interno. Incluso si un candidato se selecciona y mejora el holdout independiente, esto no demuestra comprensión semántica, pragmática ni cultural. La tasa alternativa no se acepta por mejorar solo la media: cualquier regresión por idioma la descarta.

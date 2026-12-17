# RUNTIME-30: selección de épocas neuronales — 11 de diciembre de 2026

## Motivo

La reconstrucción completa anterior incorporó las 126 obras permitidas, pero la pérdida neuronal independiente empeoró frente al checkpoint de referencia. El ajuste de tasa por sí solo no corrigió esa regresión. Además, la pasada adicional de calibración de adaptadores fue revertida en los 30 idiomas, por lo que consumió cómputo sin dejar cambios seleccionados.

## Cambio de entrenamiento

- El motor permite repetir parámetros sobre el mismo conjunto completo de IDs de fuente únicamente mediante la opción explícita allowAuthorizedReplayForFullParameterTraining.
- La repetición exige un checkpoint previo, alcance all-parameters, igualdad exacta del conjunto de fuentes y el mismo hash de manifiesto. No acepta fuentes añadidas, manifiestos distintos ni mezcla con calibración de adaptadores.
- Una repetición por época no vuelve a sumar los mismos ejemplos al ledger; sí incrementa el contador de épocas y añade la pérdida de esa época al historial.
- Las reconstrucciones completas entrenan una época por llamada. Después de cada época se calcula NLL macro y Top-1 sobre los bloques internos reservados de las mismas obras. Se conserva el checkpoint con menor NLL; Top-1 solo resuelve empates exactos de NLL.
- La pasada posterior de replay exclusivo de adaptadores se omite en reconstrucciones completas. Sigue existiendo la ruta de adaptadores para actualizaciones incrementales con fuentes nuevas.
- El holdout de 30 obras completas continúa separado, con cero solapamiento, y solo participa en la comparación final pre/post y en la puerta de aceptación.

## Límites

La validación interna comparte identidad de obra con las obras de entrenamiento, aunque sus bloques están reservados a gradiente. No equivale a evaluación independiente ni a gold humano. La selección de épocas es una medida para reducir sobreajuste, no una garantía de mejora. No se modifica la allowlist de 156 fuentes ni la política de derechos; no se incorporan ni conservan textos fuente en los artefactos de producto.

## Criterio de aceptación

El checkpoint seleccionado solo puede sustituir al anterior si la evaluación de obras completas cubre los 30 idiomas y supera las puertas de no regresión existentes. La persistencia cifrada y la comprobación final de ausencia de texto plano deben completarse. De lo contrario, se mantiene el checkpoint anterior.

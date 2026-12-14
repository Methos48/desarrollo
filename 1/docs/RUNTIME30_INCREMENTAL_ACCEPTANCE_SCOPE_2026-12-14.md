# RUNTIME-30 — Alcance de aceptación por idioma en ciclos incrementales

Fecha: 2026-12-14. Rama: `main`.

## Problema detectado

La puerta `assertRuntime30PrePostNonRegression` exigía que cada uno de los 30 idiomas mostrara una mejora estricta en cada ciclo. Eso contradice el entrenamiento incremental: una expansión puede incorporar obras nuevas únicamente para unos pocos idiomas y reutilizar sin cambios los 26 o más adaptadores restantes. Exigir que estos últimos mejoren sin recibir entrenamiento no es una condición válida de aprendizaje y puede bloquear mejoras genuinas.

## Política corregida

- Los 30 idiomas deben aparecer en cada comparación independiente, con partición de obras completas, vocabulario común para NLL neuronal y cero solapamiento de fuentes.
- Toda métrica independiente sigue obligada a mostrar **cero regresiones** en los 30 idiomas. La cobertura completa no se reduce.
- La aceptación positiva se calcula desde `summarizeRuntime30AcceptedLearning`, que atribuye cambios numéricos por idioma y exige mejora en las métricas del motor neuronal o estadístico correspondiente, además de la diversidad mínima de fuentes.
- Cada idioma cuyos parámetros neuronales o estadísticos cambien debe superar su propia comparación independiente en ese motor. Una ganancia en un idioma sin cambios no puede compensar un idioma actualizado que no mejora.
- Los idiomas sin parámetros actualizados pueden permanecer idénticos; no se cuentan como nuevos aprendizajes de ese ciclo.
- El motor especialista continúa sujeto a sus controles de no regresión y procedencia. Su cobertura distribucional auto-supervisada no se cuenta como corrección lingüística ni comprensión; sigue sin aceptación Gold independiente.
- Si solo cambia el especialista, o si ningún idioma neuronal/estadístico modificado obtiene una mejora independiente, el ciclo se rechaza. También se rechaza cualquier regresión, falta de datos, fuga, parámetro sin trazabilidad o diversidad insuficiente.

## Pruebas añadidas

La suite cubre: actualización de un único idioma con otros 29 inalterados; mejora irrelevante en otro idioma que no puede ocultar la falta de ganancia del idioma modificado; actualización neuronal sin mejora independiente; métricas incompletas; regresiones; falta de diversidad; reutilización legítima del especialista y detección de falsos cambios.

Esta modificación permite aceptación incremental honesta sin relajar la evaluación global ni atribuir comprensión a contadores distribucionales.

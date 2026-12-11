# RUNTIME-30 — ciclo 551: entrenamiento ejecutado, rechazo del candidato y corrección del transporte de deltas

Fecha: 2026-12-11  
Repositorio: `Methos48/desarrollo`, rama `main`  
Ejecución: [RUNTIME-30 authorized corpus training #551](https://github.com/Methos48/desarrollo/actions/runs/48838501265)

## Resultado

El ciclo #551 **sí ejecutó entrenamiento de los tres motores**, completó las comprobaciones runtime de las 30 lenguas y calculó deltas numéricos. El ciclo terminó en fallo antes de las puertas finales de aceptación porque el wrapper de entrenamiento cifrado omitió del objeto de salida los tres campos `statisticalParameterDelta`, `neuralParameterDelta` y `specialistParameterDelta`.

La medición interna se había completado y emitido correctamente; el control privado recibió esos campos como ausentes y lanzó `ENGINE_PARAMETER_DELTA_MISSING`. No se debe interpretar este fallo como ausencia de actualización de parámetros. Tampoco se debe interpretar la actualización como mejora aceptada: no hubo comparación pre/post válida ni checkpoint promovido.

## Resultados observados del entrenamiento

- 160/162 fuentes fueron adquiridas y validadas; se mantuvo cobertura de adquisición para las 30 lenguas.
- 30 obras completas, una por idioma base, quedaron fuera de los tres motores y reservadas para evaluación independiente.
- 130 fuentes integraron la partición de entrenamiento, idéntica para estadístico, neuronal y especialista.
- El motor estadístico procesó 1.560 registros de entrenamiento.
- El motor neuronal seleccionó 601.700 puntos de código del presupuesto interno de 900.000 y procesó 600.140 ejemplos, con 16 dimensiones, vocabulario de 4.868 unidades, 256 negativos por objetivo y tres épocas. La pérdida de entrenamiento final fue 3,0086; la evaluación interna separada por bloques dio NLL 4,3440 y Top-1 0,1777. Esta evaluación interna no es el holdout independiente.
- El motor especialista completó nueve capas para 30 lenguas sobre 1.560 documentos.

### Deltas numéricos medidos antes del fallo del wrapper

| Motor | Parámetros comparados | Parámetros modificados |
|---|---:|---:|
| Estadístico | 226.934 | 226.934 |
| Neuronal | 161.252 | 161.172 |
| Especialista | 204.363 | 204.363 |

El ledger estadístico cubrió 30 filas de idioma; los ledgers neuronal y especialista también emitieron filas para las 30 lenguas. Esos datos quedaron observados en el evento privado `runtime30-parameter-delta-measured`. La puerta no los recibió porque la capa de salida los había omitido.

## Evaluación independiente observada

- El clasificador estadístico evaluó 30/30 obras reservadas: Top-1 29/30 (96,67%) y Top-3 30/30. La única confusión Top-1 fue noruego identificado como danés.
- El motor neuronal evaluó 30/30 idiomas y 24.000 puntos de código independientes, sin solapamiento entre fuentes de entrenamiento y evaluación. Se observaron las métricas por idioma; las dificultades más visibles en este diagnóstico fueron chino, japonés y coreano, con menor cobertura de vocabulario y NLL más alto que los idiomas latinos.
- **No hubo baseline pre/post comparable.** El checkpoint anterior fue invalidado porque contenía nueve versiones de fuente que ya no estaban en la partición de entrenamiento actual. Su procedencia o conjunto de derechos no podía reutilizarse como línea base. Mantener fuera ese checkpoint fue deliberado y correcto; no se debe cambiar ese control para hacer pasar la ejecución.

Los números anteriores son diagnósticos de la ejecución, no resultados de una mejora pre/post y no autorizan la promoción del candidato.

## Corrección técnica aplicada

- [`1cbf06d`](https://github.com/Methos48/desarrollo/commit/1cbf06dc4c8baff36a0e39c58502f037b29ed082): el wrapper cifrado devuelve ahora los tres ledgers de deltas sin modificarlos.
- [`cbef4d3`](https://github.com/Methos48/desarrollo/commit/cbef4d3141af5693f5980561d1c792622a7f1bed): prueba de regresión para verificar que los tres deltas sobreviven a la capa de cifrado.
- [`2477813`](https://github.com/Methos48/desarrollo/commit/2477813cc7ca81214686adec15e3a3ab95f44c8e): mantiene explícita la relación entre el transporte de deltas y la puerta de aceptación y activa la reconstrucción completa en el flujo siguiente.

La prueba del wrapper compara cada objeto devuelto con el ledger producido por el entrenador. No modifica el significado de `changedParameterCount`, no reduce la cobertura de idioma y no altera la puerta de regresión.

## Siguiente validación

La ejecución [#556](https://github.com/Methos48/desarrollo/actions/runs/48841526962) quedó en cola con reconstrucción completa de hasta 120.000 puntos por idioma. La ejecución #554 fue disparada antes de que el transporte de deltas estuviera reparado y no debe considerarse validación de este arreglo.

El candidato solo será aceptado cuando:
1. los tres ledgers numéricos completos lleguen al control privado;
2. el baseline pre/post sea comparable y lícito en las 30 lenguas;
3. haya cero regresiones por lengua en cada métrica exigida y al menos una mejora métrica por lengua;
4. se verifique la persistencia cifrada y que no existan archivos de entrenamiento en el repositorio ni artefactos públicos.

No se guardó texto fuente ni se promovió un checkpoint con el fallo de #551.

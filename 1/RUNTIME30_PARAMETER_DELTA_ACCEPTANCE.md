# RUNTIME-30: aceptación por delta real de parámetros

Fecha: 11 de diciembre de 2026

## Motivo

El control anterior podía inferir aprendizaje de cantidades de ejemplos retenidos, registros estadísticos o documentos procesados. Esos contadores describen exposición a datos, no prueban que el estado del modelo haya cambiado. Un adaptador también podía entrenarse y luego ser revertido durante la selección de calidad.

## Regla nueva

Un motor solo puede marcarse como aprendizaje nuevo aplicado cuando el checkpoint final contiene al menos un parámetro numérico diferente respecto del baseline compatible, o cuando el motor neuronal acredita un snapshot numérico inmediatamente antes y después de SGD para un entrenamiento inicial o una reconstrucción incompatible.

- **Neuronal:** compara exactamente los escalares de embeddings, languageEmbeddings, positionEmbeddings, outputWeights y outputBias. Cuando el baseline es compatible, se compara el checkpoint final después de los rollbacks. El resumen incluye cambios por adaptador/idioma. Si no existe baseline compatible, usa el snapshot pre/post-SGD generado dentro del motor.
- **Estadístico:** compara las frecuencias de n-gramas Unicode identificadas por SHA-256, por idioma y orden. No usa recordCount, número de documentos ni metadatos de procedencia como sustitutos de parámetros.
- **Especialista:** compara occurrences, documentSupport y sourceSupport de cada feature con clave SHA-256, en cada una de las nueve capas y los 30 idiomas. Los conteos de documentos procesados no se usan como prueba de cambio.

La evaluación independiente completa por obra sigue siendo obligatoria. Un idioma solo se contabiliza como mejora aceptada cuando hay cambio real de parámetros y mejora al menos una métrica independiente sin empeorar la métrica pareada. Los cambios de features del especialista se informan, pero no se presentan como mejora lingüística aceptada mientras no exista evaluación independiente especializada/gold.

## Límites de interpretación

Los parámetros modificados demuestran que el checkpoint aprendió/actualizó su estado numérico; por sí solos no prueban competencia lingüística. La clasificación de mejora aceptada continúa dependiendo de los deltas por idioma de los holdouts independientes. Se mantienen las barreras de no-regresión, separación de fuentes, procedencia/licencia y almacenamiento privado.

## Ciclo de referencia previo a esta corrección

El ciclo exitoso del 11-12-2026 registró 156 fuentes validadas en los 30 idiomas. Solo ejecutó el motor neuronal; los motores estadístico y especialista reutilizaron checkpoints. En el holdout neuronal independiente, NLL macro pasó de 4,14381 a 4,10416 (6 idiomas mejoraron, 0 empeoraron) y Top-1 de 15,0758 % a 15,8544 % (5 mejoraron, 0 empeoraron). Esas métricas demuestran mejoras observadas, pero el log previo todavía no incluía un recuento numérico exacto de escalares modificados. Este documento no atribuye retroactivamente un número de parámetros a ese ciclo.

## Estado de validación de esta modificación

La implementación y sus pruebas se incorporan en main. El resultado de compilación, las pruebas de CI y el siguiente ciclo de entrenamiento se anotarán después de que GitHub Actions los ejecute. No se declara éxito de esta corrección antes de esos resultados.


## Endurecimiento del snapshot pre/post-SGD — 2026-12-11

El fallback de medición cuando no existe un checkpoint neuronal compatible ahora valida la consistencia interna completa del snapshot antes de usarlo como evidencia:

- los cinco tensores deben aparecer exactamente una vez, con nombres y dimensiones válidos;
- los 30 tags deben ser únicos y estar representados exactamente una vez;
- los contadores, normas y magnitudes deben ser finitos, no negativos y coherentes con la existencia de cambios reales;
- los totales de parámetros/cambios deben coincidir con la suma de los tensores;
- las 30 filas por idioma deben reconciliar exactamente con el tensor languageEmbeddings.

Un snapshot duplicado, incompleto, con sumas discordantes o con contadores positivos pero deltas numéricos nulos se clasifica como unverifiable; no puede satisfacer la puerta de aprendizaje. Se añadieron pruebas negativas específicas para estas manipulaciones. Commits: 265cc763626c462bd6c0a23482e1e849eec68910 (validador), f7d30851b445090343fe7260cf9a718b8a463307 (pruebas). La validación CI y el ciclo de reentrenamiento disparado por el marcador deben confirmarse antes de aceptar el resultado.

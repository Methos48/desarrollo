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

## Replay adaptador a escala 0,5: resultado rechazado — 2026-12-11

La ejecución privada [#48747843783](https://github.com/Methos48/desarrollo/actions/runs/48747843783) auditó y adquirió las 156 entradas de la allowlist exacta, cubriendo los 30 idiomas. Reservó 30 obras completas para evaluación independiente y usó 126 fuentes/obras para entrenamiento; la comprobación de solapamiento del holdout fue **0**. No incorporó fuentes nuevas al registro.

El motor neuronal sí ejecutó replay de los 126 trabajos aprobados, con 1,531,631 puntos de código muestreados, tres épocas adicionales y tasa efectiva 0.001 (tasa base 0,02 × decaimiento × escala 0,5). Los tensores compartidos quedaron congelados. El entrenamiento acumulado indicó 375,256 ejemplos, pero este número no se considera evidencia de aprendizaje.

La selección interna usó los bloques intercalados de las mismas obras de entrenamiento; por tanto, la siguiente tabla es **diagnóstico de calibración interna, no evaluación independiente ni mejora aceptada**. La política permaneció en NLL mejorado al menos 0,05 y Top-1 mejorado al menos 0,01, más dos fuentes de entrenamiento distintas por idioma. Ninguno de los 30 adaptadores pasó ambos umbrales; 29 se revirtieron por métricas y turco por diversidad insuficiente (solo una fuente después del holdout).

| Idioma | NLL base interno | NLL candidato | Mejora NLL | Top-1 base | Top-1 candidato | Cambio Top-1 (pp) | Fuentes de entrenamiento | Decisión |
|---|---:|---:|---:|---:|---:|---:|---:|---|
| ar | 4.24917 | 4.24183 | +0.00734 | 15.343% | 16.299% | +0.955 | 3 | rolled-back |
| bn | 4.19995 | 4.25687 | -0.05692 | 11.296% | 14.031% | +2.735 | 3 | rolled-back |
| cs | 4.11900 | 4.12953 | -0.01052 | 15.426% | 15.188% | -0.238 | 2 | rolled-back |
| da | 3.95027 | 4.25426 | -0.30398 | 18.296% | 17.277% | -1.020 | 5 | rolled-back |
| de | 3.82647 | 3.84858 | -0.02211 | 18.280% | 18.040% | -0.241 | 6 | rolled-back |
| el | 4.57957 | 4.67695 | -0.09737 | 13.824% | 14.602% | +0.778 | 4 | rolled-back |
| en | 3.74812 | 3.60086 | +0.14726 | 19.620% | 19.865% | +0.245 | 14 | rolled-back |
| es | 3.58981 | 3.61892 | -0.02912 | 17.601% | 17.842% | +0.241 | 7 | rolled-back |
| fa | 4.05624 | 3.93931 | +0.11694 | 17.731% | 16.716% | -1.015 | 3 | rolled-back |
| fr | 3.93544 | 3.97076 | -0.03531 | 16.597% | 16.536% | -0.060 | 6 | rolled-back |
| he | 3.49983 | 3.49864 | +0.00119 | 17.552% | 17.493% | -0.060 | 3 | rolled-back |
| hi | 3.91533 | 3.94987 | -0.03454 | 18.627% | 18.328% | -0.299 | 3 | rolled-back |
| id | 3.22918 | 3.19211 | +0.03707 | 18.582% | 19.238% | +0.655 | 2 | rolled-back |
| it | 4.14031 | 3.96120 | +0.17911 | 16.038% | 15.919% | -0.120 | 4 | rolled-back |
| ja | 5.74893 | 5.74484 | +0.00409 | 2.460% | 2.400% | -0.060 | 5 | rolled-back |
| ko | 6.63945 | 5.81433 | +0.82512 | 19.689% | 18.432% | -1.257 | 4 | rolled-back |
| nl | 3.77774 | 3.78451 | -0.00677 | 18.448% | 18.030% | -0.418 | 3 | rolled-back |
| no | 3.82855 | 3.85930 | -0.03074 | 18.090% | 18.030% | -0.060 | 3 | rolled-back |
| pl | 4.11626 | 4.01631 | +0.09994 | 13.134% | 12.836% | -0.299 | 3 | rolled-back |
| pt | 3.79899 | 3.79599 | +0.00300 | 16.456% | 16.395% | -0.060 | 7 | rolled-back |
| ro | 4.35975 | 4.32754 | +0.03220 | 16.955% | 16.896% | -0.060 | 3 | rolled-back |
| ru | 4.02247 | 4.01942 | +0.00306 | 13.433% | 13.910% | +0.478 | 3 | rolled-back |
| sv | 3.81488 | 3.84595 | -0.03107 | 16.717% | 16.055% | -0.661 | 6 | rolled-back |
| ta | 3.82632 | 3.92770 | -0.10138 | 14.448% | 15.045% | +0.597 | 3 | rolled-back |
| th | 4.00247 | 3.98695 | +0.01552 | 4.358% | 4.358% | +0.000 | 3 | rolled-back |
| tr | 4.12823 | 4.07151 | +0.05672 | 13.547% | 13.904% | +0.357 | 1 | rolled-back-insufficient-source-diversity |
| uk | 4.35822 | 4.38379 | -0.02557 | 12.903% | 12.724% | -0.179 | 3 | rolled-back |
| ur | 3.62904 | 3.71957 | -0.09053 | 20.370% | 20.968% | +0.597 | 3 | rolled-back |
| vi | 4.43768 | 4.20693 | +0.23075 | 21.326% | 19.235% | -2.091 | 3 | rolled-back |
| zh | 6.64278 | 6.53810 | +0.10468 | 8.827% | 9.069% | +0.242 | 8 | rolled-back |

Después de los rollbacks, los deltas exactos del checkpoint final fueron: neuronal **0/66349**, estadístico **0/228078**, especialista **0/204384**. Los tres resultaron sin cambios; la guarda ENGINE_PARAMETER_DELTA_MISSING rechazó correctamente el ciclo y no se persistió checkpoint de entrenamiento nuevo. La evaluación independiente posterior al rollback cubrió 30 idiomas, 50,606 puntos de código y 0 solapamientos; sus medias post-baseline fueron NLL **4.16687** y Top-1 **15.862%**. Como no sobrevivió ningún cambio de parámetro, estas son métricas post-baseline descriptivas, no un antes/después atribuible al replay.

La siguiente prueba cambia solo la tasa adaptadora de 0,5 a **1,0** (tasa efectiva estimada 0,001538, manteniendo la tasa base del checkpoint). No se relaja ningún umbral, no se descongela ningún tensor compartido y el holdout completo por obra sigue reservado para la decisión final. El checkpoint anterior permanece intacto hasta que una nueva ejecución demuestre cambios reales y ausencia de regresiones.

## Guardia de integridad del progreso agregado — 2026-12-14

Se corrigió el generador del resumen para que no confíe en los contadores agregados de `learningAcceptanceSummary` como fuente de verdad. Antes de mostrar un idioma como mejora aceptada, el generador vuelve a reconciliar, por idioma:

- un delta numérico positivo de parámetros neuronales o estadísticos;
- evaluación pre/post independiente marcada como comparable;
- métricas pareadas completas, sin regresión en la métrica acompañante y con mejora estricta en al menos una;
- coincidencia exacta entre los idiomas aceptados derivados de la evidencia y la lista declarada por el entrenador.

Los cambios del motor especialista (frecuencias/soporte de rasgos distribucionales) no se convierten en idiomas aceptados por esta vía mientras no exista una evaluación independiente de corrección lingüística. Si el agregado declara idiomas que no se pueden reconstruir desde los deltas y las métricas, la generación del informe falla en vez de publicar un porcentaje inflado.

Prueba de regresión añadida en `tests/runtime30-training-summary.test.mjs`: declara falsamente 30/30 idiomas aceptados con cambios solo en el motor especialista y deltas neuronal/estadístico nulos; el generador debe rechazar el informe.

Commits:
- `9f81e11ebec0b851c095402e8f4fe582cad6f5f7`: guardia de aceptación derivada de evidencia en el generador.
- `84f01b6e2ac8c2cd95635f6a135dd1cfd2f19c8a`: prueba que rechaza progreso agregado falsificado.

Verificación al registrar esta nota:
- Build de RUNTIME-30: completado correctamente en los cuatro trabajos de CI observados.
- Suites de pruebas: todavía en ejecución; no se declara CI completo hasta su conclusión.
- Reentrenamiento integral: disparado mediante el marcador `RUNTIME30-FULL-RETRAIN-120K`; la ejecución debe demostrar reconstrucción de los tres motores, cambios numéricos y no-regresión antes de aceptar cualquier idioma.
- Fuentes nuevas adquiridas en esta modificación: 0. El reentrenamiento utiliza únicamente las fuentes ya aprobadas; no se atribuye aprendizaje a la adquisición, al número de ejemplos ni a la escritura del informe.
- Aprendizaje lingüístico aceptado por esta modificación: 0/30 hasta que finalice la evaluación independiente.

## Endurecimiento de aceptación por evaluación independiente y diversidad de fuentes — 2026-12-14

La aceptación por idioma ya no se infiere de la mera existencia de deltas y filas de métricas:

- **Neuronal:** exige estado `comparable`, cobertura de 30/30, 30 filas por idioma y exactamente el mismo vocabulario de salida compartido para baseline y candidato. La evaluación con vocabularios específicos de cada checkpoint se clasifica como no comparable y no puede aceptar mejoras.
- **Estadístico:** exige estado `comparable`, cobertura de 30/30, 30 filas por idioma y la misma reserva de obras completas antes/después.
- **Diversidad:** el idioma solo puede aceptarse si cuenta con al menos dos obras de entrenamiento distintas, conforme a `RUNTIME30_MINIMUM_DISTINCT_TRAINING_SOURCES_PER_LANGUAGE`. Versiones, fragmentos y muestras de una misma obra no incrementan ese número.
- **Fuente única de verdad:** `summarizeRuntime30AcceptedLearning` deriva los idiomas aceptados con esos requisitos; el generador del informe reconstruye la decisión de nuevo y rechaza los totales/listas agregados si no coinciden. Cuando no existe ninguna comparación independiente elegible, el campo `evaluationScope` indica `no-comparable-independent-holdout` en lugar de afirmar falsamente que hubo una evaluación independiente comparable.
- **Motor especialista:** los cambios de rasgos distribucionales continúan sin aceptación lingüística hasta disponer de evaluación independiente de corrección especialista.

Pruebas de regresión añadidas:
- métricas sin estado/evidencia de holdout independiente;
- vocabulario neuronal distinto entre checkpoints;
- cobertura de idiomas parcial;
- diversidad de una sola obra;
- informe que intenta contar cambios del especialista o porcentajes agregados sin evidencia.

Commits de implementación y pruebas:
- `5abac6fa38408b4259f938629a6514dfcd549c70`: puerta de evaluación independiente comparable.
- `68bcee48dcc1c988db986e2639915910fe5518a3`: traslado de la diversidad de fuentes al cálculo de aceptación.
- `c5ed6989098c164137eb155ee58ed9e6a211a089` y `ffdc7f6d9718b55c0aea17170573450837effb13`: pruebas para holdout no comparable, cobertura parcial y diversidad insuficiente.
- `785411861ef16c58f83fc21c4c2b35558aa47106` y `ef9b19cf344f318ce35d541747562723d7c0f669`: validación duplicada en el generador del informe y pruebas contra agregados falsos.
- `dac46f809c3ec8ec9c63c6d78eb85c70af9da8de`: sincronización con la regla común de diversidad, estado explícito cuando no hay comparación elegible y activación de reconstrucción completa después de retirar la ejecución obsoleta.

Estado al registrar esta nota:
- Auditoría de la allowlist: aprobada.
- Compilación: completada en el ciclo anterior de verificación y de nuevo ejecutada en el ciclo actual.
- Pruebas del ciclo actual: en ejecución; todavía no se declara CI final.
- Reentrenamiento integral de los tres motores: iniciado en GitHub Actions; adquisición/entrenamiento aún no acreditados al guardar esta nota.
- Aprendizaje lingüístico nuevo aceptado en este ciclo: **0/30** hasta que exista un checkpoint final y una comparación independiente válida.



## Mínimo de contribución por obra para contar diversidad — 2026-12-14

Se endureció la regla de diversidad: una obra solo cuenta como fuente de entrenamiento independiente cuando aporta al menos **1.000 puntos de código** a la partición de entrenamiento después de reservar el holdout. Un fragmento breve, una muestra de 16 caracteres o una versión duplicada no pueden satisfacer el mínimo de dos obras por idioma.

La función común `countRuntime30TrainingSourcesPerLanguage` ahora exige evidencia numérica por obra, cuenta cada `sourceId` una sola vez y solo suma las obras que alcanzan el mínimo. La validación estricta se ejecuta antes de entrenar y se transmite al resumen de aceptación. Se añadieron pruebas para muestras de 16 y 999 puntos, el límite inclusivo de 1.000, versiones duplicadas y evidencia ausente/inválida.

Esta regla no añade ni elimina derechos de ninguna obra ni rebaja filtros de idioma, PII, calidad, licencias o holdout. Puede reducir el número de idiomas aceptables en un ciclo; ese rechazo indica falta de diversidad sustancial y exige adquirir obras válidas adicionales, no bajar el umbral.


## Separación entre fuentes con datos y obras sustanciales — 2026-12-14

La adquisición puede conservar obras con menos de 1.000 puntos de código para el análisis y el entrenamiento, pero esas obras no pueden satisfacer la diversidad mínima. Para evitar confundir ambos totales, el resultado separa:
- `trainingSourceCount`: número de obras que aportaron algún texto a la partición de entrenamiento.
- `trainingSourceDiversityCount`: número de obras que aportaron al menos 1.000 puntos de código y cuentan para el mínimo de diversidad.

El total por idioma de `trainingSourcesPerLanguage` debe coincidir exactamente con `trainingSourceDiversityCount`, y nunca puede superar `trainingSourceCount`. La diferencia queda visible en el resumen para conservar información de los datos pequeños sin usarlos como prueba de diversidad.

## Reconstrucción con la puerta de diversidad sustancial — 2026-12-14

La reconstrucción anterior se inició antes de que el criterio de 1.000 puntos por obra y la separación de los dos contadores estuvieran presentes. No se reutilizará como resultado aceptado. El siguiente ciclo debe arrancar desde el HEAD actual, reconstruir los tres motores y reportar por separado:
- obras que aportaron cualquier texto a la partición de entrenamiento;
- obras que alcanzaron el mínimo de 1.000 puntos y cuentan para diversidad;
- obras completas reservadas para holdout, sin solapamiento.

El workflow se dispara con `RUNTIME30-UNBLOCK-STALE-RUN RUNTIME30-FULL-RETRAIN-120K` para cancelar la ejecución obsoleta y reconstruir los tres motores desde las fuentes autorizadas. Las puertas de derechos, diversidad, deltas de parámetros, evaluación pre/post y persistencia cifrada permanecen obligatorias.



## Ajuste de perfil estadístico en el holdout completo — 2026-12-14

Para evitar que un Top-1/Top-3 que ya está en techo oculte cambios de ajuste por idioma, la evaluación estadística independiente también registra:

- expectedLanguageScore: log-verosimilitud de la obra retenida bajo el perfil de su idioma correcto.
- expectedLanguageScoreGap: log-verosimilitud del perfil correcto menos la del mejor perfil competidor.

La aceptación estadística por idioma requiere un delta real de parámetros, al menos dos obras sustanciales de entrenamiento distintas, cobertura comparable de las mismas 30 obras reservadas, cero regresión en Top-1/Top-3, cero regresión en ambos valores objetivo y mejora estricta en al menos uno de los dos valores objetivo. La puerta global vuelve a verificar la ausencia de retrocesos en los 30 idiomas, incluidos los que no recibieron parámetros nuevos. La mejora de un idioma no compensa la regresión de otro.

Estas puntuaciones son log-verosimilitudes ortográficas no calibradas. Sirven para medir si una obra retenida se ajusta mejor al perfil lingüístico esperado frente a perfiles alternativos; no son probabilidades, etiquetas de comprensión ni validación Gold semántica. El informe muestra los valores antes/después y sus deltas por idioma.

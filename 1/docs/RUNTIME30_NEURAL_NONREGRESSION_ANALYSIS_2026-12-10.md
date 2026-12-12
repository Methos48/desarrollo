# Análisis de no regresión neuronal — RUNTIME-30
**Fecha:** 2026-12-10  
**Rama:** `main`  
**Ejecución evaluada:** [authorized training #48540864225](https://github.com/Methos48/desarrollo/actions/runs/48540864225)  
**Verificación técnica del candidato:** [RUNTIME-30 verification #48540864325](https://github.com/Methos48/desarrollo/actions/runs/48540864325)

## Resultado y decisión

El ciclo adquirió y validó **156/156 fuentes**. La partición conservó **126 obras de entrenamiento y 30 obras completas de holdout independiente**, una por idioma base, sin fuga. Los tres motores se ejecutaron. Sin embargo, el checkpoint neuronal candidato fue **rechazado** por la puerta final de no regresión y no reemplazó el checkpoint aceptado anterior. Los artefactos de esa ejecución no se cuentan como persistencia durable.

No se cambió el umbral de aceptación ni se utilizó el holdout independiente para calibrar adaptadores.

## Métricas comparables de las 30 obras independientes

### Motor estadístico

| Métrica | Antes | Después | Cambio |
|---|---:|---:|---:|
| Top-1 | 96,6667 % | 96,6667 % | 0 pp |
| Top-3 | 100 % | 100 % | 0 pp |
| Margen medio top-1 | 1,79181557 | 2,18590213 | +0,39408657 |

El top-1 y top-3 se mantuvieron; el margen mejoró en 30/30 idiomas. Es una métrica de clasificación ortográfica entre perfiles, no una medida de comprensión.

### Motor neuronal

Comparación sobre la misma muestra independiente: **1.470 ejemplos, 30 idiomas, 1.500 puntos de código de entrada acotados**.

| Métrica | Antes | Después | Cambio |
|---|---:|---:|---:|
| NLL medio | 4,27112367 | 4,19128341 | -0,07984027 |
| Top-1 medio de siguiente punto de código | 14,7619 % | 16,0544 % | +1,2925 pp |

El promedio mejoró, pero hubo regresiones individuales:

- **NLL:** 15 idiomas mejoraron y 15 empeoraron. Regresiones: bengalí, alemán, griego, francés, hebreo, hindi, japonés, neerlandés, noruego, polaco, portugués, sueco, tailandés, turco y vietnamita.
- **Top-1:** 12 idiomas mejoraron, 9 empeoraron y 9 quedaron iguales. Regresiones: árabe, alemán, hebreo, japonés, noruego, portugués, tamil, tailandés y vietnamita.

La media favorable no compensa el daño por idioma. La puerta bloqueó correctamente el candidato.

## Qué reveló la calibración anterior

- Reconstrucción neuronal completa: 126 fuentes, 30 idiomas, 595.422 puntos de código, presupuesto 600.000, cuatro épocas.
- Calibración posterior de adaptadores: 126 fuentes, 595.422 puntos de código y 593.910 ejemplos.
- La selección de adaptadores sobre el holdout interno retuvo 11 idiomas y revirtió 19.
- Aun después de esa selección interna, la evaluación sobre obras completas independientes mostró las regresiones indicadas. Esto evidencia que el pase de reconstrucción con tensores compartidos nuevos seguía degradando generalización en varios idiomas.

## Corrección aplicada en `main`

La estrategia de entrenamiento neuronal se cambió para un checkpoint anterior compatible:

1. No se descarta el checkpoint neuronal aceptado solo porque se solicite reconstruir los motores estadístico y especialista.
2. Se detectan las versiones de fuente realmente nuevas respecto del ledger neuronal. Solo esas fuentes autorizadas alimentan el pase incremental.
3. Ese pase actualiza únicamente los adaptadores de idioma. Los embeddings compartidos, embeddings posicionales, pesos de salida y sesgos permanecen congelados.
4. La tasa de aprendizaje efectiva calculada para el estado del checkpoint se pasa realmente al entrenador; ya no queda reemplazada por un `0.02` fijo.
5. La selección/reversión por idioma usa exclusivamente fragmentos internos retenidos de las obras de entrenamiento. El código ya no selecciona adaptadores usando la evaluación de obras completas.
6. Las 30 obras completas independientes se usan después, una sola vez por ciclo, para comparar el candidato ya seleccionado contra el baseline. Cualquier regresión mantiene el candidato rechazado.

El motor estadístico y el especialista pueden reconstruirse desde el corpus autorizado mientras la red neuronal conserva su base compartida estable. Si no existe un checkpoint neuronal compatible, el primer entrenamiento sigue siendo un rebuild completo sujeto a la misma evaluación independiente.

## Límites y estado

- Este cambio reduce el riesgo de olvido catastrófico; **no garantiza** que la próxima actualización pase el holdout. La decisión depende de las métricas obtenidas en el próximo ciclo.
- El predictor neuronal sigue siendo de siguiente punto de código Unicode con ventana de contexto 8. No se presenta como comprensión semántica general.
- El especialista mantiene nueve capas, pero sus señales corpus-distribucionales y los diagnósticos de ejecución no son exactitud gold.
- Las 48 variantes regionales sin fuente exacta siguen fuera de la cobertura regional. La cobertura del idioma base no se transfiere a una variante.
- No se asigna porcentaje global de competencia lingüística.

**Regla de aceptación:** solo un candidato con cobertura comparable de 30/30 y sin regresiones por idioma podrá reemplazar el checkpoint aceptado anterior.
## Aclaración posterior: tasa base del checkpoint — 2026-12-10

La afirmación del punto 4 anterior queda sustituida por la corrección de reanudación del commit `2bccb35105f398cabaaac7084d5a2db6f5baed8e`: el orquestador debe pasar la **tasa base configurada que está guardada en el checkpoint** (`previousNeuralCheckpoint.learningRate`). El motor neuronal aplica internamente una sola vez la reducción por épocas anteriores y mantiene esa tasa base al serializar el nuevo checkpoint. La tasa reducida del ciclo se registra en telemetría, pero no se pasa como opción de configuración porque rompería la comparación estricta de compatibilidad y provocaría una segunda reducción.

La discrepancia se confirmó en el log del ciclo privado #399: el orquestador intentó continuar con tasa efectiva `0.002857142857142857`, mientras que el contrato de compatibilidad exige el valor base guardado. El código nuevo conserva intacta la validación del checkpoint; no relaja vocabulario, idiomas, semilla ni dimensiones de tensores.

## Rechazo independiente #403 y respuesta de tasa adaptadora — 2026-12-10

La ejecución privada #403 ([run](https://github.com/Methos48/desarrollo/actions/runs/48580987368)) adquirió 156/156 fuentes, particionó 126 obras de entrenamiento y 30 de holdout independiente, con 30/30 idiomas y sin fuga. El modelo estadístico quedó sin cambio en Top-1 (96,6667 %) y Top-3 (100 %). El especialista procesó 1.512 documentos / nueve capas, pero la evaluación especialista independiente quedó inconclusa.

El replay neuronal sobre el checkpoint compatible mejoró las dos medias independientes:

- NLL: 4,238701 → 4,193336 (menor es mejor; 9 idiomas mejoran, 1 empeora y 20 no cambian).
- Top-1: 14,7796 % → 15,7082 % (7 mejoran, 1 empeora y 22 no cambian).

Aun así, la evaluación por idioma detectó dos regresiones y rechazó el candidato: NLL turco +0,165390 y Top-1 inglés -0,019048. No se aceptó ni persistió checkpoint nuevo. Esto confirma que una media favorable no basta.

El commit [bb666cbb](https://github.com/Methos48/desarrollo/commit/bb666cbb1088585cc1413f75888e980956c71dcc) introduce `adapterLearningRateScale=0.5` solo en actualizaciones de adaptadores. La tasa base de checkpoint continúa en 0,02, la tasa efectiva interna se reduce a la mitad y todos los tensores compartidos siguen congelados. No se usa el holdout independiente para calibrar; la puerta pre/post permanece sin cambios.

La verificación #797 terminó correctamente con **217/217 pruebas de motores**, **316/316 pruebas lingüísticas/integración**, **193/193 de corpus/ledger** y **8/8 de registro/cobertura** (734 aprobadas, cero fallidas). Su nueva regresión de escala adaptadora pasó. El siguiente ciclo privado #404 se encuentra verificando el corpus y el candidato; hasta conocer su delta independiente por idioma, el factor 0,5 sigue siendo una hipótesis de corrección, no una mejora confirmada.

## Ejecución privada #404: persistió la regresión por idioma — 2026-12-10

La ejecución [#404](https://github.com/Methos48/desarrollo/actions/runs/48585954537) adquirió 156/156 fuentes, formó una partición 126/30 por obra y mantuvo holdout independiente de 30/30 idiomas sin fugas. La actualización neuronal de adaptadores usó factor 0,5, tasa efectiva 0,00142857 y retuvo 13 adaptadores después de seleccionar con el holdout interno.

En 30 obras independientes, la NLL media bajó de 4,238701 a 4,188389 (10 idiomas mejoran, 3 empeoran, 17 no cambian); Top-1 subió de 14,7796 % a 15,7073 % (7 mejoran, 2 empeoran, 21 no cambian). Sin embargo, la NLL empeoró en árabe (+0,079294), noruego (+0,040800) y turco (+0,139109); Top-1 empeoró en inglés (-0,019048) y noruego (-0,019231). La puerta rechazó el candidato y no persistió el nuevo checkpoint.

### Cambio de selección: exigir una mejora interna con margen en ambas métricas

El selector anterior retenía un adaptador cuando NLL y Top-1 no retrocedían sobre un único agregado interno. Ese criterio permitió actualizar cuatro de los idiomas que después mostraron regresiones externas (ar, no, tr, en). El commit [cf6f4ba2](https://github.com/Methos48/desarrollo/commit/cf6f4ba2d003d754bb44ced45d4488e40c956ba6) cambia la regla: cada idioma solo conserva su vector si mejora NLL en al menos **0,01** y Top-1 en al menos **0,002** en el holdout interno. Si no logra ambas mejoras, se restaura el vector previo.

El selector nunca accede al holdout de obras completas para ajustar adaptadores. La evaluación independiente sigue siendo una puerta posterior e intacta. Se añadió una regresión para demostrar que una mejora pequeña en una métrica no compensa una ganancia insuficiente en la otra.

La verificación #801 y el ciclo #406 están evaluando este cambio. Hasta su evaluación independiente terminal no se contará una nueva mejora aceptada.


## Corrección de referencia de CI y aclaración de replay — 2026-12-10

La verificación correcta del commit `cf6f4ba2` es [RUNTIME-30 verification #801](https://github.com/Methos48/desarrollo/actions/runs/48590820007): **742 pruebas aprobadas, cero fallidas** (218 motores/checkpoints, 316 lingüística/integración, 200 corpus/ledger, 8 registro/cobertura).

El pase neuronal de #404 procesó los 126 source versions ya presentes en su checkpoint compatible (`neuralNewSourceCount=0`); por tanto, el volumen de ejemplos replayados no representa adquisición de nuevas obras. El candidato siguió sujeto a la puerta independiente y fue rechazado. La ejecución #406 está probando el selector más estricto y no debe contabilizarse como mejora hasta superar 30/30 sin regresiones.

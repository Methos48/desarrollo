# RUNTIME-30 — recuperación de motores y estado de entrenamiento

Fecha de corte: 2026-12-10 (UTC).  
Repositorio: `Methos48/desarrollo`.  
Rama: `main`.  
Alcance: `1/`.  
Implementación: TypeScript / JavaScript.

## Resumen operativo

La rama principal incluye correcciones para normalización Unicode determinista, migración del checkpoint especialista y contabilidad exacta de las obras reprocesadas. El workflow de verificación del commit `6dfbf4f75386d82196b6545a5be2bc3c680b95d4` terminó correctamente en sus cuatro grupos:

- Cobertura del registro y de los 30 idiomas.
- Motores estadístico, neuronal, especialista y checkpoints.
- Morfología, sintaxis, semántica, pragmática e integración.
- Adquisición, validación literaria y ledger de evaluación.

Ejecución: [RUNTIME-30 verification #635](https://github.com/Methos48/desarrollo/actions/runs/48437505912).

El workflow privado de entrenamiento del mismo commit superó auditoría, compilación, regresiones, instalación OCR, prueba del ciclo cifrado y restauración del último checkpoint. En el último control registrado, el paso de adquisición, reanudación de motores y persistencia cifrada seguía activo; por tanto, este documento no declara todavía un resultado de adquisición ni cifras de entrenamiento para ese ciclo.

Ejecución privada: [RUNTIME-30 authorized corpus training](https://github.com/Methos48/desarrollo/actions/runs/48437508983).

## Correcciones integradas en main

| Commit | Corrección |
|---|---|
| `c5bcbe20155f07b1e64906a8e2681befb73eab0e` | El tokenizador especialista usa `normalizeUnicodeCanonical(text, "NFC")`, basado en las tablas Unicode 18.0.0 del proyecto, y no la normalización nativa variable del host. Se añadió regresión con formas compuestas/descompuestas en español, japonés y coreano. El checkpoint especialista pasó a `1.8.0`. |
| `ffedb060be171b37e3cc4dbe2dabc119ea860f53` | El lector de bundles acepta el esquema especialista legado `1.7.0`, para que el checkpoint anterior pueda abrirse y migrarse sin bloquear todo el ciclo. |
| `5463d6f7ccd97525786c879e8c055b58122bd111` | La política de reanudación distingue migración de esquema, expansión de fuentes y ambos cambios a la vez. Un `1.7.0` se reconstruye como `1.8.0`; los motores estadístico y neuronal se pueden reutilizar cuando sus fuentes no cambiaron. |
| `2e6888638ea16352c6d56c23b7248a78020d7671` | La regresión de migración inspecciona el bundle de salida nuevo y comprueba que el bundle de entrada antiguo permanece intacto. |
| `6dfbf4f75386d82196b6545a5be2bc3c680b95d4` | El entrenador conserva temporalmente solo los IDs de fuente de los documentos especialistas procesados antes de liberar los textos. Así puede calcular correctamente las obras reprocesadas por una reconstrucción, sin retener contenido del corpus. |

## Diferencia del registro autorizado

El checkpoint de referencia del ciclo anterior se creó con un registro de 148 fuentes. La allowlist vigente en este commit contiene 156 IDs exactos, con licencia y procedencia revisadas por obra. Las ocho adiciones respecto al registro de 148 son:

| Idioma | Obra |
|---|---|
| Danés | *Pelle Erobreren 1: Barndom* |
| Danés | *Samlede Værker, Første Bind* |
| Griego | *Ποίος ήτον ο φονεύς του αδελφού μου* |
| Rumano | *Poezii* |
| Sueco | *Mor i Sutre* |
| Sueco | *Elsa* |
| Sueco | *Nyårsafton* |
| Sueco | *Förvillelser* |

Estas ocho entradas son fuentes autorizadas, no prueba de que hayan sido adquiridas. El ciclo actual debe informar por separado cuántas de las 156 se descargaron, validaron, reservaron para holdout y usaron en cada motor. Una fuente fallida por transporte no se cuenta como adquirida ni entrenada.

## Lectura correcta del último ciclo completado

El workflow completado sobre el commit `092dc7b12ac85a29916d271599d4e653fa049789` (registro de 148 fuentes) informó:

- 135 de 148 fuentes adquiridas y validadas.
- 107 fuentes elegibles para el conjunto de entrenamiento y 28 fuentes de holdout independiente; el holdout solo cubrió 28 idiomas.
- `trainingExecuted=false`, `worksTrained=0` y cero registros estadísticos, ejemplos neuronales y documentos especialistas añadidos en ese ciclo.
- Los tres checkpoints se reutilizaron sin cambios: `statisticalTrainingMode`, `neuralTrainingMode` y `specialistTrainingMode` fueron `reused-unchanged-checkpoint`.

Por lo tanto, ese ciclo fue adquisición/validación seguida de reutilización de checkpoints; no debe describirse como un reentrenamiento nuevo. El siguiente ciclo parte del registro de 156 fuentes y debe mostrar explícitamente el delta que proviene de las ocho nuevas obras.

La selección determinista de holdout se comparó entre el registro de 148 fuentes y el actual de 156: las ocho nuevas entradas no alteran ninguna de las 30 asignaciones anteriores. La regresión automatizada correspondiente vive en `1/tests/train-approved-literature-runtime30.test.mjs`; exige que futuras ampliaciones mantengan el holdout previo y evita fuga accidental de datos.

## Privacidad y persistencia

El último resultado completado documentó siete artefactos de checkpoint cifrados con AES-256-GCM, clave no persistida, ausencia de checkpoint en claro y verificación de round-trip. La escritura al almacén remoto respondió HTTP 401; el runner utilizó como fallback el Actions Cache cifrado. El resultado no acreditó la privacidad del destino remoto (`destinationPrivacyVerifiedByStore=false`). No debe afirmarse que el almacén remoto quedó verificado mientras persista ese resultado. Los textos brutos y checkpoints en claro deben seguir fuera de Git y fuera de artefactos públicos.

## Límites de evaluación

El entrenamiento literario y la predicción del siguiente punto de código no equivalen a comprensión semántica, pragmática o cultural. El último ciclo completado informó `independentGoldValidation=false`; no hay certificación independiente de comprensión para los 30 idiomas. La aceptación interna del ledger es una señal diagnóstica del proyecto, no una validación Gold externa ni una certificación humana.

Las capas lingüísticas mantienen la política de abstención: un rasgo sin recursos revisados suficientes, soporte independiente o contexto no debe elevarse a interpretación respaldada solo por aumentar el corpus. Las métricas de holdout estadístico/neural deben conservar su nombre y alcance; no deben presentarse como precisión semántica.

## Criterios de cierre del ciclo de 156 fuentes

1. La auditoría debe confirmar exactamente los 156 IDs autorizados y sus derechos.
2. El informe debe identificar las fuentes descargadas, fallidas, en entrenamiento y en holdout, por idioma.
3. Deben aparecer hashes del recurso y de la muestra procesada, sin persistir ni imprimir los textos.
4. Los motores deben informar por separado el entrenamiento realmente ejecutado y los checkpoints reutilizados.
5. La migración especialista debe emitir `runtime30-specialist-corpus-pretraining/1.9.0` y reportar la causa de reconstrucción.
6. Los holdouts no deben entrar al entrenamiento; cualquier idioma sin fuente independiente suficiente debe figurar como cobertura incompleta.
7. Los siete artefactos deben permanecer cifrados, con round-trip verificado, clave no persistida y sin archivos en claro en el repositorio.
8. La validación Gold independiente debe seguir en estado pendiente hasta reunir anotaciones y adjudicación independientes reales.

No se debe declarar terminado el objetivo de comprensión lingüística real de 30 idiomas solo porque la compilación, los tres motores o los 30 perfiles base estén presentes.


## Actualización de arquitectura y migración — 2026-12-09

El extractor especialista ahora aprende subunidades Unicode de anchura 2 a 5 con posición de prefijo/interior/sufijo y buckets de longitud de token, además de las señales previas. Las subunidades se almacenan solo como SHA-256 con soporte por documento y obra; la extracción de inferencia reutiliza la misma función determinista.

El esquema especialista sube de `1.8.0` a `1.9.0`. El lector acepta `1.8.0` como predecesor compatible, pero fuerza una reconstrucción del perfil especialista para que los nuevos rasgos no queden omitidos por reutilizar un checkpoint anterior. La ejecución marcada `RUNTIME30-FULL-RETRAIN` fuerza además reconstrucción estadística y neuronal a partir de las fuentes actualmente autorizadas, siempre con holdout reservado y persistencia cifrada.

Esta versión añade señales subléxicas autosupervisadas; no equivale a BPE ni a segmentación morfológica validada. La mejora solo podrá afirmarse después de la evaluación comparable por idioma y de verificar el bundle cifrado final.

## Contabilidad subléxica y puerta de persistencia — 2026-12-09

El perfil especialista 1.9.0 reporta por idioma: observaciones subléxicas procesadas, features únicos guardados en el mapa acotado y features retenidos en el checkpoint compacto. El sumario global incluye las tres sumas y el número de idiomas con datos subléxicos. Los textos literales de subpalabras no forman parte del reporte.

El ciclo privado comprueba que haya 30 filas únicas, al menos una observación por idioma, límites válidos por capa y coincidencia entre sumas globales y filas individuales. Si la puerta falla, no acepta ni persiste el bundle cifrado del ciclo. La aprobación de esta puerta solo demuestra contabilidad e integridad del perfil, no segmentación morfológica correcta.


El tokenizador subléxico del especialista usa `segmentExtendedGraphemes` con datos propios UAX #29 / Unicode 18.0.0. Los n-gramas, prefijos y sufijos se forman sobre grafemas completos, no sobre puntos de código aislados. Esto protege marcas combinantes, conectores índicos, Hangul y ZWJ, sin convertir la evidencia en segmentación morfológica gold.

## Incidencia y corrección del ciclo #364 — 2026-12-10

El entrenamiento privado #364 (`48520684318`, commit `339f135`) terminó en fallo después de la fase de adquisición. La auditoría, compilación, pruebas de motores/integración, herramientas OCR y ciclo de checkpoint cifrado habían pasado. La adquisición validó **154 de 156 obras autorizadas**, cubrió los **30 idiomas** y registró dos fallos de fuente: un timeout de red de Project Gutenberg en español y un contenido con metadatos incompatibles en una obra rumana. No se inició el entrenamiento de motores ni se publicó checkpoint; los pasos de persistencia y auditoría final quedaron omitidos por el fallo.

La causa inmediata fue una discrepancia entre el clasificador de cuarentena del entrenador y la política del adaptador de adquisición: el adaptador ya rechazaba correctamente contenido Gutenberg malformado o perteneciente a otra obra y continuaba con los demás espejos, pero el entrenador solo aceptaba fallos HTTP/red/OCR como cuarentena válida. Al finalizar, rechazó el informe porque `SOURCE_METADATA_MISMATCH` no estaba permitido para una obra Gutenberg.

Corrección aplicada en `1/scripts/train-approved-literature-runtime30.mjs`: se permite poner en cuarentena **solo** `SOURCE_FORMAT_INVALID` y `SOURCE_METADATA_MISMATCH` de fuentes `project-gutenberg`, después de agotar los espejos oficiales. No se relajan la allowlist, los derechos, la licencia por obra, los hashes, el idioma ni la procedencia; tampoco se extiende esta excepción a Common Voice u otros tipos de fuente. Se añadieron regresiones para ambos errores, para impedir que una misma fuente figure como adquirida y fallida y para rechazar estos códigos en otros tipos de fuente.

Commits de corrección:
- `88d2f32939f3f6a66c83ce6d4827ad4c6db780cc` — clasificador de cuarentena Gutenberg.
- `6ab0869c3875e7a7e735a4224e9dd65df1c509ab` — pruebas de regresión.

El siguiente ciclo debe confirmar las pruebas nuevas, volver a adquirir únicamente las fuentes aprobadas, entrenar los motores con holdout intacto y persistir el bundle cifrado. Hasta que ese ciclo termine correctamente, no se afirma aprendizaje nuevo ni mejora de métricas.


## Ciclo de entrenamiento #48522604572 — 2026-12-10

El ciclo ejecutó adquisición y entrenamiento real, pero **no superó la puerta de no regresión** y no reemplazó ni persistió el checkpoint candidato.

- Auditoría de allowlist, compilación, pruebas de motores/integración/checkpoints, herramientas OCR, ciclo cifrado y restauración del checkpoint anterior: aprobados.
- Adquisición: **154/156** fuentes validadas en los 30 idiomas. Fallos en cuarentena: `project-gutenberg-es-don-quijote-2000` (`SOURCE_NETWORK_RETRIES_EXHAUSTED`) y `project-gutenberg-ro-nuvele-64597` (`SOURCE_METADATA_MISMATCH`). Distribución adquirida: ar 4, bn 4, cs 3, da 6, de 7, el 5, en 15, es 7, fa 4, fr 7, he 4, hi 4, id 3, it 5, ja 6, ko 5, nl 4, no 4, pl 4, pt 8, ro 3, ru 4, sv 7, ta 4, th 4, tr 2, uk 4, ur 4, vi 4, zh 9.
- Partición: **124 obras de entrenamiento** y **30 obras de holdout independiente**, una por idioma, sin solapamiento entre ambos conjuntos.
- Motor estadístico: perfil generado para 30 idiomas con 1.500 registros; holdout independiente con top-1 **0,966667** y top-3 **1,0**.
- Motor neuronal: **365.160 ejemplos**, **6 épocas**, vocabulario de 3.885 puntos de código. Holdout independiente: 30 idiomas y cero solapamiento de fuentes; NLL media reportada aproximadamente **5,744**. La métrica no certifica comprensión semántica.
- Motor especialista: preentrenamiento autosupervisado completado en 30 idiomas, 1.488 documentos y nueve capas.
- Variantes: el submodelo neuronal se entrenó en 19 etiquetas regionales; el log marca `runtimeIntegrated=false`. Esto no demuestra cobertura de las 97 variantes.
- La puerta `PREPOST_QUALITY_GATE_FAILED` detectó al menos una regresión por idioma en las métricas independientes estadísticas o neuronales. El candidato fue rechazado antes de persistir el bundle cifrado; el checkpoint anterior no fue sustituido. Los artefactos cifrados temporales se eliminaron al cerrar el ciclo.

Ejecuciones:
- [Entrenamiento #48522604572](https://github.com/Methos48/desarrollo/actions/runs/48522604572).
- [Verificación paralela #48522604849](https://github.com/Methos48/desarrollo/actions/runs/48522604849), completada correctamente en los cuatro grupos.

### Corrección diagnóstica siguiente

El fallo anterior no imprimía el desglose numérico de las comparaciones pre/post, por lo que impedía identificar qué idioma y métrica causaron el rechazo. El commit `1d42c2ff8ccc5071b09ede23d19de0e4fa33ccb5` añade un evento de progreso con deltas por idioma, antes de ejecutar la misma puerta. El evento contiene solo métricas numéricas y metadatos, nunca texto del corpus. El siguiente ciclo debe usar esos deltas para corregir la causa del olvido/regresión —sin desactivar la puerta— y volver a evaluar antes de aceptar cualquier checkpoint.

## Incidencia del entrenamiento privado #399 — incompatibilidad neuronal al reanudar

La ejecución privada #399 (`48550853600`, HEAD `73a52b2`) adquirió y validó las **156/156 fuentes** de la allowlist, repartió **126 fuentes para entrenamiento y 30 para holdout independiente**, y mantuvo cobertura completa de los 30 idiomas. La selección independiente produjo un holdout por idioma sin fugas hacia el entrenamiento.

El motor estadístico produjo un perfil nuevo de **2.568 registros** para 30 idiomas. Los motores especialista (1.512 documentos, nueve capas) y neuronal (1.512 documentos) iniciaron sus trabajos en paralelo. El ciclo falló antes de completar el motor neuronal y antes de persistir los checkpoints candidatos con:

`Incremental neural training requires an exactly compatible checkpoint (schema, vocabulary, languages, seed, learning rate and tensor shapes).`

La causa localizada en el contrato entre el orquestador y `runtime30-neural-engine.ts` fue una doble reducción de la tasa de aprendizaje: el orquestador pasaba `0.02 / (1 + epochs)`, pero el checkpoint conserva la tasa base `0.02` y el propio motor vuelve a calcular la reducción internamente. La comprobación estricta comparaba una tasa reducida con la tasa base almacenada y rechazaba la reanudación.

**Corrección aplicada en main:** el orquestador ahora pasa `previousNeuralCheckpoint.learningRate` como valor de configuración y usa la tasa reducida únicamente para la telemetría del ciclo. Para un entrenamiento inicial continúa usando `0.02`. El motor mantiene la reducción interna, las comprobaciones estrictas de vocabulario/idiomas/semilla/formas de tensores, la congelación de tensores compartidos durante la actualización de adaptadores y la selección por holdout interno. No se ha debilitado la compatibilidad ni se ha permitido reutilizar checkpoints incompatibles.

Se añadió una regresión de integración que reanuda el bundle previo con `forceFullRetrain: true` y exige que los tres motores se ejecuten, el motor neuronal registre ejemplos de actualización, se reconozca que las fuentes neuronales son replay (no fuentes nuevas) y el ciclo termine correctamente. El resultado real de esa regresión y del workflow privado se registrará después de que CI ejecute el commit; esta documentación no anticipa ese resultado.

**Datos que no cambian:** 156 fuentes autorizadas; 126 en la partición de entrenamiento; 30 en holdout; 0 fugas de holdout; 30/30 idiomas adquiridos. El ciclo #399 no produjo un checkpoint candidato aceptado ni una mejora lingüística pre/post; su resultado sigue contado como fallo, no como aprendizaje completado.

## Diagnóstico de compatibilidad del checkpoint

El motor neuronal ahora informa los campos concretos que impiden reanudar un checkpoint: esquema, tamaño de embedding, ventana contextual, vocabulario, tags de idioma, semilla, tasa base y dimensiones de tensores. El error conserva el código `NEURAL_CHECKPOINT_INCOMPATIBLE`; el mensaje de excepción también enumera los campos incompatibles. Una regresión unitaria confirma específicamente que pasar una tasa ya decaída se detecta como discrepancia de `learning rate`, mientras que la continuación con la tasa base del checkpoint sigue siendo la ruta válida.

## Corrección de estado del evento neuronal después de liberar el corpus — 2026-12-10

La regresión del ciclo forzado confirmó que el motor neuronal ya continuaba desde el checkpoint y aumentaba el ledger de ejemplos, pero el evento final podía quedar etiquetado como `neural-checkpoint-diagnostic-completed`. La causa era que el modo de replay reutiliza la referencia del búfer de documentos y ese búfer se vacía deliberadamente después del entrenamiento para liberar textos privados; el resumen consultaba su longitud después de limpiarlo.

Se captura `neuralTrainingExecutedThisCycle` y el modo del ciclo antes de liberar el búfer. La clasificación del evento final y del resumen utiliza esos valores inmutables, no la longitud de una colección ya liberada. Se refuerza la prueba de integración para exigir `neural-training-completed` y `baseline-preserving-adapter-replay` después de un replay autorizado.

Este fallo era de clasificación/telemetría: los asserts previos confirmaron que `engineTrainingExecuted.neural` era verdadero y que `neuralTrainingExamplesAddedThisCycle` y `neuralTrainingExamplesReplayedThisCycle` eran positivos. La ejecución privada de producción no llegó a empezar porque CI detuvo el workflow en la suite fallida; no se atribuye aún un entrenamiento de corpus aceptado al ciclo.

## Telemetría de tasa neuronal — contrato base/efectiva

Los eventos `neural-training-started` y `neural-training-completed` ahora informan por separado `checkpointBaseLearningRate` (tasa configurada y almacenada en el checkpoint) y `effectiveLearningRate` (tasa tras la reducción interna por épocas anteriores). Las pruebas verifican que una continuación emita el valor base leído del checkpoint y que la tasa efectiva corresponda a la reducción registrada. Esto deja observable el contrato de reanudación sin exponer datos del corpus ni debilitar la comprobación de compatibilidad.


## Verificación de recuperación #403 y suite paralela #795 — 2026-12-10

HEAD verificado en `main`: `561e9526e5e400950171f7b8a5e1894b21c70efe`.

La ejecución de verificación #795 terminó correctamente en sus cuatro trabajos:

- Registro y cobertura de fuentes/variantes: aprobado.
- Morfología, sintaxis, semántica, pragmática e integración: aprobado.
- Motores estadístico, neuronal, especialista y checkpoints: **216/216 pruebas aprobadas, 0 fallos**.
- Adquisición documental, validación de literatura y ledger de evaluación: aprobado.

Ejecución: [RUNTIME-30 verification #795](https://github.com/Methos48/desarrollo/actions/runs/48580987102).

La ejecución privada #403 superó los pasos previos de auditoría exacta del registro CC0/dominio público, build TypeScript, regresiones de motores/integración/checkpoint/presupuesto completo, instalación y comprobación OCR, ciclo de checkpoint cifrado y restauración del cache cifrado. En el último estado consultado seguía en el paso 11: adquisición de las fuentes autorizadas, reanudación/entrenamiento de motores y persistencia del checkpoint candidato.

Ejecución privada: [RUNTIME-30 authorized corpus training #403](https://github.com/Methos48/desarrollo/actions/runs/48580987368).

**No se declara todavía terminado el entrenamiento #403.** Aún no se dispone del resumen final con adquisición 156/156, partición train/holdout, contadores positivos por motor, evaluación pre/post completa de 30 idiomas ni resultado de escritura cifrada. El ciclo debe aceptar o rechazar el candidato con la puerta de no regresión; un rechazo conserva el checkpoint anterior y no se cuenta como mejora. La suite de 216 pruebas es evidencia de corrección del código, no de calidad lingüística adquirida.

### Candidatos regionales observados, aún no autorizados

En el snapshot fijado de `common-voice/common-voice` (`f7f266927a264bdaa0b4c9e495f8ab0bb4aba4b8)) existen archivos `sentence-collector.txt` para `zh-HK` (Git blob `823490a94a6b1c8ac76193317fce560f7ccfa12a`, 631.252 bytes) y `zh-TW` (Git blob `8654e7da16ca2095d6fbe73ab02da05d9148c0e5`, 379.520 bytes). El archivo de licencia del mismo commit declara CC0 1.0 Universal.

Estos dos IDs **no** están en la fotografía exacta de autorización de 156 fuentes, por lo que no se agregan al registro ni se adquieren/entrenan. Permanecen como candidatos para una ampliación formal de la autorización. La cobertura regional autorizada sigue siendo **19/67** y no se eleva por detectar archivos externos no aprobados.

## Resultado medido del ciclo privado #403 y corrección posterior — 2026-12-10

La ejecución privada [#403](https://github.com/Methos48/desarrollo/actions/runs/48580987368) sí adquirió y validó las **156/156 fuentes**. Separó **126 obras de entrenamiento** y **30 obras completas de holdout**, con cobertura independiente de los 30 idiomas y cero fuga de fuentes. Los tres motores ejecutaron trabajo:

- Estadístico: se generó un delta de perfil para 30 idiomas. En el holdout independiente, Top-1 permaneció en **96,6667 %** y Top-3 en **100 %** (sin cambios).
- Neuronal: se procesaron **1.221.373 puntos de código** de un presupuesto de 1.265.173 y el ciclo replay registró ejemplos nuevos en el ledger de entrenamiento. El checkpoint base tenía 126 fuentes, seis épocas y tasa base 0,02. La tasa efectiva original del pase de adaptadores fue **0,0028571429**.
- Especialista: preentrenamiento autosupervisado de **1.512 documentos**, 30 idiomas y nueve capas. Su diagnóstico sobre las obras independientes fue inconcluso: no produjo evidencia adjudicada que permita afirmar exactitud.
- Los tensores neuronales compartidos permanecieron congelados durante el replay. La selección interna de adaptadores retuvo diez idiomas, revirtió veinte y no usó las obras completas de holdout.

La evaluación neuronal independiente fue mixta y la puerta rechazó el candidato:

| Métrica | Antes | Después | Resultado por idioma |
|---|---:|---:|---|
| NLL media (menor es mejor) | 4,238701 | 4,193336 | 9 mejoran, 1 empeora, 20 sin cambio |
| Top-1 siguiente punto de código (mayor es mejor) | 14,7796 % | 15,7082 % | 7 mejoran, 1 empeora, 22 sin cambio |

La regresión NLL fue turca (+0,165390); la regresión Top-1 fue inglesa (-0,019048). Por ello, `PREPOST_QUALITY_GATE_FAILED` conservó el checkpoint anterior. **La adquisición y el cómputo de gradientes ocurrieron, pero el candidato no fue aceptado ni persistido.** No se cuenta este ciclo como mejora incorporada.

### Respuesta implementada en main: paso de adaptador más conservador

Commit [bb666cbb1088585cc1413f75888e980956c71dcc](https://github.com/Methos48/desarrollo/commit/bb666cbb1088585cc1413f75888e980956c71dcc):

- Añade `adapterLearningRateScale`, válido solo para `language-adapters-only`, limitado al intervalo (0, 1].
- El siguiente replay multiplica la tasa efectiva internamente decaída por **0,5**. La tasa base 0,02 almacenada en el checkpoint no cambia.
- Los embeddings compartidos, embeddings posicionales, pesos y sesgos de salida siguen congelados durante las actualizaciones de adaptadores.
- La puerta pre/post independiente de 30 idiomas permanece intacta.
- Se agregan pruebas unitarias de escala/validación y comprobación de congelación de tensores, además de asserts de la telemetría del entrenador.

La escala 0,5 es una intervención conservadora que debe evaluarse con los mismos holdouts; no se presume que vaya a resolver las regresiones.

### Verificación del commit de ajuste y ciclo actual #404

La verificación paralela [#797](https://github.com/Methos48/desarrollo/actions/runs/48585954513) terminó sus cuatro trabajos con éxito:

| Grupo | Pruebas aprobadas | Fallidas |
|---|---:|---:|
| Motores, red neuronal, especialista y checkpoints | 217 | 0 |
| Morfología, sintaxis, semántica, pragmática e integración | 316 | 0 |
| Adquisición, validación literaria y ledger | 193 | 0 |
| Registro y cobertura de fuentes/idiomas | 8 | 0 |
| **Total** | **734** | **0** |

La nueva prueba `scales only the adapter learning rate while preserving frozen multilingual tensors` pasó.

La ejecución privada [#404](https://github.com/Methos48/desarrollo/actions/runs/48585954537), sobre este commit, superó la auditoría exacta de derechos, compilación, la suite de regresiones, instalación/verificación OCR, ciclo de checkpoint cifrado y restauración del cache. En la última lectura estaba en el paso 11: adquisición, entrenamiento y persistencia del candidato. No se declara aprendizaje aceptado hasta recibir el resultado terminal, deltas pre/post 30/30, persistencia cifrada y comprobación de que no se publicó texto o checkpoint en claro.

## Resultado terminal de la ejecución privada #404 — 2026-12-10

La ejecución [#404](https://github.com/Methos48/desarrollo/actions/runs/48585954537) completó el entrenamiento real y la evaluación, pero terminó con `PREPOST_QUALITY_GATE_FAILED`. No reemplazó el checkpoint aceptado anterior.

- Adquisición: **156/156** fuentes autorizadas; 30/30 idiomas. Se reservaron **126 obras completas para entrenamiento y 30 para holdout independiente**, con cero fugas.
- Motor estadístico: **2.568 registros** para 30 idiomas. Top-1 permaneció en **96,6667 %**, Top-3 en **100 %**; ninguna de esas dos métricas cambió.
- Motor neuronal: muestra de **1.221.373 puntos de código**, **1.595.262 ejemplos acumulados en el checkpoint**, nueve épocas y vocabulario de 3.885 puntos de código. Replay de 126 fuentes; pesos compartidos congelados; tasa base 0,02, factor adaptador 0,5 y tasa efectiva registrada 0,00142857.
- Selección interna: 13 adaptadores retenidos y 17 revertidos. El holdout interno no utilizó las 30 obras independientes.
- Motor especialista: **1.512 documentos**, 30 idiomas y nueve capas. Diagnóstico independiente inconcluso, sin revisión humana ni Gold; no se mide como exactitud lingüística.

La comparación neuronal independiente, sobre la misma muestra de 30 idiomas, fue favorable en promedio pero no en todos los idiomas:

| Métrica | Antes | Después | Cambio | Distribución por idioma |
|---|---:|---:|---:|---|
| NLL (menor es mejor) | 4,238701 | 4,188389 | -0,050312 | 10 mejoran, 3 empeoran, 17 iguales |
| Top-1 siguiente punto de código | 14,7796 % | 15,7073 % | +0,9277 pp | 7 mejoran, 2 empeoran, 21 iguales |

Regresiones NLL: árabe (+0,079294), noruego (+0,040800) y turco (+0,139109). Regresiones Top-1: inglés (-0,019048) y noruego (-0,019231). La media global no compensó estas regresiones. La puerta rechazó el candidato.

El paso de persistencia del cache cifrado y la comprobación final de no-plaintext quedaron omitidos por el fallo de calidad. El bloque `finally` del runner eliminó el directorio temporal de staging; no se publicó el candidato como checkpoint aceptado. El checkpoint anterior sigue siendo la referencia para reanudación.

## Endurecimiento del selector de adaptadores — commit cf6f4ba2

El ciclo #404 mostró que el selector interno anterior retenía un adaptador si no empeoraba ninguna de las dos métricas dentro de fragmentos de las obras de entrenamiento. Eso no bastó para evitar regresiones en obras completas independientes.

El commit [cf6f4ba2](https://github.com/Methos48/desarrollo/commit/cf6f4ba2d003d754bb44ced45d4488e40c956ba6) exige ahora una mejora mínima simultánea por idioma en el holdout interno: NLL al menos **0,01** menor y Top-1 al menos **0,002** mayor. Si cualquiera de las dos ganancias no alcanza su umbral, el vector de ese idioma vuelve al baseline. Los tensores compartidos permanecen congelados y el holdout independiente completo sigue sin participar en selección.

Estos mínimos son una barrera conservadora contra cambios pequeños/inestables, no Gold ni garantía de aprobación. La próxima ejecución debe volver a demostrar cero regresiones en el holdout independiente antes de reemplazar el checkpoint.

Verificación de la nueva política: [RUNTIME-30 verification #801](https://github.com/Methos48/desarrollo/actions/runs/48590820007). Ejecución de entrenamiento correspondiente: [authorized corpus training #406](https://github.com/Methos48/desarrollo/actions/runs/48590819960).

### Aclaración del contador de aprendizaje y verificación #801

En #404 la adquisición fue completa, pero las **126 fuentes de la partición neuronal ya estaban registradas en el checkpoint base**: `neuralNewSourceCount=0`. El pase procesó 1.221.373 puntos de código mediante replay autorizado y el contador acumulado del checkpoint llegó a 1.595.262 ejemplos. Es entrenamiento ejecutado sobre contenido aprobado, pero no adquisición de nuevas obras ni aprendizaje aceptado, porque el candidato fue rechazado por regresión.

La verificación [#801](https://github.com/Methos48/desarrollo/actions/runs/48590820007), correspondiente al commit de selector `cf6f4ba2`, terminó con **742 pruebas aprobadas y 0 fallidas**: 218 de motores/checkpoints, 316 lingüísticas/integración, 200 de corpus/ledger y 8 de registro/cobertura.

La ejecución privada [#406](https://github.com/Methos48/desarrollo/actions/runs/48590819960) superó auditoría, build, las suites de regresión, OCR, ciclo cifrado y restauración del cache. Su paso de adquisición/reentrenamiento está activo en la última consulta; todavía no hay resultado pre/post ni checkpoint nuevo aceptado.


## Corrección del alcance de `forceFullRetrain` — 2026-12-10

La inspección del ciclo privado #406 mostró una discrepancia de implementación: aunque el workflow solicitaba reentrenamiento completo, el entrenador invalidaba los checkpoints estadístico y especialista, pero mantenía el checkpoint neuronal como punto de partida y limitaba la actualización a los adaptadores de idioma. El evento real fue `baseline-preserving-authorized-corpus-adapter-replay`, con los tensores compartidos congelados. Por tanto, no era una reconstrucción neuronal completa. La evaluación independiente siguió rechazando el candidato (#406); no se aceptó ni persistió como nuevo checkpoint.

Se corrige esta semántica en `train-approved-literature-runtime30.mjs`: cuando `forceFullRetrain=true`, el checkpoint neuronal anterior deja de ser un checkpoint de entrenamiento y se conserva únicamente en `baselineNeuralCheckpoint` para comparar exactamente el mismo holdout independiente antes/después. El nuevo candidato neuronal se inicializa y entrena con todos los parámetros, desde la partición de entrenamiento autorizada; no usa el holdout. El informe diferencia `neuralFullCorpusRebuild`, `neuralTrainingCheckpointResumed` y `neuralBaselinePreservedForEvaluation`. La reanudación incremental normal sigue utilizando checkpoints compatibles cuando no se pide reconstrucción completa.

La corrección no cambia la allowlist, las licencias, las fuentes ni la puerta de calidad. El inventario autorizado sigue siendo de **156 fuentes / 30 idiomas**; la partición registrada en los últimos ciclos fue de **126 obras de entrenamiento y 30 obras completas de holdout**, sin solapamiento. No se presenta la reconstrucción con los mismos documentos como adquisición de obras nuevas. El candidato solo podrá sustituir al checkpoint aceptado si las cuatro métricas estadísticas/neuronales independientes no regresan en ninguno de los 30 idiomas; de lo contrario se mantiene el checkpoint anterior.

La prueba de regresión ahora exige que el reentrenamiento completo invalide los pesos neuronales previos, reconstruya todos los parámetros y conserve el baseline solo para la evaluación. Los resultados de una nueva ejecución privada y sus métricas posteriores quedan pendientes de la ejecución real; no se declara una mejora lingüística ni persistencia de un candidato hasta comprobar su resultado terminal, cifrado y verificación de ida/vuelta.


## Corrección del comparador ordinal del selector neuronal — 2026-12-10

El primer ciclo posterior a la corrección de `forceFullRetrain` superó auditoría de allowlist y compilación, pero la suite de motores detectó cuatro fallos derivados de un único defecto: `runtime30-neural-adapter-selection.mjs` ordenaba `selectionMetrics` con `compareOrdinal`, función que no estaba definida ni importada. La ejecución privada #48597552530 se detuvo en el paso de pruebas, antes de instalar OCR, restaurar checkpoints, adquirir corpus o escribir un candidato; el resultado agregado fue **214/218 pruebas aprobadas, 4 fallidas**. El error observado fue `ReferenceError: compareOrdinal is not defined` en la línea 127 del selector.

Se añadió un comparador ordinal puro y local, sin dependencia externa, y se amplió la prueba para alimentar los idiomas en un orden distinto y exigir que tanto `updatedLanguageTags` como `selectionMetrics` se devuelvan en orden estable. No se cambiaron pesos, corpus, fuentes, licencias ni umbrales de aceptación.

La repetición etiquetada de reconstrucción completa #48597850942 volvió a pasar la auditoría de la allowlist y compilación. En la verificación paralela #48597851213 quedaron aprobados los bloques de registro/cobertura, motores/checkpoints e integración morfológica-sintáctica; el bloque del ledger de adquisición/evaluación permanecía en ejecución al redactar esta nota. El paso privado de pruebas seguía en ejecución; **la adquisición de corpus y el entrenamiento real de esta repetición aún no se habían iniciado** en ese estado. Por tanto, no se registran métricas post-entrenamiento, cambios de calidad ni un nuevo checkpoint aceptado por esta corrección.


## Corrección de selección de miembro Common Voice spontaneous — 2026-12-10

La verificación #48597851213 detectó un fallo real del extractor para archivos spontaneous de Common Voice: el directorio de release usa el locale como sufijo (por ejemplo, `sps-corpus-5.0-2026-09-11-el-CY`), no como segmento de ruta independiente. El selector pedía `parts.includes(locale)`, aunque el nombre del TSV sí coincidía exactamente, y rechazaba el archivo legítimo. La prueba afectada fue `runtime30-common-voice-text-extractor.test.mjs`; el error fue `CV_ARCHIVE_MEMBER_AMBIGUOUS` con cero miembros coincidentes.

La corrección en `extract-runtime30-common-voice-text.mjs` mantiene los controles de versión `sps-corpus-5.0`, nombre exacto `ss-corpus-<locale>.tsv` y miembro único; para spontaneous valida además que el directorio `sps-corpus-5.0-...` termine exactamente en `-<locale>`. La prueba añadida rechaza el caso cruzado `el-GR/ss-corpus-el-CY.tsv`. No se relaja la autorización de entrenamiento ni se añade ninguna fuente al registro.

**Estado comprobado al actualizar esta nota:** el snapshot sigue conteniendo 156 fuentes autorizadas para 30 idiomas, con las etiquetas de licencia por obra tal como figuran en el registro (CC0-1.0 y dominio público de EE. UU./Indonesia); la auditoría y el build del ciclo #48598999054 pasaron. El paso de regresión de motores y presupuesto de corpus está en curso; los pasos posteriores de OCR, ciclo de checkpoint cifrado, adquisición completa y persistencia aún no han terminado en esta repetición. No se contabiliza como aprendizaje ni como nueva adquisición persistida ninguna descarga parcial de la ejecución cancelada anterior.

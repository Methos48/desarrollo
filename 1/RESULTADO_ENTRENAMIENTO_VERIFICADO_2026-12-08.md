# RUNTIME-30 — Evidencia del ciclo privado de entrenamiento del 2026-12-08

## Identificación y alcance

- Repositorio: `Methos48/desarrollo`
- Rama inspeccionada: `main`
- HEAD inspeccionado después del ciclo: `e82517bce801171e3a2e553bf1f622a504825a7f`
- Ejecución privada de entrenamiento: [GitHub Actions #48057799242](https://github.com/Methos48/desarrollo/actions/runs/48057799242)
- Commit sobre el que se ejecutó el entrenamiento: `b576ba9406cbbead6cf7118eebe14dc2106be9af`
- Resultado del job `verify-and-train`: `success`

Este registro distingue la ejecución de entrenamiento observada de la verificación técnica posterior ejecutada en el HEAD actual de `main`. No afirma que el entrenamiento se haya repetido automáticamente sobre el HEAD posterior.

## Evidencia extraída del log del job

El evento `training-summary-ready` informó:

| Indicador | Resultado observado |
|---|---:|
| Estado | `trained-and-runtime-verified` |
| Idiomas base entrenados | 30 |
| Fuentes/documentos de origen | 150 |
| Documentos procesados por el especialista | 1.800 |
| Registros usados por el entrenamiento estadístico | 1.800 |
| Ejemplos de entrenamiento neuronal | 37.800 |
| Puntos de código usados por el entrenamiento neuronal | 39.600 |
| Idiomas del bundle de motores verificados | 30 |
| Capas del especialista | 9 |
| Variantes con sondeos neuronales | 18 |
| Variantes con sondeos del especialista | 18 |
| Variantes entrenadas independientemente | 0 |
| Validación Gold independiente | No |

El evento de persistencia informó:

- Destino: caché cifrada de GitHub Actions.
- Tamaño del conjunto cifrado: 37.660.985 bytes.
- Cifrado: sí.
- Persistencia de checkpoint en texto plano: no.
- Verificación de recuperación de ida y vuelta: sí.
- Motivo de fallback: el almacenamiento remoto respondió HTTP 401.

El job terminó correctamente después de guardar la caché cifrada. No se encontró un artefacto de workflow descargable separado; la evidencia anterior procede del log del job y no de un artefacto público con textos o checkpoints.

## Qué demuestra y qué no demuestra

**Demuestra para ese ciclo y commit:**

1. Ejecución efectiva de los tres frentes de entrenamiento registrados: perfil estadístico, predictor neuronal de siguiente punto de código y preentrenamiento especialista autosupervisado de nueve capas.
2. Cobertura de entrenamiento de los 30 idiomas base.
3. Verificación de los 30 idiomas en el bundle de motores.
4. Sondeos adicionales en 18 variantes regionales.
5. Persistencia temporal cifrada y restauración verificadas en la caché de Actions.

**No demuestra:**

1. Comprensión semántica general, sintaxis correcta o pragmática humana.
2. Exactitud, precisión, cobertura o calibración de comprensión con un conjunto Gold independiente.
3. Entrenamiento independiente de variantes regionales.
4. Persistencia remota fuera de la caché de Actions.
5. Que el ciclo se haya ejecutado sobre el HEAD posterior `e82517bce801171e3a2e553bf1f622a504825a7f`.

## Próximas prioridades técnicas

1. Crear y mantener evaluación independiente por idioma y dimensión, sin reutilizar ejemplos de entrenamiento.
2. Conseguir anotaciones humanas verificables para semántica, sintaxis, idiomaticidad y pragmática.
3. Medir por idioma exactitud, precisión, cobertura, abstención, contradicciones y generalización.
4. Separar las métricas de predicción neuronal de las métricas de comprensión lingüística.
5. Resolver el HTTP 401 del almacenamiento remoto sin reducir el cifrado ni exponer checkpoints.
6. Repetir un ciclo de entrenamiento sobre el HEAD actual de `main` y conservar su evidencia verificable.

## Regla de estado

Los 30 idiomas pueden contabilizarse como entrenados en el ciclo identificado arriba. Ninguno debe marcarse como idioma con comprensión independiente demostrada hasta que supere la evaluación independiente y los criterios humanos establecidos.

## Correcciones de comprensión y evaluación — 2026-12-08

Cambios integrados posteriormente en `main`:

1. **Evaluación Gold con abstención explícita.** `LanguageGoldObservation` admite respuestas emitidas y abstenciones explícitas sin valor predicho. El evaluador distingue abstención de respuesta incorrecta y de observación ausente.
2. **Métricas ampliadas por idioma y dimensión.** El resultado incluye precisión exact-match sobre predicciones emitidas, recall sobre todos los casos Gold, F1 y tasa de abstención, además de accuracy, cobertura y exactAgreement. Las abstenciones y salidas ausentes reducen cobertura/recall; los casos extra penalizan precisión; la puerta de calidad no pasa con abstenciones.
3. **Regresión de seguridad.** Se rechaza una observación marcada como abstención si incluye un valor predicho oculto.
4. **Cobertura de revisión humana.** Se añadió explícitamente la dimensión `idiom` al kit de validación humana. El tamaño de la matriz y el contador de dimensiones se derivan ahora de la lista de dimensiones, no de un número fijo.

Pruebas nuevas: abstención frente a respuesta incorrecta, cálculo de precisión/recall/F1/cobertura, y rechazo de valores asociados a abstenciones. La verificación de GitHub Actions `48063786114` terminó en `success` para el commit `f7550315f374e0c17f095e79b16a1ff345d941ab`; sus cuatro jobs pasaron. El commit posterior `b77e36df4103024f143aa741b930373c542c965a` solo actualizó el texto descriptivo de un test y tenía una nueva verificación en cola al registrar este documento.

## Entrenamiento siguiente

La ejecución de entrenamiento `48063320687` había superado auditoría del registro autorizado, build, regresiones de motores y ciclo de checkpoints cifrados; su paso de adquisición/entrenamiento seguía activo. Una ejecución posterior quedó en cola para recoger los cambios de `main`. No se atribuyen nuevas cifras de entrenamiento hasta que el job emita su informe final y verifique la persistencia cifrada.

## Alcance de las métricas

Las métricas nuevas son un mecanismo de medición, no evidencia de comprensión por sí solas. Para declarar resultados independientes todavía hacen falta paquetes Gold auténticos, independientes de entrenamiento, revisados por personas competentes y adjudicados. La revisión humana del kit tampoco certifica por sí sola la identidad o competencia de los revisores.

## Corrección del reparto neuronal entre los 30 idiomas — 2026-12-08

Se corrigió un sesgo del muestreador de entrenamiento neuronal: antes repartía el presupuesto total por fuente individual. Como el registro autorizado contiene entre 2 y 15 fuentes por idioma, ese método podía asignar mucho más cómputo a idiomas con más obras y dejar en desventaja a idiomas con pocas fuentes.

El nuevo orden de asignación es:
1. repartir el presupuesto disponible entre los idiomas presentes en el lote;
2. repartir el presupuesto de cada idioma entre sus fuentes autorizadas;
3. repartir el presupuesto de cada fuente entre sus bloques/documentos;
4. conservar ventanas contiguas, límites Unicode y la identidad de cada fuente.

Se rechaza una identidad de fuente que aparezca asociada a más de un idioma, y se exige presupuesto suficiente para representar cada fuente sin eliminar idiomas silenciosamente. La política de muestreo queda reflejada en el informe de entrenamiento. Se añadieron pruebas con dos idiomas y distinta cantidad de fuentes, además de conflicto de idioma por fuente.

Esta corrección mejora la equidad del uso del presupuesto; no equivale a igualar la calidad, diversidad, cantidad de texto disponible ni comprensión lingüística. La evaluación Gold independiente sigue siendo necesaria. El motor neuronal continúa siendo un predictor del siguiente punto de código, no un modelo de comprensión semántica abierta.

## Auditoría de desequilibrio de corpus por idioma — 2026-12-08

La auditoría del manifiesto de fuentes autorizadas (152 registros, 30 idiomas) detectó una diferencia importante entre cobertura nominal y volumen declarado. Los siguientes valores son la suma de `manifestWordCount` del registro; **no son conteos de texto descargado ni de texto efectivamente entrenado**:

| Idioma | Fuentes | Palabras declaradas |
|---|---:|---:|
| Inglés (en) | 15 | 506.806 |
| Chino mandarín (zh) | 9 | 1.401 |
| Español (es) | 8 | 235.705 |
| Francés (fr) | 7 | 218.320 |
| Alemán (de) | 7 | 71.807 |
| Ruso (ru) | 4 | 16.535 |
| Japonés (ja) | 6 | 199 |
| Portugués (pt) | 8 | 212.046 |
| Italiano (it) | 5 | 40.823 |
| Árabe (ar) | 4 | 24.704 |
| Coreano (ko) | 5 | 11.514 |
| Neerlandés (nl) | 4 | 37.805 |
| Hindi (hi) | 4 | 6.353 |
| Bengalí (bn) | 4 | 36.478 |
| Urdu (ur) | 4 | 30.528 |
| Turco (tr) | 2 | 0 |
| Polaco (pl) | 4 | 6.768 |
| Sueco (sv) | 5 | 76.207 |
| Persa (fa) | 4 | 12.232 |
| Indonesio (id) | 4 | 0 |
| Vietnamita (vi) | 4 | 4.729 |
| Griego (el) | 4 | 0 |
| Hebreo (he) | 4 | 16.434 |
| Ucraniano (uk) | 4 | 24.082 |
| Rumano (ro) | 4 | 0 |
| Checo (cs) | 3 | 18.092 |
| Tailandés (th) | 4 | 994 |
| Danés (da) | 4 | 0 |
| Noruego (no) | 4 | 0 |
| Tamil (ta) | 4 | 21.606 |

### Prioridad de adquisición

1. **Crítica:** turco, indonesio, griego, rumano, danés y noruego: el manifiesto declara cero palabras para sus fuentes.
2. **Muy alta:** japonés, tailandés y chino mandarín: volumen declarado extremadamente bajo.
3. **Alta:** hindi, vietnamita, polaco y coreano.
4. **Después:** aumentar diversidad de registros, estilos y dominios de todos los idiomas, incluidos los que ya tienen más volumen.

Los registros de tipo Common Voice sentence collector son referencias de adquisición; no se cuentan como texto entrenable solo por figurar en el manifiesto. Cada fuente debe acreditar descarga real, licencia CC0/dominio público, hash, idioma, longitud útil y deduplicación antes de entrar al lote. Los conteos anteriores no prueban adquisición.

La verificación de integración del commit `4f571400034cc892efea06cdaca5aead9deb34fb` terminó con sus cuatro jobs en `success`, incluida la suite de motores y checkpoints. La ejecución de entrenamiento autorizada `48070178579` seguía en curso en el último chequeo; no se afirma aquí que haya terminado.

## Visibilidad del entrenamiento neuronal efectivo por idioma — 2026-12-08

El informe privado de entrenamiento ahora incluye `neuralTrainingByLanguage`: por cada tag lingüístico presente en el lote, registra cantidad de fuentes, documentos y puntos de código efectivamente seleccionados para el entrenamiento neuronal. Incluye además `neuralTrainingLanguageCount` y verifica que la suma por idioma coincida con el total de puntos de código usados.

La prueba de integración de entrenamiento comprueba 30 filas, orden determinista, valores positivos por idioma y consistencia de la suma. Esto permite detectar si algún idioma quedó sin datos reales en el lote, aunque el registro de fuentes lo enumere.

La política del informe se actualizó para indicar el reparto por idioma y luego por fuente. El dato es cobertura efectiva de muestras de entrenamiento, no una medida de comprensión. La evaluación de siguiente punto de código sigue siendo ortográfica y no sustituye Gold lingüístico independiente.

El contrato del informe se versionó como `runtime30-authorized-literature-training-report/1.14.0` para incluir estos campos sin presentar el formato anterior como si no hubiera cambiado. La prueba de integración valida la nueva versión.

## Auditoría de escritura Unicode de las muestras neuronales — 2026-12-08

El informe privado `runtime30-authorized-literature-training-report/1.15.0` amplía el desglose por idioma con recuento de letras, escrituras Unicode observadas, escrituras esperadas para cada idioma y proporción de letras en dichas escrituras. La comprobación es descriptiva: ayuda a detectar corpus mal etiquetados, muestras vacías o desajustes de escritura, pero no certifica idioma, calidad gramatical ni comprensión. Los idiomas con escrituras compartidas o textos históricos pueden contener mezclas legítimas; el indicador no se usa por sí solo para excluir datos.

## Adquisición efectiva verificada de 152 fuentes en los 30 idiomas — 2026-12-08

La ejecución privada de entrenamiento [48070178579](https://github.com/Methos48/desarrollo/actions/runs/48070178579), sobre el commit `374cd06563c388cdfeea88486cc85794e5b4e6a3`, emitió 152 eventos `source-acquired-and-validated`. El log permite agregar las muestras por idioma sin revelar texto del corpus:

| Idioma | Fuentes adquiridas y validadas | Puntos de código muestreados |
|---|---:|---:|
| Inglés (en) | 15 | 20.010 |
| Chino mandarín (zh) | 9 | 19.125 |
| Español (es) | 8 | 20.000 |
| Francés (fr) | 7 | 20.006 |
| Alemán (de) | 7 | 20.006 |
| Ruso (ru) | 4 | 20.000 |
| Japonés (ja) | 6 | 20.004 |
| Portugués (pt) | 8 | 20.000 |
| Italiano (it) | 5 | 20.000 |
| Árabe (ar) | 4 | 20.000 |
| Coreano (ko) | 5 | 20.000 |
| Neerlandés (nl) | 4 | 20.000 |
| Hindi (hi) | 4 | 20.000 |
| Bengalí (bn) | 4 | 20.000 |
| Urdu (ur) | 4 | 20.000 |
| Turco (tr) | 2 | 20.000 |
| Polaco (pl) | 4 | 20.000 |
| Sueco (sv) | 5 | 20.000 |
| Persa (fa) | 4 | 20.000 |
| Indonesio (id) | 4 | 20.000 |
| Vietnamita (vi) | 4 | 20.000 |
| Griego (el) | 4 | 20.000 |
| Hebreo (he) | 4 | 20.000 |
| Ucraniano (uk) | 4 | 20.000 |
| Rumano (ro) | 4 | 20.000 |
| Checo (cs) | 3 | 20.001 |
| Tailandés (th) | 4 | 20.000 |
| Danés (da) | 4 | 20.000 |
| Noruego (no) | 4 | 20.000 |
| Tamil (ta) | 4 | 20.000 |
| **Total** | **152** | **599.152** |

Los registros muestran para cada fuente descarga completada, hash SHA-256, muestra dividida entre entrenamiento y holdout, y validación de reconstrucción exacta en el runtime. Esto corrige la lectura anterior basada únicamente en `manifestWordCount`: los seis idiomas que tenían cero palabras declaradas en el manifiesto sí produjeron muestras verificadas en esta ejecución.

### Entrenamiento de motores y persistencia observados

El evento `training-summary-ready` del mismo job registró:

- 30 idiomas base cubiertos por el entrenamiento y 30 idiomas verificados en el bundle de motores.
- 1.824 registros usados por el entrenamiento; el especialista reconstruyó su corpus con 1.824 documentos.
- Perfil estadístico: actualización incremental con una fuente nueva respecto del checkpoint reanudado.
- Modelo neuronal: reanudación incremental con una fuente nueva, 41.788 ejemplos acumulados y 3.748 puntos de código nuevos usados en esta actualización. El valor incremental no representa el total histórico del checkpoint.
- Especialista: preentrenamiento autosupervisado de nueve capas, reconstruido tras la expansión de fuentes.
- Siete artefactos cifrados; persistencia de checkpoint cifrado de 37.769.317 bytes y recuperación de ida y vuelta verificada.
- El almacenamiento remoto devolvió HTTP 401; se usó el fallback de caché cifrada de Actions. No se guardó checkpoint en texto plano ni se creó artefacto público.

### Límite de la evidencia

Este ciclo prueba adquisición y procesamiento real de las fuentes enumeradas, entrenamiento técnico de los motores y verificación del bundle. No prueba comprensión humana independiente: `independentGoldValidation=false`. El muestreo por idioma también es una cota de muestra de este ciclo, no una afirmación de que cada fuente completa haya entrado al entrenamiento. El nuevo ciclo sobre el commit `fd838570f4f05291e881eb6c911f523701ca699d` es la ejecución [48071849294](https://github.com/Methos48/desarrollo/actions/runs/48071849294), cuyo resultado debe registrarse por separado cuando termine.


## Reejecución verificada y estado real del entrenamiento — 2026-12-08 (actualización)

La ejecución privada [48071849294](https://github.com/Methos48/desarrollo/actions/runs/48071849294), commit `fd838570f4f05291e881eb6c911f523701ca699d`, terminó con éxito. El job `verify-and-train` completó los 13 pasos, incluidos build, regresiones de motores/checkpoints, adquisición de corpus, persistencia cifrada y comprobación de ausencia de salidas de entrenamiento en el repositorio.

### Adquisición y separación de datos

El log contiene 152 eventos `source-acquired-and-validated`, que cubren los 30 idiomas. La suma de muestras fue de **599.152 puntos de código**, separados en **449.137 para entrenamiento** y **150.015 para holdout**. La distribución por idioma coincide con la tabla de adquisición anterior: 20.000 puntos aproximadamente por idioma, con pequeñas diferencias debidas a límites por fuente y caracteres Unicode.

La adquisición fue real y verificable; no significa que las 152 fuentes completas se incorporaran al ajuste de parámetros en este ciclo.

### Resultado de los motores: checkpoint reutilizado, sin delta nuevo

El evento `training-summary-ready` informa:

- 30 idiomas en el bundle de motores.
- 1.824 registros/documentos disponibles en el checkpoint del especialista.
- Motor estadístico: `reused-unchanged-checkpoint`; 0 fuentes nuevas.
- Motor neuronal: `reused-unchanged-checkpoint`; 0 fuentes nuevas y 0 puntos de código adicionales usados en esta actualización. El checkpoint conservó 41.788 ejemplos acumulados.
- Especialista: `reused-unchanged-checkpoint`; no ejecutó nuevo preentrenamiento de corpus en esta actualización.
- `independentGoldValidation=false`.

La causa funcional del resultado sin delta es que el entrenador evita volver a entrenar los mismos identificadores de fuente que ya figuran en el checkpoint. Volver a descargar y validar una fuente ya conocida no la convierte en una fuente nueva. Para producir entrenamiento incremental real hacen falta nuevas fuentes CC0/dominio público verificadas, o una política de reentrenamiento de versiones de fuente que detecte cambios de contenido sin duplicar ejemplos.

Por tanto, **esta ejecución no se contabiliza como nuevo entrenamiento incremental**, aunque sí como adquisición y validación repetida de las 152 fuentes y como verificación de la integridad del bundle existente.

### Persistencia privada y bloqueo pendiente

El checkpoint cifrado se guardó y recuperó con round-trip verificado en la caché cifrada de GitHub Actions: AES-256-GCM, 37.769.317 bytes y `plaintextCheckpointPersisted=false`. La escritura en el repositorio privado remoto volvió a fallar con HTTP 401; la caché de Actions funcionó como fallback.

Para quitar este bloqueo, el propietario debe corregir el secreto `RUNTIME30_CHECKPOINT_STORE_TOKEN` en GitHub Actions con un token vigente que tenga permiso de lectura/escritura de Contents en el repositorio privado separado configurado en `RUNTIME30_CHECKPOINT_STORE_URL`. No compartir el token por chat. La clave de cifrado debe mantenerse estable para poder recuperar checkpoints previos; no rotarla sin un plan de migración de clave.

### Verificación de integración

La ejecución documental [48073046885](https://github.com/Methos48/desarrollo/actions/runs/48073046885) terminó con los cuatro jobs en `success`: integración morfosintáctica/semántica/pragmática, motores y checkpoints, adquisición/ledger y cobertura del registro de idiomas.

### Próximas acciones técnicas

1. Incorporar nuevas obras CC0/dominio público verificables a los idiomas con menor diversidad o cobertura efectiva; registrar URL, versión, licencia, idioma, hash y trazabilidad antes de permitir su entrenamiento.
2. Hacer que la detección incremental identifique versiones nuevas por hash de contenido y no solo por `sourceId`, conservando deduplicación y evitando reentrenar material idéntico.
3. Reanudar entrenamiento de los tres motores cuando existan documentos realmente nuevos y registrar por motor el delta de ejemplos, documentos y parámetros.
4. Completar evaluación Gold independiente por idioma y dimensión con adjudicación humana competente. No declarar comprensión hasta superar esos criterios.

**Estado:** adquisición de 152 fuentes en 30 idiomas verificada; integración verificada; entrenamiento incremental nuevo en esta reejecución: cero; persistencia remota: bloqueada por HTTP 401; comprensión Gold independiente: pendiente.

## Revalidación del registro autorizado vigente — 2026-12-08 16:17 UTC

La ejecución privada [48103464899](https://github.com/Methos48/desarrollo/actions/runs/48103464899), sobre el HEAD `6910b62efc04a57f592dc5f5a11584d1cea448b7`, terminó correctamente. Su log estructurado acredita:

- **141/141 fuentes** del registro autorizado vigente adquiridas, validadas y verificadas por el runtime.
- **30/30 idiomas base** presentes en la adquisición y en las sondas del bundle.
- **599.154 puntos de código** muestreados, con separación de muestras de entrenamiento/holdout por fuente.
- **1.692 registros/documentos** disponibles en el checkpoint estadístico/especialista.
- **18 variantes regionales** con sondas de runtime neuronal y especialista; 49 variantes del catálogo no tenían fuente exacta en este lote.
- **7 artefactos/checkpoints cifrados** incluidos en la transacción privada, con round-trip verificado.

### No hubo entrenamiento nuevo en esta revalidación

El mismo resumen indica expresamente:

- `engineTrainingExecuted.statistical=false`
- `engineTrainingExecuted.neural=false`
- `engineTrainingExecuted.specialist=false`
- `worksTrainedThisCycle=0`
- `neuralTrainingCodePointsUsed=0`
- Los tres motores usaron `reused-unchanged-checkpoint`.

Por tanto, este run acredita una nueva adquisición/validación de las 141 fuentes y la verificación del bundle existente, **no un nuevo ciclo de aprendizaje**. El entrenamiento real más reciente que sí reconstruyó los tres motores con el registro exacto de 141 fuentes sigue siendo el run [48102323183](https://github.com/Methos48/desarrollo/actions/runs/48102323183), descrito en `RUNTIME30_EXECUTION_STATUS_2026-12-08.md`: 1.692 registros estadísticos, 80.000 puntos de código neuronales, 78.311 ejemplos neuronales y 1.692 documentos de preentrenamiento especialista en nueve capas.

### Verificación técnica del HEAD actual

La ejecución [48103464785](https://github.com/Methos48/desarrollo/actions/runs/48103464785) terminó `success` con sus cuatro jobs: cobertura del registro, adquisición/ledger, morfología-sintaxis-semántica-pragmática-integración y motores/checkpoints. El run de entrenamiento también completó build, auditoría exacta de allowlist, regresiones y controles de privacidad. No se encontró artefacto público de corpus ni checkpoint en texto plano.

### Estado que no debe confundirse

- Adquisición vigente: 141/141 fuentes verificadas en el run 48103464899.
- Entrenamiento real vigente: acreditado por el run 48102323183; el run 48103464899 no añadió entrenamiento.
- Comprensión lingüística Gold independiente: no acreditada (`independentGoldValidation=false`).
- Persistencia privada remota: continúa bloqueada por HTTP 401; el fallback es caché cifrada de GitHub Actions, no almacenamiento remoto duradero.

Los registros históricos con 152/153 fuentes pertenecen a ejecuciones/allowlists anteriores y no sustituyen el registro autorizado vigente de 141 IDs. No deben sumarse como cobertura actual ni utilizarse para afirmar entrenamiento autorizado adicional.

## Actualización de implementación y controles — 2026-12-08

Esta sección registra cambios posteriores a los ciclos de entrenamiento descritos arriba. No reemplaza sus evidencias históricas ni atribuye resultados a un entrenamiento que no se haya medido.

### Revisión Gold ampliada

- La entrada de validación humana ahora separa diez dimensiones: morfología, sintaxis, sentido contextual, semántica, desambiguación contextual, relaciones semánticas, sintaxis compleja, expresiones idiomáticas, coherencia discursiva y pragmática.
- La matriz resultante es de 30 idiomas base por diez dimensiones: 300 celdas. El objetivo mínimo de 50 casos revisados por celda equivale a 15.000 casos, antes de exigir dos revisiones independientes y adjudicación.
- Se mantiene el bloqueo de acreditación: el intake no autentica por sí mismo identidad, competencia lingüística ni condición de hablante nativo. Por ello no acredita automáticamente ningún idioma ni libera paquetes Gold.

Cambios en `main`:
- `0ddb8bfba38d1e1aafc8c4f2282610c6618d1321`: amplía las dimensiones y calcula el total de celdas.
- `36298793b6cfa93af522c24cd0b6dcf456d1ff76`: añade aserciones explícitas para las 300 celdas.

### Cierre de la ruta de checkpoint público

La ruta heredada `run-runtime30-public-training-cycle.mjs` permitía escribir un checkpoint legible públicamente en `1/runtime30-checkpoints/checkpoint-bundle.json`. Esa conducta contradecía la autorización vigente, que prohíbe artefactos neuronales públicos, commits de checkpoints al repositorio y persistencia de texto fuente o checkpoints sin cifrar.

- Las funciones públicas heredadas de descarga, publicación y entrenamiento ahora terminan con `PUBLIC_CHECKPOINTS_DISABLED_BY_POLICY`.
- Las pruebas verifican que fallen antes de ejecutar operaciones de red, lectura o escritura.
- El flujo privado cifrado de `run-runtime30-private-training-cycle.mjs` no se ha sustituido ni debilitado.

Cambios en `main`:
- `ff683046412f0e78f7bf248e49fffc88ee9177eb`: cierra la ruta pública y reemplaza las pruebas que antes aprobaban la publicación en texto plano.
- `e06ec411a710d203f641fcb730e87ad01309f4c7`: normaliza la detección de ejecución CLI para Windows/macOS/Linux.

### Verificación local de estos cambios

Con Node.js 22.16.0 se ejecutaron conjuntamente las pruebas de entrada Gold y del ciclo público heredado: **7 aprobadas, 0 fallidas**. También se ejecutó el CLI heredado y se confirmó su salida de bloqueo con código de error `PUBLIC_CHECKPOINTS_DISABLED_BY_POLICY`.

Esta es una verificación local y acotada a esos dos conjuntos de pruebas. No equivale a compilar todo el proyecto ni a ejecutar la suite completa. Las ejecuciones de GitHub Actions disponibles para el commit anterior no validan por sí solas estos commits posteriores; al registrar esta actualización no había runs ni status checks asociados al HEAD editado.

### Registro de fuentes y límites del estado

La auditoría de los archivos de autorización en el HEAD revisado confirma que el registro y el snapshot de autorización contienen los mismos **142 source IDs** y abarcan los 30 idiomas base. Este conteo es una autorización de fuentes, no un conteo de descargas nuevas, palabras utilizables ni entrenamiento efectivo.

Los informes anteriores acreditan adquisición validada de 141 fuentes en una ejecución histórica y entrenamiento efectivo en otra ejecución anterior. No se suman esos datos a los 142 IDs actuales ni se afirma que el último ciclo haya incorporado nuevos parámetros: el detalle estructurado de muestras y del delta de entrenamiento del run más reciente no fue recuperable desde la interfaz de inspección utilizada.

### Estado honesto después de los cambios

- Soporte técnico/catalogación de los 30 idiomas: presente.
- Fuentes autorizadas en el snapshot vigente: 142 IDs, con representación de los 30 idiomas.
- Adquisición y entrenamiento por fuente en el ciclo más reciente: requiere evidencia detallada del log de ejecución; no se infiere del manifiesto.
- Evaluación Gold independiente: pendiente.
- Idiomas acreditados por comprensión humana independiente: **0 de 30**.
- Comprensión semántica general demostrada: no acreditada.

La ampliación de la matriz mejora la evaluación y el cierre de la ruta pública protege la política de checkpoints; ninguno de estos cambios, por sí solo, aumenta ni demuestra la comprensión lingüística del modelo.

## Visibilidad verificable del entrenamiento incremental por idioma — actualización RUNTIME-30

Se corrigió la propagación de métricas entre el entrenador, la envoltura de cifrado y el ciclo privado:

- El informe de entrenamiento sube a `runtime30-authorized-literature-training-report/1.19.0`.
- `trainingCodePointsByLanguage` registra cuántos puntos Unicode quedaron asignados a la partición de entrenamiento por cada idioma base, después de reservar las obras completas de holdout.
- `neuralTrainingByLanguage` ahora incluye exactamente 30 filas en cada ciclo incremental. Los idiomas sin datos neuronales nuevos aparecen con cero puntos, cero documentos y cero fuentes en el delta, sin desaparecer de la tabla.
- `neuralTrainingLanguageCount` cuenta solo los idiomas con puntos nuevos realmente usados por la red en ese ciclo; no cuenta filas vacías.
- La envoltura cifrada y `run-runtime30-private-training-cycle.mjs` propagan estas métricas, junto con los resultados por idioma de holdout estadístico y neuronal y la cobertura del especialista.
- GitHub Actions genera un resumen privado del job con las 30 filas, modos de ejecución de cada motor, totales y límites de evaluación. El resumen valida sumas, cobertura lingüística y cifrado antes de escribirse; no imprime texto fuente, fragmentos, rutas, IDs de obras ni checkpoints.

Pruebas nuevas y ampliadas:
- Verificación de las 30 filas por idioma y de la suma de los puntos de entrenamiento.
- Pruebas de propagación por la envoltura cifrada y el ciclo privado.
- Pruebas del resumen para detectar idiomas omitidos, sumas inconsistentes, métricas de delta incorrectas y checkpoints sin cifrado/verificación.
- La suite `test:runtime30:engines` incluye ahora `runtime30-training-summary.test.mjs`.

**Límite importante:** los puntos de entrenamiento y el NLL/top-1 de siguiente carácter son evidencias de adquisición y predicción ortográfica. No se consideran comprensión semántica ni validación Gold. El reporte continúa fijando `independentGoldValidation=false`.

La ejecución de entrenamiento automática #215, disparada por la integración de esta salida, estaba pendiente al momento de registrar esta actualización. Sus cifras de aprendizaje no se atribuyen hasta que el job termine y el resumen agregado se valide.

## Incidencia de regresión del orden del desglose por idioma y corrección — 2026-12-09

Las primeras ejecuciones CI posteriores a la incorporación de las 30 filas explícitas encontraron una incompatibilidad de orden en una prueba existente: el nuevo informe conservaba el orden del catálogo de idiomas, mientras la prueba de integración ya esperaba orden alfabético. El contenido y los conteos de las 30 filas estaban presentes; la aserción de orden fallaba.

- Run #215 (`48208431306`) falló en la suite de motores antes de iniciar adquisición/entrenamiento. El log identifica una única aserción fallida en el test de entrenamiento multi-fuente: orden alfabético esperado frente a orden del catálogo real.
- Run #519 (`48208715905`) confirmó el mismo problema en los grupos de adquisición/ledger y de motores; los grupos de morfología-sintaxis-semántica-pragmática y registro/cobertura terminaron correctamente.
- Corrección en `fef46d5ac76d3d918f8954f13218d5d2f46e7b93`: el desglose siempre incluye los 30 idiomas, ordenados alfabéticamente de forma determinista. No se eliminan filas, no se relajan las pruebas y los idiomas sin delta neuronal siguen apareciendo con ceros explícitos.

### Reintento de entrenamiento y estado CI

El commit `fef46d5ac76d3d918f8954f13218d5d2f46e7b93` mantiene el marcador `RUNTIME30-RETRAIN-NEURAL`, por lo que la ejecución privada #220 (`48209011241`) está configurada para reconstruir el modelo neuronal utilizando el corpus autorizado y el presupuesto aprobado. Al registrar esta nota, #220 estaba pendiente detrás de la ejecución previa #218, y la verificación #523 (`48209011330`) también estaba pendiente. No se atribuyen a #220 nuevos ejemplos, fuentes entrenadas ni parámetros hasta que termine satisfactoriamente y emita el resumen privado.

La corrección cambia la presentación determinista del informe, no el corpus ni los pesos neuronales. La reconstrucción pedida solo contará como entrenamiento cuando el flujo cifrado confirme `engineTrainingExecuted.neural=true`, delta neuronal por idioma y persistencia cifrada con round-trip verificado. La validación Gold independiente continúa pendiente.


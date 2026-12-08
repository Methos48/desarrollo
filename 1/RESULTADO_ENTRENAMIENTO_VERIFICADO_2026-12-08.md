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

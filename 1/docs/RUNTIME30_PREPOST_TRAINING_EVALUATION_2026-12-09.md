# RUNTIME-30 — evaluación comparable antes/después del entrenamiento

**Fecha:** 2026-12-09  
**Ámbito:** `Methos48/desarrollo`, rama `main`, carpeta `1/`.

## Qué se añadió

El entrenador conserva referencias inmutables a los checkpoints estadístico y neuronal previos y calcula métricas posteriores usando particiones reservadas de obras completas. La comparación se hace sobre el mismo conjunto de obras y, para la red neuronal, sobre la misma submuestra determinista acotada (máximo 6.000 puntos de código Unicode).

La línea base anterior solo se acepta cuando el checkpoint anterior no contiene ninguna de las fuentes reservadas actuales y dispone de todos los tags de idioma necesarios. Si hay solapamiento, ausencia de modelo compatible o tags ausentes, el reporte marca la comparación como `after-only` y registra el motivo; no fabrica un valor “antes”.

## Métricas comparables

### Motor estadístico

Se comparan, por idioma y con promedio macro de igual peso:

- exactitud Top-1 de identificación/ranking ortográfico de perfiles;
- recall Top-3;
- margen de puntuación entre el primer y segundo perfil.

Estas métricas evalúan perfiles de n-gramas de caracteres. No miden significado, sintaxis ni comprensión contextual.

### Motor neuronal

Se comparan, por idioma y con promedio macro:

- pérdida logarítmica negativa (NLL) de predicción del siguiente punto de código;
- exactitud Top-1 del siguiente punto de código.

La NLL menor es mejor. Esta medición no constituye una prueba de comprensión semántica ni de generación lingüística general. La comparación adicional está limitada a una submuestra común para no multiplicar descontroladamente el coste del holdout completo que el pipeline ya ejecuta.

La versión neuronal 0.5.0 reduce las clases calculadas durante cada actualización con 256 negativos uniformes deterministas por objetivo (más el objetivo positivo), sin eliminar entradas del vocabulario. Si el vocabulario alcanza 8.192 puntos, se calculan 257 logits por ejemplo en lugar de 8.192. La NLL de entrenamiento se etiqueta por su objetivo y no se confunde con una NLL exacta histórica. El harness de holdout mantiene softmax exacta sobre todo el vocabulario para la evaluación interna e independiente.

### Motor especialista

El reporte declara `not-measured` en la comparación pre/post actual. El checkpoint especialista conserva hipótesis distribucionales autosupervisadas de nueve capas (morfología, sintaxis, relaciones gramaticales, semántica, relaciones semánticas, pragmática, pragmática cultural, modismos y ambigüedad); esas características no son análisis revisados ni etiquetas de verdad. La cobertura de características, el número de observaciones y la ejecución del runtime no deben presentarse como precisión lingüística.

El siguiente bloque necesario es una matriz de casos propia por idioma/tag y capa que incluya entradas ordinarias, negativas, ambiguas, adversariales y abstenciones. El harness `runtime30-live-evaluation.ts` ya ejecuta casos proporcionados por el llamador y separa los casos externos del conjunto de entrenamiento, pero esta matriz aún no está conectada al ciclo privado de entrenamiento. Por tanto, **no se declara que la evaluación adversarial integral de 30 idiomas esté terminada**.

## Ampliación del aprendizaje subléxico — 2026-12-09

Se amplió el extractor propio del motor especialista en la capa de morfología para conservar señales subléxicas con posición explícita:

- n-gramas de grafemas extendidos Unicode de anchura 2 a 5, segmentados con UAX #29 / Unicode 18.0.0 propio;
- candidatos marcados como prefijo, internos o sufijo;
- buckets de longitud de token;
- señales de secuencias CJK/Thai reutilizando la segmentación determinista existente;
- agregación por documentos y obras independientes, con límite de 20.000 features por idioma/capa y retención compacta de 256;
- claves SHA-256; el texto de subpalabras no se serializa en el checkpoint.

El mismo extractor de perfiles se utiliza al preentrenar y al comparar texto en runtime. La tokenización se apoya en el segmentador propio UAX #29 / Unicode 18.0.0, así que las marcas combinantes, secuencias índicas, sílabas Hangul y secuencias ZWJ se mantienen como grafemas completos. El esquema de checkpoint existente se mantiene: las nuevas features se agregan a la capa `morphology` y sus claves siguen siendo hashes.

Esta es una ampliación real de la señal subléxica aprendida a partir de corpus autorizados, pero **no es BPE, no es un segmentador morfológico supervisado y no prueba límites de morfema correctos**. Los candidatos pueden reflejar ortografía, flexión, derivación o coincidencias de caracteres. Deben permanecer como evidencia distribucional provisional. La prueba nueva cubre fragmentos iniciales, internos y finales, soporte entre obras y ausencia de texto literal en el checkpoint; CI debe aprobar antes de considerarla verificada.

## Qué no se debe confundir

- Una fuente autorizada en el registro no significa que ya haya sido descargada.
- Una fuente descargada no significa que sus derechos, hash, integridad y normalización hayan superado la auditoría del ciclo.
- Un checkpoint guardado no demuestra que los pesos o perfiles cambiaron.
- Un cambio en ejemplos, documentos u observaciones no demuestra mejora de calidad.
- Build, CI, ejecución de tres motores y cobertura técnica no equivalen a comprensión lingüística.
- El preentrenamiento especialista no debe convertirse en parseo de producción sin los recursos exactos y controles definidos.

## Arquitectura observada y límite actual

El motor neuronal propio sigue siendo un predictor de siguiente punto de código con ventana contextual de ocho puntos de código y embeddings de carácter/idioma/posición. La versión 0.5.0 usa importance-corrected sampled softmax durante el entrenamiento: conserva el vocabulario completo (hasta 8.192 clases), pero calcula el gradiente del objetivo y 256 negativos uniformes deterministas (257 candidatos por ejemplo cuando el vocabulario está lleno). En ese caso, el número de clases de salida calculadas por ejemplo baja de 8.192 a 257 (31,88× menos). La corrección de logits usa la probabilidad exacta de inclusión sin reemplazo, (K−1)/(V−1). El historial del checkpoint registra el objetivo por época, negativos y clases calculadas; los checkpoints v4 anteriores, sin ese historial, siguen siendo legibles.

La predicción de runtime y las evaluaciones holdout siguen calculando softmax exacta sobre todo el vocabulario. La pérdida de entrenamiento sampled-softmax no se compara directamente con una pérdida de época exacta anterior; las comparaciones pre/post siguen usando NLL exacta en los holdouts comunes. Esta optimización reduce el coste de entrenamiento sin recortar la cobertura de escritura ni cambiar la métrica independiente.

Todavía no existe un vocabulario neuronal independiente de palabras/subpalabras ni objetivos neuronales supervisados para morfología, sintaxis o semántica. El motor estadístico sigue siendo un perfil de n-gramas de caracteres. El motor especialista extrae señales distribucionales, no análisis lingüísticos completos.

No se han incorporado código, modelos ni pesos neuronales de terceros. Este cambio no aumenta por sí solo la arquitectura lingüística neuronal: añade medición comparable para que el siguiente cambio arquitectónico pueda demostrar si mejora y no solo si ejecuta más pasos.

## Fuentes, derechos y privacidad

El registro canónico inspeccionado contiene **156 entradas autorizadas para 30 idiomas base** y el snapshot de autorización corresponde al registro del 2026-12-09. Esto acredita el alcance declarado de la allowlist, no la adquisición completa en esta ejecución. Cada obra debe superar la validación individual de licencia/dominio público, jurisdicción, identidad, procedencia, hash bruto, hash del texto normalizado y partición sin fuga. Las fuentes con incertidumbre deben permanecer en cuarentena.

Los checkpoints y reportes de entrenamiento se generan fuera del repositorio. El wrapper de producción exige cifrado AES-256-GCM y verifica la lectura de vuelta del checkpoint cifrado. Si el almacén privado no está disponible, el flujo puede usar el fallback cifrado de GitHub Actions Cache; ese fallback no debe describirse como una verificación del repositorio privado de destino.

## Estado de ejecución observado durante esta intervención

- La ejecución #310 se detuvo antes de adquirir corpus: una regresión del esquema especialista (expectativa 1.8.0 frente a checkpoint 1.7.0) hizo fallar el bloque de pruebas.
- Las correcciones posteriores actualizaron la migración del checkpoint y la trazabilidad de los source IDs del motor especialista.
- La ejecución #311 pasó su auditoría de allowlist, build, regresiones de motor/checkpoint, herramientas PDF/OCR y pruebas de persistencia cifrada; la etapa de adquisición/entrenamiento seguía en curso durante la inspección. No se toma como resultado terminado.
- El comparador pre/post se añadió después. Su primera verificación encontró un error de referencia de variable en el reporte neuronal; se corrigió, pero el commit correctivo todavía debe superar CI.
- **No se dispone todavía de cifras de aprendizaje antes/después ni de una confirmación del checkpoint final de esa adquisición.** Hasta recibirlas, el número de fuentes entrenadas, el delta de pesos/perfiles y la mejora lingüística quedan sin acreditar.

## Criterio para declarar mejora

Una ejecución futura solo podrá afirmar mejora si aporta simultáneamente: checkpoint anterior y posterior con hashes, fuentes nuevas aceptadas y disjuntas del holdout, flags `engineTrainingExecuted` verdaderos para los motores que cambiaron, unidades de entrenamiento añadidas, comparación antes/después por idioma y ninguna degradación crítica oculta por el promedio. Para el motor especialista se necesita además la evaluación de casos lingüísticos, no solo el conteo de features.


## Migración especialista 1.9.0 — 2026-12-09

Las nuevas señales subléxicas cambian la extracción de features del especialista. Por ello el checkpoint pasa a `runtime30-specialist-corpus-pretraining/1.9.0`; un checkpoint 1.8.0 se acepta como entrada anterior y se reconstruye, no se reutiliza como perfil especialista actualizado. La siguiente ejecución marcada `RUNTIME30-FULL-RETRAIN` reconstruye además los motores estadístico y neuronal a partir de las fuentes vigentes, para que el ciclo genere un punto de comparación posterior coherente. No se presupone ningún resultado antes de completar CI, adquisición, entrenamiento y round-trip cifrado.


La tokenización especialista 1.9.0 usa grafemas extendidos completos como unidades para los n-gramas subléxicos; evita cortar un grafema en marcas combinantes o secuencias de unión. La comprobación sintética de ocho escrituras/secuencias verifica límites técnicos UAX #29, no exactitud de palabras ni comprensión.


## Ajuste de coste de holdout — 2026-12-10

Para limitar el coste de softmax exacta de vocabulario completo (hasta 8.192 clases), el holdout interno y el holdout independiente de obra completa usan ahora un presupuesto de hasta 24.000 puntos Unicode cada uno, equilibrado primero por idioma y después por fuente. Con 30 idiomas, equivale a un máximo aproximado de 800 puntos por idioma y pasada. Se mantienen la separación por obra, la prohibición de fuga, la métrica NLL exacta y el reporte por idioma. El menor tamaño reduce el coste de cómputo previsto, pero puede aumentar la variación estadística de NLL/Top-1; no constituye validación Gold.

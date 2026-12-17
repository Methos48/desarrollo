# RUNTIME-30 execution audit and safeguards — 2026-12-10

## Evidence from the latest completed training cycles

The owner-controlled allowlist contained **156 approved source IDs**. The completed acquisition log for workflow run `48462045334` (job `148864665689`) reports **135 acquired and runtime-validated sources** and 21 failures. All 21 failures were Project Gutenberg records with `SOURCE_NETWORK_RETRIES_EXHAUSTED`; no rights, hash, title, author, or language failure was reported for those IDs. This is an acquisition outage cohort, not evidence that the sources were legally invalid.

Failed source IDs:

- `project-gutenberg-da-hans-raaskov-41956`
- `project-gutenberg-da-det-graa-hus-12987`
- `project-gutenberg-da-stuk-12698`
- `project-gutenberg-el-erga-poiimata-pez-34169`
- `project-gutenberg-el-ai-dyo-diathikai-32796`
- `project-gutenberg-es-don-quijote-2000`
- `project-gutenberg-fr-voyage-centre-terre-4791`
- `project-gutenberg-it-divina-commedia-1012`
- `project-gutenberg-nl-specialiteiten-10664`
- `project-gutenberg-no-sult-30027`
- `project-gutenberg-pt-papeis-avulsos-57001`
- `project-gutenberg-ro-nuvele-64597`
- `project-gutenberg-ro-povesti-62916`
- `project-gutenberg-da-pelle-eroboreren-76563`
- `project-gutenberg-da-samlede-vaerker-24486`
- `project-gutenberg-el-poios-fo-34133`
- `project-gutenberg-ro-poezii-35323`
- `project-gutenberg-sv-mor-i-sutre-17015`
- `project-gutenberg-sv-elsa-52966`
- `project-gutenberg-sv-nyarsafton-50112`
- `project-gutenberg-sv-forvillelser-21862`

The 135 acquired sources were partitioned into **107 training works** and **28 whole-work holdouts**. The holdout covered only **28/30 base languages**; Danish (`da`) and Romanian (`ro`) did not have an independent held-out work because the acquisition inventory had only one work in each. The source-level summary therefore must not be described as a complete 30-language independent evaluation.

### Actual work done in run 48462045334

| Measure | Recorded result |
|---|---:|
| Statistical records added | 1,296 |
| Neural next-codepoint examples added | 282,863 |
| Neural code points used | 284,117 / 300,000 budget |
| Specialist training documents | 1,284 |
| Specialist subword observations | 850,851 |
| Distinct stored hashed subword features | 273,169 |
| Specialist language profiles trained | 30 |
| Specialist layers | 9 |

All three engines executed in that cycle. These counts prove that the cycle updated training artifacts; they do not, on their own, prove better linguistic capability.

### Comparable pre/post results from the same run

The same deterministic subset of the independent-source holdout was evaluated before and after training, but only in 28 languages:

| Metric | Before | After | Interpretation |
|---|---:|---:|---|
| Statistical independent holdout Top-1 | 96.43% | 92.86% | Regressed |
| Statistical independent holdout Top-3 | 100% | 100% | Unchanged |
| Neural next-codepoint Top-1 | 13.97% | 15.53% | Improved on aggregate |
| Neural NLL (lower is better) | 3.699 | 4.302 | Regressed |

The neural Top-1 comparison was mixed at language level (16 improved, 6 degraded, 6 unchanged); the comparable neural NLL worsened in all 28 evaluated languages. Statistical Top-1 also regressed. The run is therefore **not a global quality improvement**. The specialist engine's checkpoint stores self-supervised distributional hypotheses; it had no adjudicated ordinary/ambiguous/adversarial output evaluation in this run.

### Subsequent cycle 48463818009

The next cycle reports:

- 135/156 sources acquired and runtime validated;
- 0 new statistical records, 0 new neural examples, 0 specialist training documents;
- all three engines reused unchanged checkpoints;
- 28/30 independent holdout language coverage;
- `independentGoldValidation=false`.

Its green workflow status means acquisition, runtime checks and encrypted checkpoint round-trip completed. It does **not** mean fresh learning happened. The training summary now has an explicit `newLearningApplied` indicator to make this distinction visible.

## Changes in this patch

1. **Project Gutenberg ODU mirror routing.** The previous ODU URL used `/gutenberg-epub/epub/{id}/pg{id}.txt`, which did not match the currently listed ODU main collection. The resolver now uses the documented ODU `/gutenberg/{d1}/{d2}/{d3}/{d4}/{id}/{id}-0.txt` layout and falls back to the official Waterloo mirror before PGLAF. The curl validator checks the four shard digits and the ebook ID in the filename; the PGLAF `/cache/epub/{id}/pg{id}.txt` fallback remains pinned. Existing title, author, language, ebook-ID, territorial-rights, size and hash validation remains in place.
2. **Mirror diagnostics.** The acquisition log now records text-free failure codes per failed rsync mirror and the ODU HTTPS fallback, while keeping permanent identity/integrity failures fatal.
3. **Checkpoint quality acceptance gate.** When enabled in the private-training workflow, newly trained candidates must have comparable independent-source pre/post evaluations covering all 30 base languages in both statistical and neural engines. The gate rejects negative Top-1/Top-3 statistical deltas, negative neural Top-1 deltas, positive neural NLL deltas, and any per-language regression. It runs before the new checkpoint is pushed. A cycle that reuses checkpoints is not relabelled as new training.
4. **Regression tests.** Tests cover the ODU route, wrong ODU shards/ebook IDs, incomplete 30-language holdouts, metric regression and checkpoint reuse.
5. **Training summary clarity.** `newLearningApplied` and `prePostQualityGateRequired` are emitted separately from workflow completion status.

## Persistence and security observations

The most recent completed cycle used AES-256-GCM and verified encrypted checkpoint round-trip. The job log also records that the configured remote private-store push returned HTTP 401 and the workflow fell back to the encrypted GitHub Actions cache. It explicitly reports `destinationPrivacyVerifiedByStore=false`. Therefore this audit does **not** claim that the dedicated private checkpoint destination accepted the checkpoint; only the encrypted Actions-cache fallback and its round-trip were verified. The prior checkpoint remains protected from replacement when the quality gate fails.

## Model and evaluation limitations still open

- The neural engine is a next-codepoint prediction model, not a general semantic language model.
- The specialist corpus checkpoint aggregates hashed distributional/co-occurrence features and grapheme n-grams. Its nine named layers are not, by themselves, validated morphological analyses, syntax trees, semantic interpretations or pragmatic judgments.
- Specialist ordinary, ambiguous and adversarial case evaluation is still unimplemented.
- Independent human-reviewed gold evaluation is still false/unavailable.
- Regional locale routing/training has separate internal coverage, but this cycle does not establish independent gold accuracy for every regional variant.
- A workflow green check, runtime reconstruction check, acquired source count, checkpoint hash, encryption round-trip or larger vocabulary must never be reported as language-learning improvement without comparable outcome metrics.

## Completion accounting

No overall completion percentage is assigned in this audit. The available evidence measures acquisition, training execution and specific holdout metrics, but it does not provide a defensible denominator for completing genuine linguistic competence across all 30 languages and their regional varieties.


## Follow-up acquisition correction: live mirror file naming

A live inspection of the official University of Waterloo Gutenberg mirror showed that Danish work #41956 is published as `41956-0.txt` under `/gutenberg/4/1/9/5/41956/`; the previous hard-coded `-8.txt` variant is absent for that work. The adapter now prefers UTF-8 `-0.txt`, adds the listed Waterloo HTTPS mirror as a second transport, and retains PGLAF as the third fallback. Exact ebook ID, shard path, UTF-8, title, author, language, territorial-rights, size and hash checks remain mandatory. No allowlist entry or rights record was altered.


## Baseline-compatible whole-work holdout selection

The prior deterministic selector chose a holdout solely by a language/source hash. With full Romanian acquisition, it could select `common-voice-sentence-collector-ro`, even though the previous checkpoint had already trained on that only Romanian work. That makes Romanian pre/post metrics incomparable and blocks checkpoint acceptance despite recovering additional Romanian Gutenberg books.

The selector now receives the previous checkpoint source ledgers, normalizes versioned IDs to source IDs, and deterministically prefers a whole work absent from the old checkpoint in each language. If no such work exists, it reports baseline-compatible holdout coverage as unavailable rather than claiming a valid comparison. Regression tests cover the Romanian case and the all-sources-already-trained case. This changes only evaluation partitioning; no corpus permissions or source identities are changed.


## Shared Brazilian rights-proof transport fallback

The latest acquisition run validated 135/156 sources and quarantined 21 Project Gutenberg works. Gutenberg verifies Brazilian territorial public-domain status before requesting a book mirror; all affected works share the owner-pinned Planalto statute URL. A shared legal-proof transport outage can therefore block Gutenberg before ODU/Waterloo/PGLAF is reached. The proof helper now retries Planalto with a short bounded policy and, only on retryable network/HTTP availability failures, retrieves the original publication of Lei 9.610/1998 from the official Câmara dos Deputados host. It rechecks the law identity, Article 41, the 70-year term and death wording. Invalid content, redirects, encoding errors and rights contradictions remain fatal. The allowlist's canonical proof URL and per-work territorial dates are unchanged; retrieved provider, URL and SHA-256 are recorded in private provenance.

## Corrected baseline-aware holdout ordering

The previous selector applied base-locale preference before excluding previously learned works. For Romanian, this hid newly acquired Gutenberg sources behind the already-trained Common Voice base-locale source. The selector now excludes prior-checkpoint sources across the entire language first, then prefers a base-locale source among the unseen works. It falls back to old sources only when no unseen work exists and reports baseline compatibility separately.


## Estado de recuperación y reentrenamiento — 2026-12-10 09:27 UTC

### Correcciones confirmadas en el código

- La validación de la prueba jurídica de Lei 9.610/1998 corrige los escapes de expresión regular. Mantiene los requisitos de identificar la ley, el artículo 41, el término de 70 años y la referencia al fallecimiento.
- Si un espejo oficial de Gutenberg devuelve un archivo con cabecera ausente o metadatos de otra obra, ese payload se rechaza y el adaptador continúa con los endpoints HTTPS oficiales fijados. El contenido sigue obligado a coincidir con título, autor, idioma, ID y aviso de redistribución; una respuesta incorrecta nunca entra al entrenamiento.
- La puerta del ciclo privado exige contadores positivos de nuevos registros estadísticos, ejemplos neuronales o documentos especialista para cualquier motor que se marque como ejecutado. Un ciclo de reutilización sin delta ya no puede reportarse como aprendizaje nuevo.
- Los holdouts independientes se seleccionan evitando, cuando existe alternativa, obras que ya estaban presentes en el checkpoint anterior. La línea base solo se declara comparable si cubre los 30 idiomas.

### Estado de CI y entrenamiento al registrar esta actualización

- La allowlist vigente mantiene 156 IDs de fuente para los 30 idiomas base; no se añadieron permisos ni se amplió la lista durante la reparación.
- La auditoría de registro, el build TypeScript y las suites paralelas de registro/cobertura e integración morfosintáctica-semántica ya habían pasado en el commit de recuperación previo.
- Se ejecutaron suites de motores con 207/207 pruebas aprobadas en la revisión inmediatamente anterior. Posteriormente se añadieron guardas para bloquear ciclos sin aprendizaje y pruebas de recuperación de espejos; la suite completa del HEAD final aún debe confirmar todas esas adiciones.
- La adquisición anterior alcanzó varias fuentes de árabe, bengalí, checo, danés, alemán y griego con hashes SHA-256 registrados, pero abortó ante un archivo Gutenberg danés cuyo encabezado no coincidía. Esos bytes quedaron rechazados y no se atribuyen a entrenamiento aceptado.
- El siguiente evento de entrenamiento se fuerza a reconstruir estadístico, neuronal y especialista desde las versiones vigentes de las fuentes aprobadas. Hasta que se publique el resumen final con indicadores de ejecución de motores, deltas positivos, evaluación pre/post y persistencia cifrada verificada, no se declara un nuevo entrenamiento completado ni una mejora de calidad.
- El fallback de almacenamiento remoto sigue sujeto a verificación independiente: AES-256-GCM y round-trip cifrado no prueban que el almacén privado remoto haya aceptado el checkpoint.

No se asigna porcentaje global de competencia lingüística: la adquisición, el entrenamiento, la evaluación por idioma/variante y la mejora de capacidad tienen denominadores diferentes y todavía no existe un resultado completo de este ciclo que permita combinarlos.

## Corrección de recuperación de espejos HTTPS Gutenberg — 2026-12-10

El ciclo de entrenamiento 48515361157 superó auditoría de allowlist, build, suites de motores/integración y prueba del ciclo cifrado, pero falló durante adquisición en la obra griega `project-gutenberg-el-erga-poiimata-pez-34169`. El registro indicó `SOURCE_FORMAT_INVALID`: el espejo ODU entregó un payload sin el marcador de inicio Project Gutenberg. El fallo abortó el lote y canceló otras adquisiciones simultáneas; no se atribuye aprendizaje nuevo a este ciclo.

La inspección de la edición canónica de Gutenberg #34169 confirmó que su cabecera identifica el título griego, Kostas Krystalles, idioma Greek y ebook #34169, e incluye el marcador de inicio esperado. El defecto estaba en el tratamiento de respuestas defectuosas de espejos HTTPS: el adaptador ya reintentaba errores de red y rechazos de metadatos, pero trataba `SOURCE_FORMAT_INVALID` como fatal inmediatamente en el primer espejo.

La corrección ahora rechaza el payload malformado y continúa exclusivamente por ODU, Waterloo y PGLAF HTTPS fijados en el adaptador. Cada candidato debe volver a superar la validación exacta de título, autor, idioma, ID y aviso de licencia. Si todos devuelven payloads malformados, el adaptador termina con `SOURCE_FORMAT_INVALID`; no usa la página de catálogo, no acepta bytes no verificados y no relaja la evidencia territorial.

Los errores de licencia (`SOURCE_LICENSE_UNVERIFIED`), metadatos de otra obra, denegación de acceso y errores de integridad siguen siendo fatales. Se añadió una regresión específica para el ebook griego #34169 que simula ODU malformado seguido de Waterloo correcto, además de una comprobación que rechaza el caso en que los tres espejos devuelven contenido inválido. La prueba de derechos se mantiene fatal y no habilita el fallback.

La corrección y las pruebas se ejecutan en un nuevo ciclo completo forzado. Hasta que ese ciclo termine, publique deltas positivos de los motores y presente evaluación pre/post comparable, no se afirmará que se completó el reentrenamiento ni que mejoró la calidad lingüística.

 
## Corrección de nombres abreviados en cabeceras Gutenberg — 2026-12-10

La auditoría de la fuente autorizada `project-gutenberg-ro-nuvele-64597` confirmó que su ficha oficial y su texto canónico son coherentes: título *Nuvele*, idioma rumano, eBook #64597 y autor escrito en la cabecera del TXT como `I. L. Caragiale`, mientras la allowlist registra el nombre completo `Ion Luca Caragiale`. El comparador anterior aceptaba iniciales cuando el nombre esperado estaba abreviado, pero no cuando el encabezado observado abreviaba un nombre esperado completo. Por eso clasificó erróneamente esa obra correcta como `SOURCE_METADATA_MISMATCH` después de agotar los espejos.

Se corrige `authorIdentityMatches` para aceptar la equivalencia inicial/nombre completo en ambos sentidos, conservando el consumo único de cada token. La regresión positiva usa exactamente `I. L. Caragiale`; la negativa cambia la inicial central a `M.` para comprobar que un nombre parecido no se acepta. Título, idioma, ID de eBook, licencia, aviso de redistribución, procedencia y comprobación territorial permanecen intactos. No se modifica la allowlist.

El ciclo ya activo `48522604572` usa el commit anterior y no incorpora este cambio. El commit siguiente queda destinado a la siguiente ejecución en cola para recuperar esta obra autorizada además de las demás fuentes válidas.


## Corrección de olvido entre idiomas en el entrenamiento neuronal incremental — 2026-12-10

La ejecución `48522604572` validó 154 obras, completó una partición sin fugas con 124 fuentes de entrenamiento y 30 obras independientes de holdout, ejecutó el perfil estadístico, entrenó 1.488 documentos del especialista en nueve capas y añadió 365.160 ejemplos al checkpoint neuronal. El candidato se rechazó correctamente en la puerta pre/post: al menos una métrica independiente de los 30 idiomas retrocedió. No se persistió ni se declara como checkpoint aceptado.

La inspección del bucle SGD mostró que cada lote de un idioma actualizaba embeddings de caracteres, embeddings posicionales y pesos/sesgos de salida compartidos por todos los idiomas. En una actualización incremental con fuentes nuevas de solo una parte de los idiomas, eso podía modificar predicciones de idiomas que no habían recibido datos nuevos (olvido catastrófico entre idiomas).

Se implementa el modo `language-adapters-only` para la continuación desde checkpoint: mantiene congelados los pesos compartidos y actualiza solamente el vector adaptador del idioma de cada documento nuevo. La tasa efectiva decae en función de las épocas ya acumuladas (`learningRate / (1 + min(previousEpochs, 12))`). El entrenamiento inicial conserva `all-parameters`. El ledger de fuentes, los contadores de datos nuevos y las evaluaciones exactas de softmax no cambian. Se incorporan pruebas que verifican que el adaptador del idioma con datos nuevos sí cambia y que embeddings, posiciones, pesos/sesgos compartidos y adaptadores de idiomas sin datos permanecen idénticos.

La aceptación sigue exigiendo evaluación independiente comparable y ausencia de regresión en cada idioma. Esta corrección aún debe superar CI y una nueva ejecución real; no se declara como mejora validada antes de obtener esos resultados.


## Recuperación de codificación inválida de espejos Gutenberg — 2026-12-10

La ejecución `48524956928` terminó fallando antes de arrancar los motores: 148 fuentes fueron adquiridas y validadas; 153 de 156 llegaron a iniciarse. *Don Quijote* (ES) agotó reintentos de red. La causa fatal fue `SOURCE_ENCODING_INVALID` para `project-gutenberg-da-samlede-vaerker-24486` (Samlede Værker, Første Bind, DA): el adaptador de rsync intentó decodificar con UTF-8 estricto y abortó el lote completo. Otras tres fuentes en curso quedaron registradas como canceladas por ese aborto. No hubo ejecución estadística, neuronal ni especialista en ese ciclo, ni se emitió un nuevo checkpoint.

La corrección trata los bytes no UTF-8 como un candidato de transporte inválido, no como contenido autorizado: rechaza la réplica de rsync y prueba ODU, Waterloo y PGLAF por HTTPS, en ese orden. Un espejo HTTPS que responde con bytes no UTF-8 también se rechaza y el adaptador continúa al siguiente. Si los tres espejos oficiales proporcionan contenido con codificación inválida, la obra concluye como `SOURCE_FORMAT_INVALID` y queda en cuarentena; el lote puede continuar con el resto de las fuentes. No se aceptan esos bytes ni se sustituyen por texto de catálogo.

Se añadieron regresiones para: (1) rsync no UTF-8 seguido de ODU correcto para la obra danesa exacta #24486; (2) ODU HTTPS no UTF-8 seguido de Waterloo válido; (3) los tres espejos HTTPS no UTF-8, que deben terminar en `SOURCE_FORMAT_INVALID`. Los controles de título, autor, idioma, número de ebook y aviso de licencia se mantienen sin cambios. Los errores de derechos, integridad, host no autorizado y cancelación siguen siendo fatales cuando corresponda.


## Fallback de último recurso a la URL de texto canónica fijada en allowlist — 2026-12-10

Después de los tres espejos oficiales, la adquisición Gutenberg intenta ahora la URL de texto `source.sourceUrl` ya fijada por la entrada exacta de la allowlist. Solo se usa HTTPS con host permitido; no se solicita la ficha de catálogo. El texto directo sigue obligado a pasar UTF-8 estricto, cabecera exacta (título, autor, idioma, ID) y aviso de redistribución antes de aceptar cualquier byte.

Se incluyen dos pruebas: *Don Quijote* (#2000) se recupera desde la URL canónica propietaria después de 404 en ODU, Waterloo y PGLAF; *Voyage au Centre de la Terre* (#4791) verifica la ruta alternativa `/ebooks/4791.txt.utf-8` y su redirección HTTPS dentro del mismo host permitido. El registro de 156 fuentes y sus permisos no cambia.


## Resultado real de entrenamiento y selección de adaptadores — 2026-12-10

La ejecución `48527059800` completó la adquisición de las 156/156 fuentes de la allowlist en los 30 idiomas y ejecutó los tres motores. El motor estadístico incorporó 1.524 registros. El motor neuronal llegó a 375.256 ejemplos acumulados (6 épocas, vocabulario de 3.885 y 256 negativos por ejemplo); el especialista entrenó 1.512 documentos en las nueve capas. La actualización neuronal incremental usó `language-adapters-only` con tasa efectiva 0,005.

La evaluación estadística independiente pasó de 28/30 a 29/30 aciertos top-1 (top-3 se mantuvo en 30/30). En la evaluación neuronal comparable (3.130 ejemplos), la media de NLL mejoró de 4,24299 a 4,23331 y la precisión top-1 de 0,15041 a 0,15137; aun así, aparecieron regresiones por idioma: NLL en da/el/fr/it y precisión top-1 en da/el/fr/sv. La puerta pre/post rechazó el candidato; no se aceptó ni persistió checkpoint nuevo. Esos contadores describen entrenamiento procesado, no aprendizaje aceptado.

Se implementa selección de adaptadores con el mismo holdout independiente por idioma: tras proponer un adaptador nuevo, se compara con el checkpoint anterior en NLL y precisión top-1. Si cualquiera empeora, solo ese vector adaptador se restaura; los otros idiomas mantienen los cambios que no retroceden. La selección verifica que embeddings, posiciones, pesos y sesgos compartidos no se muevan y que los adaptadores sin documentos nuevos permanezcan idénticos. Se registran ejemplos procesados, retenidos, revertidos y sin cambio. La puerta de nuevo aprendizaje usa únicamente ejemplos retenidos; si todos los adaptadores se revierten o no cambian, rechaza el ciclo como ausencia de nuevo aprendizaje.

También se incorpora como última ruta la URL HTTPS de texto directo ya fijada para cada obra Gutenberg en la allowlist, tras ODU/Waterloo/PGLAF, manteniendo comprobaciones UTF-8, obra exacta y licencia. No se añaden fuentes ni se cambian derechos.


## Corrección de regresiones del CI tras introducir selector neuronal y URL canónica — 2026-12-10

El CI del commit `21e1ccf` no inició adquisición ni entrenamiento. Falló durante las pruebas previas: el test importaba un nombre anterior del selector neuronal, y tres pruebas Gutenberg aún esperaban solo tres rutas tras añadir la cuarta ruta directa de texto. Se mueve el selector puro a `1/scripts/runtime30-neural-adapter-selection.mjs`, importado por el entrenador y las pruebas desde una ruta explícita compartida. Las pruebas de adquisición ahora esperan la URL exacta `source.sourceUrl` de la allowlist tras los tres espejos y verifican que no se soliciten páginas de catálogo ni destinos no fijados.


## Ajuste de una expresión de prueba Gutenberg — 2026-12-10

El siguiente CI cargó correctamente el módulo selector compartido, pero la prueba de exclusión de páginas de catálogo contenía escapes duplicados en una expresión regular y Node la rechazó al analizar el archivo. Se reemplaza por una comprobación directa del pathname exacto `/ebooks/{ebookId}`; la prueba también verifica que cada URL solicitada pertenezca a los tres mirrors fijados o a `source.sourceUrl`. No cambia el comportamiento de adquisición.


## Rechazo de copias Gutenberg sin aviso de redistribución y fallback seguro — 2026-12-10

El ciclo `48531253700` adquirió y validó 151 fuentes; se detuvo al recibir `SOURCE_LICENSE_UNVERIFIED` para la réplica rsync de `project-gutenberg-ro-poezii-35323` (*Poezii*, eBook #35323). La réplica tenía campos de obra correctos pero carecía del aviso de redistribución. La ficha canónica del eBook confirma copyright de dominio público en EE. UU. y el texto canónico directo contiene el aviso de Project Gutenberg. Se rechaza la copia rsync incompleta y se continúa por los espejos HTTPS y la URL canónica exacta de la allowlist. Una copia solo puede aceptarse si conserva el aviso completo. Si ninguna lo contiene, `SOURCE_LICENSE_UNVERIFIED` sigue siendo fatal y la obra no entra al corpus.


## Ajuste de expectativa de la prueba de derechos Gutenberg — 2026-12-10

La prueba del eBook griego #34169 ahora espera cuatro respuestas verificadas (ODU, Waterloo, PGLAF y URL canónica de la allowlist) antes de afirmar `SOURCE_LICENSE_UNVERIFIED` cuando todas omiten el aviso. El caso 403 continúa esperando una sola solicitud, porque la denegación de acceso es un error HTTP no reintentable. Este cambio solo actualiza la expectativa del test.

## Ejecución de recuperación, calibración neuronal por idioma y verificación — 2026-12-10 (actualización posterior)

### Cambios incorporados en `main`

- El rebuild neuronal completo sigue exigiendo cubrir los 30 idiomas base y todas las fuentes no holdout que corresponden al candidato.
- Después del pase que actualiza parámetros compartidos, se ejecuta una calibración adicional de adaptadores por idioma. La excepción de replay solo permite volver a consumir los mismos `sourceId` ya presentes en el checkpoint, exige un checkpoint inicial y exige `language-adapters-only`. El motor rechaza cualquier fuente nueva durante ese pase.
- Los embeddings compartidos, embeddings posicionales, pesos de salida y sesgos se comprueban iguales antes/después de la calibración. Solo se modifican adaptadores de idioma.
- La selección de adaptadores utiliza únicamente el holdout interno de fragmentos de las obras de entrenamiento. Revierte el adaptador de un idioma si empeora su NLL o su top-1 interno. No utiliza las 30 obras completas reservadas como holdout independiente para seleccionar adaptadores.
- El evento y el informe registran idiomas retenidos, revertidos y sin cambios, cantidad de fuentes, puntos de código y ejemplos, además del desglose por idioma. El resumen queda expuesto también en el objeto de resultado del orquestador; antes solo quedaba en el reporte privado.
- Se añadieron pruebas del replay permitido/prohibido, congelación de tensores compartidos, calibración obligatoria en un rebuild y exposición de contadores reales. No se alteró el umbral de aceptación final.

### Verificación del commit `6e8bdd25fec7e6e591e0a12fb7114ebc15c35316`

La ejecución [RUNTIME-30 verification #48540864325](https://github.com/Methos48/desarrollo/actions/runs/48540864325) terminó en **success**. Sus cuatro grupos ejecutaron las siguientes pruebas registradas en TAP:

| Grupo | Pruebas aprobadas | Fallidas |
|---|---:|---:|
| Motores estadístico, neuronal, especialista y checkpoints | 213 | 0 |
| Integración morfológica, sintáctica, semántica, pragmática e integración | 316 | 0 |
| Registro, adquisición, validación de literatura y ledger | 195 | 0 |
| Cobertura del registro y allowlist | 8 | 0 |
| **Total** | **732** | **0** |

El build y la auditoría de derechos también finalizaron con éxito. Esta verificación es técnica y no cuenta como entrenamiento nuevo ni como evaluación lingüística gold.

### Estado del ciclo de adquisición/entrenamiento

La ejecución [RUNTIME-30 authorized corpus training #48540864225](https://github.com/Methos48/desarrollo/actions/runs/48540864225) superó:

- instalación de dependencias;
- auditoría de la allowlist exacta;
- compilación TypeScript;
- las 213 pruebas de motores/checkpoints;
- instalación/verificación de Poppler y Tesseract con soporte de indonesio;
- pruebas del ciclo de checkpoint cifrado;
- restauración del último checkpoint cifrado disponible en cache.

En la última lectura de estado, el paso `Acquire approved corpus, resume all engines, and persist verified encrypted checkpoint` seguía **in progress**. La adquisición, las métricas pre/post, la aceptación del candidato, la persistencia en cache y la comprobación final de ausencia de plaintext todavía no se contaban como terminadas. No se suman fuentes, ejemplos ni mejoras nuevos hasta leer el resultado terminal del job.

### Criterios que siguen vigentes

- Las 30 obras completas de holdout siguen separadas de los tres motores y de la selección de adaptadores.
- La puerta pre/post independiente continúa exigiendo cobertura comparable para los 30 idiomas y ausencia de regresiones por idioma. Ningún promedio global reemplaza esa condición.
- La allowlist no se amplió con datasets MDC de audio ni con fuentes CC-BY/no revisadas. La adquisición de transcripciones/Common Voice autorizadas ya registrada no equivale a adquirir los paquetes ASR v27.
- Las 48 variantes regionales sin fuente exacta continúan como brecha de adquisición; el catálogo de idioma base y los locales no seleccionados no se cuentan como entrenamiento regional.
- El especialista continúa siendo preentrenamiento autosupervisado de señales distribucionales y hashes de n-gramas/subpalabras. Sus nueve nombres de capa no equivalen a análisis lingüístico validado; la matriz real de casos ordinarios, ambiguos y adversariales sigue pendiente.
- No se asigna un porcentaje global de competencia lingüística. El ciclo actual solo podrá declararse aprendizaje efectivo si muestra ejemplos nuevos, deltas comparables y aceptación por la puerta de calidad.

## Identidad estable de fuentes y replay neuronal controlado — actualización final del ciclo

- El identificador canónico de fuente cambió de una combinación con el hash del muestreo a `runtime30-source-version/2`, que liga el ID de la allowlist, versión inmutable, locale, idioma base, tipo, SHA-256 del texto completo normalizado y metadatos de licencia/jurisdicción/procedencia.
- `sampleSha256` se conserva aparte como huella de los puntos exactos seleccionados en ese ciclo. Modificar el presupuesto de muestreo no crea una fuente nueva.
- Los checkpoints antiguos solo migran si el ledger privado conserva todos los campos necesarios para recomponer la identidad estable. La migración transforma de forma atómica source IDs en ledger, checkpoint neuronal y perfiles estadísticos. Un ledger incompleto, duplicado o con cambio de derechos/contenido se rechaza y activa el reset seguro.
- La separación whole-work se realiza usando el mismo ID estable que usan los motores. Las 30 obras reservadas no pueden aparecer en statistical, neural, specialist, variant-neural o variant-specialist training.
- En una reconstrucción solicitada con baseline neuronal compatible se procesan las obras de entrenamiento autorizadas en modo `language-adapters-only`: los tensores compartidos permanecen congelados, el holdout interno decide retener/revertir adaptadores y el whole-work independent holdout solo evalúa la versión ya seleccionada.
- El informe distingue `neuralTrainingExamplesNewSourceThisCycle`, `neuralTrainingExamplesReplayedThisCycle` y `neuralTrainingExamplesProcessedThisCycle`. El replay no se contabiliza como nueva adquisición ni como nueva fuente entrenada.
- La puerta independiente no cambió: si alguna de las 30 lenguas empeora en NLL o next-codepoint top-1, el candidato no reemplaza el checkpoint aceptado.

La ejecución que verifica el último cambio es [RUNTIME-30 authorized training #48548204181](https://github.com/Methos48/desarrollo/actions/runs/48548204181) junto con las verificaciones disparadas por el mismo commit. Sus métricas de entrenamiento no se cuentan hasta que el paso de adquisición, evaluación, persistencia y no-plaintext haya finalizado correctamente.


## Corte operativo adicional — ciclo #417 iniciado desde `main` (2026-12-10 17:06 UTC)

La ejecución [RUNTIME-30 authorized corpus training #417](https://github.com/Methos48/desarrollo/actions/runs/48598999054) fue iniciada por el commit `8ab266b955e30e8ef90804536ca829096320414b`, que incluye la reparación de coincidencia de sufijos regionales de Common Voice y solicita `RUNTIME30-FULL-RETRAIN-120K`, `RUNTIME30-FULL-RETRAIN` y `RUNTIME30-RETRAIN-NEURAL`.

En el último estado consultado, los pasos 1–10 terminaron en `success`: dependencias, auditoría de los 156 IDs autorizados, build, pruebas de motores/integración/checkpoint/presupuesto, instalación y verificación PDF/OCR, lifecycle de checkpoint cifrado y restauración de cache. El paso 11, “Acquire approved corpus, resume all engines, and persist verified encrypted checkpoint”, seguía `in_progress`; pasos 12 y 13 (guardar cache nueva y confirmar ausencia de outputs plaintext) estaban pendientes.

La allowlist auditada conserva 156 IDs, cubriendo las 30 bases. Su distribución comprobada es: ar 4, bn 4, cs 3, da 6, de 7, el 5, en 15, es 8, fa 4, fr 7, he 4, hi 4, id 3, it 5, ja 6, ko 5, nl 4, no 4, pl 4, pt 8, ro 4, ru 4, sv 7, ta 4, th 4, tr 2, uk 4, ur 4, vi 4 y zh 9. Son conteos de autorización, no de adquisición.

**Resultado terminal del ciclo #417:** la ejecución terminó en `failure` por `FULL_RETRAIN_INCOMPLETE`, pero la evidencia del log confirma que los tres motores sí entrenaron. Se adquirieron 156/156 fuentes, se usaron 126 para entrenamiento y 30 como holdout independiente 30/30 sin fugas; hubo 2.568 registros estadísticos, 1.187.978 ejemplos neuronales y 1.512 documentos especialistas. El fallo fue el traspaso incompleto de metadatos al orquestador. No se publicó ni aceptó un checkpoint nuevo, y la comparación pre/post no llegó a la puerta de aceptación.

La documentación de límites anteriores permanece vigente: el predictor neuronal actual está orientado al siguiente punto de código; las métricas estadísticas y neuronales por holdout no prueban comprensión semántica general; el pre/post del especialista sigue sin matriz lingüística comparable; y la matriz de variantes regionales exactas permanece como brecha distinta de la cobertura de los 30 idiomas base.


## Corte adicional — datos internos del ciclo #417 y reparación del falso negativo

**Run:** https://github.com/Methos48/desarrollo/actions/runs/48598999054  
**Código del run:** `8ab266b955e30e8ef90804536ca829096320414b`.

El job llegó hasta la validación final de full-retrain. Los eventos de entrenamiento demuestran que los motores sí ejecutaron trabajo nuevo:

- **Adquisición/partición:** 156/156 fuentes adquiridas y validadas; 126 fuentes asignadas a entrenamiento y 30 obras completas al holdout independiente; 30/30 idiomas en holdout; cero fugas y los tres motores recibieron el mismo conjunto de 126 fuentes.
- **Estadístico:** 2.568 registros de entrenamiento; SHA-256 del perfil `d75fe88c87ea07d349883aed4546b1758a75749b36a4609b1e383415565ba7b4`. El holdout independiente de identificación de idioma dio Top-1 29/30 (96,67%) y Top-3 30/30. El error fue noruego clasificado como danés (noruego quedó en segundo lugar). Esta prueba mide identificación de idioma, no calidad general de escritura.
- **Neuronal:** evento de reconstrucción completa desde fuentes aprobadas; 30 idiomas; `all-parameters`; sin reanudar los pesos previos; 1.187.978 ejemplos acumulados, 4 épocas, vocabulario 4.711, 257 candidatos por ejemplo (reducción 18,33×); pérdida final de entrenamiento 2,784469 y pérdida de holdout interno 4,243240 sobre 23.497 ejemplos. El checkpoint nuevo no fue aceptado ni persistido.
- **Especialista:** 1.512 documentos, 30 idiomas y 9 capas. SHA-256 del checkpoint especialista `8fa622fbadf879988fbd19edb0e8effdc6adecfdf410d292646a87b95f935e13`. Su diagnóstico sobre 30 obras independientes, sin solapamiento, es `inconclusive`: 0 evidencias `supported`, sin revisión humana ni gold; por tanto no acredita precisión semántica, sintáctica ni pragmática.
- **Variantes:** entrenamiento neuronal exacto en 19 locales: `de-AT, de-DE, en-AU, en-CA, en-GB, en-US, es-ES, es-MX, fr-CA, fr-FR, id-ID, nb-NO, nn-NO, pt-BR, pt-PT, sv-SE, zh-CN, zh-Hans, zh-Hant`; 23.496 ejemplos y 7.832 ejemplos de holdout entre los 19 locales. No significa cobertura completa de los 67 tags regionales del catálogo.

### Causa raíz del fallo #417

La adquisición y el entrenamiento de los tres motores finalizaron y se generaron siete artefactos temporales cifrados, pero el orquestador rechazó el ciclo con `FULL_RETRAIN_INCOMPLETE`. El bug está en el límite de metadatos: `train-approved-literature-runtime30.mjs` sí emitía `neuralFullCorpusRebuild`, `neuralTrainingCheckpointResumed`, `neuralReplayCompatibleBaseline` y `neuralIncrementalUpdateScope`; el envoltorio `train-encrypted-approved-literature-runtime30.mjs` no los copiaba a su objeto de retorno. La guarda de `run-runtime30-private-training-cycle.mjs` recibía `undefined` y rechazaba incorrectamente la reconstrucción real.

Correcciones en `main`:

- Commit `d076210dc69ebac18729d177ba80c1d09f03351f`: el envoltorio cifra artefactos y propaga los cuatro flags de reconstrucción a la puerta de aceptación.
- Commit `b08f4408377594e8c3093072129df9332d7931b7`: prueba end-to-end del traspaso de los metadatos y de `assertRuntime30FullRetrainCompleted`.
- Commit `85f167a9f4966b0c3ca7e9d731c0985de54894b9`: la puerta exige además que se informe explícitamente si el checkpoint previo quedó preservado solo como baseline.
- Commit `bdc9708426d1432a2bb5f375a43fd297fc5b708c`: pasa ese estado de baseline a través del envoltorio cifrado.
- Commit `b7b0c3bfe1d75be70ddeae942a365fb78a8ffe23`: emite `full-retrain-provenance-gate` antes de la puerta para que futuros fallos expongan los flags recibidos sin exponer texto de corpus.

Estas son correcciones de flujo/validación, no pruebas de mejora lingüística. A la hora de este corte los nuevos workflows estaban en cola; no se atribuye aún resultado a sus ejecuciones.

### Estado de aceptación de #417

El paso de entrenamiento y la transacción temporal de cifrado terminaron, pero la puerta falló antes del push del checkpoint; los pasos de persistencia/cache posterior y de comprobación final de plaintext fueron omitidos. Por tanto:

- el aprendizaje fue ejecutado y medido en memoria en los tres motores;
- no se dispone de un checkpoint final aceptado ni persistido de #417;
- la comparación pre/post independiente aún no quedó emitida por el orquestador;
- no se debe sumar #417 como ciclo completado ni como mejora de capacidad lingüística.

La siguiente ejecución debe pasar la puerta de metadatos, emitir la matriz pre/post comparable de los 30 idiomas, aplicar la puerta de no-regresión, y completar el round-trip cifrado antes de aceptar el checkpoint.


## Diagnóstico independiente posterior del modelo neuronal y variantes — #417

El evento `neural-independent-source-holdout-language-metrics` sí se emitió durante el entrenamiento, antes del rechazo de la puerta de full-retrain. Es un holdout de obras independientes: 30/30 idiomas, 23.969 ejemplos, solapamiento con fuentes de entrenamiento = 0.

- Promedio macro de NLL: **4,20194**.
- Exactitud Top-1 del siguiente punto Unicode: **15,9415%** de promedio macro.
- Menor Top-1: japonés 4,13%; tailandés 4,51%; turco 7,26%; chino 7,38%.
- Mayor NLL: chino 7,9241; coreano 5,5704; hindi 5,4904; japonés 5,3426.

Estas métricas describen únicamente predicción del siguiente punto Unicode. No miden palabras, segmentación, morfología, sintaxis, significado ni pragmática. Son valores posteriores sin comparación pre/post emitida; no permiten concluir mejora.

Para las variantes, el checkpoint neuronal exacto cubrió 19 de los 67 tags regionales del catálogo (28,36%) con 23.496 ejemplos y 7.832 ejemplos de holdout. El evento temprano `variant-neural-training-completed` marca `runtimeIntegrated=false` porque se emite antes de los probes. Después, el log #417 contiene 19/19 `runtime-variant-neural-probe-completed` y 19/19 `runtime-variant-specialist-probe-completed`; el código establece `runtimeIntegrated=true` tras verificar el enrutamiento exact-locale en `createRuntime30EngineBundle`. Por ello sí se verificó la integración de esos 19 tags en el bundle de runtime de entrenamiento. Lo que falta es gold humano independiente y cobertura de los otros 48 tags regionales. Las variantes de chino presentan cobertura de puntos 76,48–87,95%, y español-México y portugués-Brasil 99,76% cada uno.

Esta evidencia fija prioridades técnicas: integrar el checkpoint de variantes en la ruta de inferencia exact-locale; resolver cobertura de escritura/segmentación de zh/ja/th; elevar Top-1 de ja/th/tr/zh; y conectar un holdout etiquetado humano al especialista antes de atribuirle precisión en sus nueve capas.


## Corrección posterior sobre variantes regionales y ciclo #417

La marca `runtimeIntegrated=false` de `variant-neural-training-completed` era un estado temprano, no el resultado terminal. Los 19 locales neurales y los 19 locales especialistas completaron después los probes del bundle. El resumen final del trainer cambia ambos indicadores a `true` y reporta sus conteos verificados. La brecha regional no es el enrutamiento de esos 19 locales: es la adquisición y entrenamiento de los 48 tags restantes, más validación independiente de calidad por variante.

El ciclo #417 sí produjo aprendizaje en memoria en los tres motores, pero no se aceptó ni persistió. Su fallo fue el contrato de metadatos entre trainer, envoltorio cifrado y orquestador; los commits de reparación ya están en `main`. Ningún resultado pre/post de ese ciclo debe considerarse aceptado hasta que una nueva ejecución supere la puerta de calidad y complete el round-trip del checkpoint cifrado.


## Arquitectura neuronal ampliada y corrección del reporte — 10-12-2026

### Capacidad del modelo

El experimento de capacidad vigente eleva la dimensión latente del motor neuronal multilingüe base de **16 a 32**. El motor neuronal regional independiente conserva **8**. La resolución de dimensión está centralizada en `resolveRuntime30NeuralEmbeddingSize`:

- Un full retrain neuronal reconstruye desde las fuentes autorizadas con dimensión 32, aunque el checkpoint anterior tuviera dimensión 8 o 16.
- Un ciclo incremental conserva la dimensión exacta del checkpoint compatible y evita mezclar matrices de tamaños diferentes.
- La calibración de adapters usa la dimensión real del checkpoint recién entrenado; no mantiene el valor fijo anterior de 8.
- Los modelos regionales se entrenan con dimensión 8 y la dimensión se emite en sus metadatos.
- Los resultados cifrados y el resumen agregado exponen las dos dimensiones para que sean auditables.

Esto aumenta la capacidad del modelo, pero **no prueba por sí solo mejora lingüística**. El checkpoint candidato debe superar la comparación independiente pre/post de los 30 idiomas y la puerta de no-regresión por idioma. El objetivo sigue siendo predicción del siguiente punto Unicode; no se presenta como comprensión lingüística general.

### Regresiones de reporte corregidas

La primera verificación de esta ampliación detectó dos problemas de integración no relacionados con los datos:

1. El evento `neural-training-completed` y el objeto público retornado por `trainApprovedLiteratureRuntime30` no incluían la dimensión neuronal, aunque el checkpoint sí la tenía. Las pruebas que verificaban la dimensión recibían `undefined`.
2. Una cadena del resumen Markdown quedó sin cerrar, impidiendo importar `write-runtime30-training-summary.mjs`.

En el commit `9e5b0d98a4e706318ef3d56abfea76f3cd7a15ac` se añadió `embeddingSize` al evento terminal y `neuralEmbeddingSize`/`variantNeuralEmbeddingSize` al resultado público; se cerró correctamente la cadena del resumen. No se modificó ni debilitó ninguna puerta de calidad o derechos.

### Ejecución nueva

Run: https://github.com/Methos48/desarrollo/actions/runs/48604527494  
Verificación paralela: https://github.com/Methos48/desarrollo/actions/runs/48604527687

En el último sondeo documentado:

- auditoría exacta de la allowlist CC0/dominio público: `success`;
- build TypeScript: `success`;
- regresiones de motores/integración/checkpoints/presupuesto: `success`;
- verificación de herramientas PDF/OCR: `success`;
- prueba del ciclo de checkpoint privado cifrado: `success`;
- restauración del checkpoint cifrado: `success`;
- adquisición, reentrenamiento y persistencia final: `in_progress`;
- guardado de cache cifrada y comprobación final de ausencia de texto plano: pendientes.

La allowlist mantiene 156 fuentes autorizadas y 30 idiomas base. En el último sondeo aún no se había publicado un informe terminal para esta nueva dimensión; no se atribuye al candidato ninguna mejora, fuente entrenada ni checkpoint aceptado hasta que aparezcan sus métricas y hashes finales. 


## Corrección del rechazo de calidad y ampliación de los datos — 10-12-2026

La ejecución de entrenamiento #425 (`48604527494`) adquirió y validó **156/156** fuentes aprobadas, separó **126 obras de entrenamiento** y **30 obras completas de holdout independiente** (cobertura 30/30, sin solapamiento), y completó los tres motores. El candidato neuronal de 16 dimensiones no fue aceptado: en la comparación pre/post de siguiente punto Unicode, su NLL macro pasó de 4,27112 a 4,36434; 20 idiomas empeoraron NLL y 11 empeoraron Top-1. La puerta `PREPOST_QUALITY_GATE_FAILED` conservó el checkpoint anterior; no se guardó el candidato ni se relajó la puerta.

La auditoría identificó que la comparación que decidía la aceptación usaba solo **1.500 puntos** en total, unos 50 ejemplos por idioma, aunque el holdout completo contenía 24.000 puntos. Se corrigió el cálculo para comparar hasta **6.000 puntos** (200 por idioma cuando los 30 están disponibles), con softmax exacta y el mismo conjunto para ambos checkpoints. El presupuesto neuronal se elevó de **600.000 a 900.000 puntos** equilibrados (hasta 30.000 por idioma), sin superar el límite vigente de 2.000.000 ejemplos del motor. La evaluación de holdout sigue excluida del entrenamiento y de la selección de adapters; la puerta de no-regresión por idioma permanece intacta.

La siguiente ejecución deberá demostrar si la mayor exposición de corpus mejora la generalización en los 30 idiomas. Un mayor presupuesto y una comparación más estable no constituyen por sí mismos una mejora demostrada; la aceptación sigue dependiendo de métricas y persistencia cifrada verificadas.


## Resultado del ciclo y ajuste de optimización — 10-12-2026, ejecución 48609025995

### Evidencia de adquisición y entrenamiento

- El auditor y la adquisición validaron **156/156 fuentes autorizadas** de la allowlist vigente. No se amplió el conjunto de derechos.
- La partición asignó **126 obras completas** a entrenamiento y **30 obras completas** a holdout independiente: cobertura **30/30 idiomas** y **0 fuentes filtradas** a los motores desde el holdout.
- Los tres motores ejecutaron entrenamiento real: el perfil estadístico incorporó **2.568 registros** (SHA-256 `03e4f84ea9a9b2ebc500cb0584096284bba852a550175392a7d4b55460f70379`); el modelo neuronal procesó **882.704 puntos Unicode**, acumuló **1.762.604 ejemplos**, usó dimensión **16**, vocabulario de **5.205** y 4 épocas contabilizadas (3 de reconstrucción más 1 de calibración); el especialista procesó **1.512 documentos** en **9 capas** y generó un candidato de **15.456.034 bytes** (SHA-256 `c990515f5b65d0a9bde96d88969ececd2ba44817b0c1193f7400ce19e8c686b7`).
- La calibración interna de adaptadores retuvo 8 idiomas y revirtió 22; el holdout independiente no participó en esa selección.

### Comparación independiente anterior/posterior

La comparación estadística quedó estable en Top-1 (**96,6667% → 96,6667%**) y Top-3 (**100% → 100%**); el margen Top-1 medio aumentó de **1,7918 a 2,1859**. Para el motor neuronal, sobre el mismo subconjunto independiente de **5.970 ejemplos / 30 idiomas**, la pérdida media NLL (menor es mejor) empeoró de **4,216606 a 4,404038**: **10 idiomas mejoraron y 20 empeoraron**. La precisión Top-1 del siguiente punto Unicode subió de **14,9749% a 15,8124%**, pero **9 idiomas empeoraron**, 18 mejoraron y 3 quedaron iguales. Estos resultados no certifican comprensión lingüística; son métricas del objetivo de predicción de siguiente punto Unicode.

El especialista sigue **sin una evaluación gold comparable**: diagnóstico 30/30, pero sin anotación humana, exactitud adjudicada ni elegibilidad de selección. Por ello sus 9 capas cuentan como preentrenadas, no como precisión lingüística demostrada. La cobertura regional neuronal verificada sigue en **19 de 67 tags**; faltan 48 y no se incorporan fuentes regionales no autorizadas.

### Corrección aplicada para el siguiente ciclo

El ciclo reconstruía pesos nuevos con tasa base **0,02** y después calibraba adaptadores. Las métricas independientes mostraron regresiones extendidas, por lo que se cambia la tasa inicial de reconstrucción completa a **0,005** (4 veces menor). La calibración usa ahora la misma tasa base guardada en el checkpoint, y el informe publica esa tasa y la tasa efectiva calculada; así se evita que entrenamiento, calibración y telemetría diverjan. Los checkpoints existentes conservan su tasa base exacta al continuar, por lo que no se modifica el contrato de compatibilidad ni se reescriben pesos aceptados.

Este cambio es una **hipótesis de estabilización que debe validarse**, no una mejora declarada. La puerta independiente de no-regresión continúa intacta. La ejecución 48609025995 terminó con `PREPOST_QUALITY_GATE_FAILED`; el checkpoint candidato no fue aceptado ni reemplazó al anterior. La transacción privada temporal preparó 7 artefactos, pero no se ha demostrado la persistencia final cifrada de un nuevo bundle aceptado. La comparación especializada ordinaria/ambigua/adversarial y la evaluación humana continúan pendientes.


## Resultado verificado de la reconstrucción #427 y siguiente ajuste — 2026-12-11

La ejecución #427 (`48709290951`) adquirió y validó **156/156 fuentes autorizadas** y completó entrenamiento de los motores. La evaluación independiente de 30 idiomas no aceptó el candidato:

- NLL neuronal macro: **4,216606 → 4,250088** (aumentó 0,033482; menor es mejor); **11 idiomas mejoraron y 19 empeoraron**.
- Top-1 del siguiente punto Unicode: **14,9749 % → 16,1474 %** (+1,1725 puntos porcentuales); **20 idiomas mejoraron, 7 empeoraron y 3 quedaron iguales**.
- La puerta `PREPOST_QUALITY_GATE_FAILED` rechazó el candidato y conservó el checkpoint anterior. No se publicó un checkpoint nuevo aceptado.

La primera reducción de tasa base de 0,02 a 0,005 redujo el deterioro NLL respecto del ciclo previo (4,404038), pero quedó por encima de la línea base 4,216606. El siguiente experimento controlado reduce la tasa de reconstrucción completa a **0,0025**, manteniendo la allowlist, la separación por obras completas y las puertas independientes. La calibración calcula su tasa efectiva desde la tasa guardada. Este cambio es una hipótesis a medir, no una mejora demostrada.

El paso final de #427 falló en la puerta de calidad; por ello no se ejecutaron el guardado posterior de cache cifrada ni la comprobación final de ausencia de salidas en texto plano. La prueba del ciclo cifrado temporal sí pasó, pero no demuestra que se haya persistido un checkpoint nuevo aceptado.


## Diagnóstico del ciclo #432 y acción correctiva — 11-12-2026

La ejecución #432 (`48711853462`) validó **156/156 fuentes** de la allowlist aprobada y mantuvo la partición por obras completas: **126 fuentes de entrenamiento**, **30 de holdout independiente**, cobertura 30/30 y cero filtraciones. La adquisición no fue el bloqueo. El log registró 1.524 registros del perfil estadístico, 996.436 ejemplos en el motor neuronal y 1.512 documentos del especialista, pero el detalle de modo es decisivo:

- Neuronal: `baseline-preserving-adapter-replay`, 9 épocas, solo adaptadores, `expectedNewSourceCount=0`, 126 fuentes reproducidas y tasa base conservada del checkpoint anterior (**0,02**, no la nueva tasa experimental 0,0025).
- Especialista: checkpoint sin cambios reutilizado; 9 capas y 1.512 documentos ya entrenados.
- La puerta detuvo el ciclo con `NO_NEW_LEARNING_APPLIED`. Los 7 artefactos cifrados temporales no equivalen a un checkpoint final aceptado; se omitieron el guardado de cache y la verificación final de ausencia de texto plano.

**Causa:** el push era ordinario y no activó `RUNTIME30_FORCE_FULL_RETRAIN`; por ello el runner reanudó/reprodujo el baseline en vez de reconstruir pesos con la tasa actualizada. El control de nuevo aprendizaje funcionó correctamente y no se debilitó. La siguiente ejecución se lanzará explícitamente con `RUNTIME30-FULL-RETRAIN-120K` para reconstruir los tres motores con el máximo presupuesto configurado, manteniendo la misma allowlist, holdout independiente, puerta pre/post no-regresión y persistencia cifrada.

El resultado del reintento solo se considerará entrenamiento válido cuando publique cambios medibles, supere las puertas independientes y complete la persistencia cifrada y la comprobación de no exposición de texto plano.


## Resultado del reentrenamiento completo #433 — 11-12-2026

Run: https://github.com/Methos48/desarrollo/actions/runs/48714280249

La ejecución #433 validó **156/156 fuentes autorizadas**, sin fuentes en cuarentena, y particionó **126 obras completas para entrenamiento** y **30 obras completas de holdout independiente** (30/30 idiomas, cero filtraciones). El marcador explícito de reconstrucción completa sí funcionó:

- Los motores estadístico, neuronal y especialista reconstruyeron sus artefactos desde la partición autorizada. El perfil estadístico procesó **2.568 registros**.
- El modelo neuronal ejecutó reconstrucción completa de todos sus parámetros, sin reanudar pesos; tasa efectiva **0,0025**, dimensión **16**, vocabulario **5.205**, **1.762.604 ejemplos acumulados** y cuatro épocas contabilizadas (tres de reconstrucción y una de calibración). La pérdida de entrenamiento final fue 2,73519 y su holdout interno NLL 4,26604.
- El especialista reconstruyó **1.512 documentos** en las nueve capas: morfología, sintaxis, relaciones gramaticales, semántica, relaciones semánticas, pragmática, pragmática cultural, modismos y ambigüedad. Su evaluación externa sigue como `not-measured`: no tiene gold humano adjudicado y no se le atribuye precisión.
- La transacción temporal cifrada terminó con siete artefactos, pero no alcanzó la puerta de aceptación.

### Comparación independiente pre/post del motor neuronal

Mismo subconjunto independiente, **5.970 ejemplos / 30 idiomas**; el holdout no se usó para entrenamiento:

| Métrica | Antes | Después | Cambio |
|---|---:|---:|---:|
| NLL macro (menor es mejor) | 4,216606 | 4,233359 | +0,016753 (peor) |
| Top-1 siguiente punto Unicode | 14,9749 % | 15,6114 % | +0,6365 puntos porcentuales |

La NLL mejoró en 10 idiomas y empeoró en 20. Top-1 mejoró en 15, empeoró en 11 y quedó igual en 4. Los 20 idiomas con NLL degradada fueron: bengalí, alemán, griego, inglés, español, francés, hebreo, hindi, japonés, neerlandés, noruego, polaco, portugués, sueco, tamil, tailandés, turco, ucraniano, urdu y chino. La puerta de no-regresión también exige que ninguna de las cuatro métricas independientes empeore en ningún idioma; por eso el candidato fue rechazado aunque Top-1 agregado subiera.

La evaluación estadística quedó estable en Top-1 (**96,6667 %**) y Top-3 (**100 %**); el margen Top-1 mejoró **0,394087** de media y creció en los 30 idiomas. Esta señal no compensa la regresión neuronal.

**Resultado de aceptación:** `PREPOST_QUALITY_GATE_FAILED`. El checkpoint anterior se conservó; el candidato no reemplazó al baseline. Los pasos posteriores de persistencia/cache cifrada y comprobación final de ausencia de texto plano quedaron omitidos. La adquisición y reconstrucción sí ocurrieron, pero este ciclo no entrega un nuevo checkpoint aceptado.

### Siguiente experimento controlado

El siguiente full retrain reduce la tasa inicial de **0,0025 a 0,00125** (mitad), manteniendo la misma allowlist, el mismo split 126/30, la dimensión 16, el presupuesto neuronal de **900.000 puntos**, la evaluación independiente por idioma y todas las puertas de aceptación. No se relaja el umbral de no-regresión. La reducción es una hipótesis de estabilización, no una mejora declarada.

La metadata del muestreo también quedó corregida: el campo descriptivo ahora informa 900.000 puntos como el presupuesto de reconstrucción completa, en concordancia con `RUNTIME30_NEURAL_INITIAL_CODE_POINT_BUDGET`.


## Corrección de adquisición y cancelación de fuentes — 2026-12-11

### Fallo observado en el ciclo #482

La ejecución de entrenamiento [#48763450339](https://github.com/Methos48/desarrollo/actions/runs/48763450339) completó auditoría de autorizaciones, compilación, suites de motores, pruebas de herramientas OCR y ciclo de checkpoint cifrado, pero terminó durante la adquisición. El primer error visible fue `SOURCE_FORMAT_INVALID` en la cabecera TSV del MaCoCu turco. No se ejecutaron los motores estadístico, neuronal ni especialista, no se creó un checkpoint candidato y no se acepta aprendizaje nuevo.

El log también mostraba que una descarga indonesia cancelada por ese primer error heredó el mismo código de error del `AbortSignal.reason`, por lo que parecía una segunda corrupción independiente. Se corrigió el orden de clasificación en `getBytes`: una señal compartida ya abortada se informa como `SOURCE_ACQUISITION_ABORTED` antes de propagar cualquier código `SOURCE_*` recibido como razón de cancelación.

### Corrección del flujo MaCoCu

- El parser ahora consume el flujo TSV completo cuando la cabecera de 28 columnas no coincide, pero no emite ninguna fila al selector. Esto permite comprobar el MD5 de los bytes comprimidos completos sin incorporar datos de un formato no validado.
- Si la cabecera difiere y el MD5 no coincide con el registro CLARIN fijado, la respuesta se trata como objeto upstream incorrecto: se reintenta la misma URL dentro del límite configurado y, si persiste, la fuente se pone en cuarentena mediante `SOURCE_NETWORK_RETRIES_EXHAUSTED`. No cancela las otras fuentes.
- Si la cabecera difiere pero el MD5 sí coincide exactamente, la incompatibilidad es real para la versión autorizada y sigue siendo un error fatal `SOURCE_FORMAT_INVALID`.
- El camino de hash incorrecto después de parsear también reintenta, pero nunca permite que ese contenido entre al selector o al entrenamiento.

La página de registro oficial del MaCoCu turco identifica el fichero sentence-level `MaCoCu-tr-en.sent.txt.gz`, su checksum MD5 `49c056b3f4ffe58ed73607ec2c625d18` y la licencia CC0-No Rights Reserved: https://www.clarin.si/repository/xmlui/handle/11356/1816. Los límites de filtrado de PII, dirección original/humana, calidad y dominios permanecen sin cambios.

### Regresiones añadidas y CI

- `tests/acquire-train-approved-literature-runtime30.test.mjs`: comprueba que una cancelación compartida con razón `SOURCE_FORMAT_INVALID` no se atribuya falsamente a la fuente cancelada.
- `tests/runtime30-macocu-ingest.test.mjs`: comprueba que una cabecera incorrecta no provoque salida temprana y que el parser consuma todos los bytes antes de que el caller clasifique el checksum.
- El paso previo al entrenamiento incluye ahora ambas suites de adquisición, además de motores, checkpoints y presupuesto; el entrenamiento no inicia corpus si fallan.

Commits en `main`:
- `2741215238de4fc250139e52a5284cb1df9735f1` — clasificación correcta de cancelación compartida.
- `f49c8983a6b07511a133e65fa0714b572674e9b5` — retry/quarantine por checksum MaCoCu.
- `7b33c0be856d4d607248637e5a4bde86c7fd0ccc` — prueba de no propagación del error hermano.
- `f5a7d9be80797e1b6b528d628bd19956814f53d1` — prueba de consumo completo ante cabecera incorrecta.


- Endurecimiento adicional del parser MaCoCu: también las respuestas cuyo primer registro tiene una forma distinta (por ejemplo, HTML de error sin 28 columnas) se drenan completas sin emitir filas. La validación de longitud de las filas de datos solo se aplica después de una cabecera exacta. Esto permite clasificar el MD5 de una respuesta upstream incorrecta antes de decidir si se reintenta o si la versión con checksum exacto tiene una incompatibilidad de esquema. Commit: `f9e40129a1e2ee9109b4c4e79be131c94e696709`; prueba: `1b35d66afd02803b84a309f22b8c68fcca40082f`.
- La puerta previa a la adquisición en `.github/workflows/runtime30-authorized-training.yml` ahora ejecuta también `acquire-train-approved-literature-runtime30.test.mjs` y `runtime30-macocu-ingest.test.mjs`; no inicia descargas si fallan estas pruebas.

**Resultado de capacidad:** cero aprendizaje nuevo aceptado en #482; todas las correcciones anteriores a la ejecución de motores son correcciones de adquisición/fiabilidad, no del modelo. La revalidación CI del HEAD y el siguiente ciclo completo de adquisición/entrenamiento son los gates pendientes.

## Segundo fallo de MaCoCu y corrección del drenaje sintáctico — 2026-12-11

La ejecución #488 (run [48766434007](https://github.com/Methos48/desarrollo/actions/runs/48766434007)) volvió a fallar antes de entrenar. Esta vez el error observado fue `SOURCE_FORMAT_INVALID: MaCoCu TSV contains characters after a closing quote`. El parser anterior ya podía drenar una cabecera distinta y una respuesta HTML sin 28 columnas, pero todavía lanzaba inmediatamente ante comillas sobrantes o columnas incorrectas después de una cabecera válida. Por eso aún no se alcanzaba el hash del objeto comprimido completo.

Corrección aplicada en `runtime30-macocu-ingest.mjs`:
- Los errores estructurales se registran y difieren hasta haber consumido todo el flujo descomprimido.
- Cuando un registro queda malformado, el parser descarta los registros restantes y no devuelve una selección parcial.
- También drena errores de UTF-8 y campos que excedan el límite de tamaño, manteniendo el límite de memoria.
- El adaptador compara el MD5 de todos los bytes comprimidos recibidos con el MD5 oficial fijado en la autorización.
- Un MD5 distinto provoca retry de la misma URL con límite y luego cuarentena de esa fuente; un MD5 coincidente con formato inválido sigue siendo un rechazo fatal de la versión autorizada.
- La misma clasificación por checksum cubre streams truncados/errores gzip cuando el digest recibido permite distinguir un objeto incompleto de un archivo exacto pero inválido.

Pruebas nuevas en `runtime30-macocu-ingest.test.mjs`: drenaje completo y cero emisión de filas para comillas mal formadas y para filas con número de columnas incorrecto.

El esquema de 28 columnas coincide con el esquema público del adaptador oficial MaCoCu; el registro concreto y su hash siguen fijados en CLARIN.SI, no en el dataset genérico. Referencias: https://huggingface.co/datasets/MaCoCu/parallel_data/blob/main/parallel_data.py y https://www.clarin.si/repository/xmlui/handle/11356/1816.

La reconstrucción #491 se activó con la corrección presente y ejecuta primero las suites de adquisición, motores y checkpoints. Hasta que termine adquisición y evaluación independiente, el aprendizaje nuevo aceptado se mantiene en **0/30**.

## Corrección del defecto de orden neuronal y versionado v5 — 2026-12-11

Durante la revisión de capacidad se detectó que el forward pass v4 sumaba tokenEmbedding + positionEmbedding por posición y luego promediaba el contexto. La suma separada hace que permutar los caracteres de una ventana de longitud fija no cambie la representación. Esto invalida la afirmación de sensibilidad al orden para v4, aunque los vectores posicionales sí cambiasen durante SGD.

Se corrigieron conjuntamente entrenamiento, inferencia y evaluación con una compuerta multiplicativa por dimensión:
tokenEmbedding[token,d] * (1 + positionGate[distance,d]).
Su gradiente actualiza el embedding del token en función de su compuerta y la compuerta en función del embedding del token. La salida depende así de la asociación entre carácter y posición, no solo de sus sumas independientes.

Versionado y compatibilidad:
- v5: runtime30-position-gated-char-context-v5, versión 0.6.0.
- v4: lectura/evaluación de legado con la fórmula aditiva original para mantener un baseline pre/post válido.
- Un checkpoint v4 no puede inicializar entrenamiento v5; los nuevos pesos deben construirse desde cero bajo el nuevo schema.
- Pruebas: comparación de predicciones deterministas para ab frente a ba; conservación del scoring histórico v4; bloqueo de reanudación v4→v5.

Commits:
- 2a1c02270fa2af243fd0eb221d36f4392c7e29d0 — interacción token/posición y schema v5 en entrenamiento, inferencia y evaluación.
- 7e120a6161f42627307eb6508376a881df96a0fa — prueba de sensibilidad al orden y conservación de evaluación v4.
- ca8d9592d5064a5b0a4f8992e3c87317be686eb3 — integración que espera schema v5.
- 7b08db5a985cf6797c9fdfbe6f9da0721c5d905f — documentación de semántica de los gates.
- abe89e443fb88f963209df256de9a13f60191979 — rechazo de reanudación v4 como pesos v5.
- 364d88db7fe043a7dee22daad0caddfbf5cdf0a0 — exportación pública del tipo/schema legado.

El entrenamiento #491 se inició antes de esta corrección y no puede producir un checkpoint válido de v5. Debe cancelarse/sustituirse antes de aceptar parámetros. **Aprendizaje v5 nuevo aceptado: 0/30** hasta que la CI de v5 y la reconstrucción independiente terminen correctamente.

## Corrección del gradiente para tokens repetidos — 2026-12-11

La primera implementación de v5 actualizaba el mismo embedding una vez por aparición dentro de la ventana. Como los caracteres repetidos comparten fila, las apariciones posteriores usaban una fila ya modificada en el mismo ejemplo. Se corrigió acumulando el gradiente de todas las posiciones por ID de carácter y aplicando una sola actualización por token al final del ejemplo. Cada gate de posición se actualiza por separado con el embedding previo. El buffer de acumulación es de tamaño vocabulario × embedding y se reutiliza; las entradas tocadas se ponen a cero después de cada ejemplo.

La regresión usa un documento de 16 caracteres repetidos, dos épocas y exige 30 ejemplos, finitud de los dos tensores y cambios reales en los embeddings y gates.

Commits:
- `80e56ca2e42902fc2ea7264f2d6fc1d2bd075da9` — acumulación exacta de gradiente de embedding para caracteres repetidos.
- `3afb32907fef93ae723e931a88e2a04908d41385` — regresión de entrenamiento repetitivo.

Esta corrección se incorporó antes de la nueva reconstrucción completa; la ejecución anterior #497 debe cancelarse antes de usar los pesos/código anteriores.

## Alineación del encabezado MaCoCu con el contrato oficial posicional — 2026-12-11

La validación anterior del parser exigía que los 28 rótulos de la primera fila coincidieran literalmente con una lista interna. La documentación/cargador oficial de `MaCoCu/parallel_data` muestra que el archivo TSV se consume saltando la primera fila y asignando las siguientes columnas por índice `row[0]` a `row[27]`; no exige validar esos rótulos. Exigir etiquetas exactas era una restricción del adaptador, no del contrato publicado, y podía rechazar el archivo CC0 exacto a pesar de que el objeto CLARIN estuviera fijado por hash.

Corrección:
- El parser exige ahora que la primera fila tenga exactamente 28 campos, pero no compara las palabras de encabezado.
- Las filas de datos siguen exigiendo exactamente 28 campos y se interpretan con el orden posicional publicado.
- La adquisición sigue calculando MD5 de todos los bytes comprimidos. Ninguna muestra puede salir del adaptador si el MD5 no coincide con el registro CLARIN exacto.
- Respuestas truncadas, HTML, bytes inválidos o cualquier otro objeto cuyo hash no coincida se reintentan y luego se ponen en cuarentena; un fichero cuyo MD5 coincide pero cuya estructura real incumple los 28 campos sigue siendo rechazo fatal.
- No se relajan los filtros nativos, PII, dirección, calidad, deduplicación ni diversidad de dominios.

Pruebas añadidas: encabezado con etiquetas alternativas y 28 campos aceptado por el parser posicional; encabezado/filas con ancho incorrecto rechazados; los tests de drenaje siguen exigiendo consumir el flujo completo y no emitir filas de un objeto inválido.

Referencias oficiales:
- Dataset card y esquema resumido: https://huggingface.co/datasets/MaCoCu/parallel_data
- Cargador oficial: https://huggingface.co/datasets/MaCoCu/parallel_data/blob/main/parallel_data.py (omite la primera fila y lee posiciones 0–27).
- Registro CLARIN.SI turco: https://www.clarin.si/repository/xmlui/handle/11356/1816 (fija la URL, fichero sentence-level, CC0 y MD5).

La ejecución fallida #497 no debe contarse como entrenamiento; la siguiente reconstrucción debe ejecutar esta corrección de parser antes de adquisición y usar v5 con el gradiente acumulado de tokens repetidos.


## Experimento de capacidad neuronal 32D — 13-12-2026

Se cambia únicamente la dimensión latente del modelo neuronal base de 16 a 32. El modelo regional continúa en 8 dimensiones. La reconstrucción neuronal forzada debe inicializar pesos nuevos; el checkpoint anterior se conserva exclusivamente como baseline pre/post. El cambio aumenta la capacidad representacional y el coste computacional, pero no se registra como aprendizaje aceptado ni como mejora de comprensión por anticipado.

El commit activa el ciclo de entrenamiento con la allowlist CC0/dominio público ya auditada, 120.000 puntos de código por idioma, tres épocas y los mismos 30 holdouts completos disjuntos. La promoción sigue bloqueada si cualquier idioma empeora NLL, Top-1 neuronal o Top-1/Top-3 estadístico, si falta cobertura, si no se verifican cambios numéricos o si falla el round-trip cifrado. Si el candidato 32D no supera esos controles, se conserva el checkpoint anterior.


## Recuperación de regresiones de dimensión y reactivación de entrenamiento — 13-12-2026

La primera ejecución del experimento 32D quedó bloqueada antes de entrenar porque dos expectativas de regresión todavía fijaban 16 dimensiones: una comprobación del entrenamiento multi-fuente y la prueba del contrato de reconstrucción completa. No se rebajó ninguna condición de evaluación. Se alinearon las aserciones para que comparen contra `RUNTIME30_NEURAL_DEFAULT_EMBEDDING_SIZE` y se fijó el contrato explícito de 32D.

- `cc7a63b4f528baac402009ffebe772631bc1cd6e`: corrige las expectativas obsoletas de pruebas y el comentario del tamaño latente.
- `5cafb259899661c49651d3faf7e85af21cf3a4ae`: activa el marcador de reconstrucción neuronal, sin cambios funcionales adicionales.
- Verificación del commit de pruebas: compilación y suites de motores, cobertura de registro y morfología/sintaxis/semántica/pragmática/integración completadas con éxito; la suite de corpus/evaluación seguía ejecutándose al registrar esta nota.
- La ejecución de entrenamiento asociada al commit de pruebas fue omitida por la condición de CI para commits cuyo mensaje empieza con `test(runtime30):`. Por tanto, no inició adquisición ni entrenamiento. La siguiente ejecución debe activarse desde un commit funcional/documental que contenga `RUNTIME30-RETRAIN-NEURAL-120K`.

No se declara aprendizaje nuevo, ni se promueve checkpoint. Estado de aceptación lingüística derivado de esta secuencia: **0/30 idiomas** hasta que una reconstrucción completa termine y supere las evaluaciones independientes pre/post, los controles de regresión y la persistencia cifrada.

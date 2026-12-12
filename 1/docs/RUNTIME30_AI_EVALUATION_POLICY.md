# RUNTIME-30 — política operativa de evaluación lingüística por IA

**Vigente desde:** 2026-12-06  
**Ámbito:** exclusivamente RUNTIME-30, carpeta `1/` del repositorio `Methos48/desarrollo`, rama `main`.  
**Autoridad:** instrucción expresa del propietario del proyecto. Este documento prevalece sobre requisitos históricos incompatibles de revisión humana.

## Decisión del propietario

RUNTIME-30 **no tendrá validación humana externa como requisito, dependencia ni puerta de aceptación**. No se planificará ni esperará un equipo de hablantes, revisores nativos, adjudicadores o autenticadores externos para continuar, integrar o finalizar el producto.

El asistente de IA asumirá la responsabilidad operativa de evaluar las capacidades lingüísticas, detectar fallos, proponer y aplicar correcciones, ejecutar regresiones y documentar los resultados. El desarrollo de las capas lingüísticas y su evaluación avanzarán en paralelo.

Esta decisión no autoriza a inventar revisores, credenciales, consensos, corpus humanos, anotaciones verificadas ni resultados. Tampoco convierte una evaluación de IA en certificación humana independiente.

## Modelo de evaluación obligatorio

La evaluación interna dirigida por IA debe cubrir, por idioma base y variante cuando existan recursos:

1. **Morfología:** segmentación morfológica, lema, categoría, flexión, derivación, rasgos y alternativas; comprobar irregularidad, productividad y límites de cobertura.
2. **Sintaxis:** constituyentes, dependencias, cláusulas, concordancia, orden, elipsis, alcance y ambigüedad; comprobar tanto estructuras conocidas como construcciones no cubiertas.
3. **Semántica contextual:** polisemia, selección de sentido, papeles semánticos, relaciones, negación, modalidad, tiempo, causalidad, correferencia y coherencia local.
4. **Pragmática y cultura:** actos de habla, implicaturas, cortesía, registro, idiomatismos, ironía, metáfora y diferencias regionales; abstenerse cuando la evidencia cultural sea insuficiente.
5. **Integración y reconciliación:** cotejar evidencia y offsets entre capas, preservar lecturas alternativas, detectar contradicciones y abstenerse de resolver casos sin soporte.
6. **Robustez:** casos adversariales, entradas ruidosas, Unicode, mezcla de idiomas, cambios de variante, textos abiertos y regresiones cruzadas.

## Protocolo de evaluación IA

- Construir y mantener conjuntos de evaluación propios, con casos positivos, negativos, ambiguos, adversariales y de abstención. Marcar cada caso según su procedencia: ejemplo original generado por IA, caso derivado de fuente externa autorizada, caso sintético de contrato o caso evaluado sobre texto real no anotado.
- No etiquetar conjuntos creados o anotados por IA como `human-gold`, `independent-gold` ni como consenso de hablantes. Usar `ai-reference`, `ai-reviewed` o `internal-evaluation`.
- Contrastar las salidas con gramáticas, diccionarios, referencias lingüísticas y corpus externos únicamente cuando su uso esté permitido por la política de corpus y su licencia/procedencia esté verificada. La política de corpus no se amplía por este documento.
- Aplicar al menos dos pasadas conceptualmente separadas: evaluación principal y revisión adversarial/contraejemplos. Registrar desacuerdos, incertidumbre y límites; una segunda pasada del mismo sistema no equivale a independencia estadística.
- Medir precisión/recall/F1 solo cuando existan etiquetas de referencia adecuadas y comparables. En otros casos informar cobertura, consistencia, tasa de abstención, errores observados y límites, sin fabricar métricas.
- Separar resultados por idioma base, variante exacta, escritura, fenómeno lingüístico, capa y versión de recursos. No extrapolar el resultado de un idioma a sus variantes.
- Conservar evidencia trazable: texto/caso permitido, locale, spans UTF-16, salida, criterio, resultado, motivo de fallo, corrección, regresión y commit. No almacenar ni publicar material externo que la política de corpus prohíba.
- Repetir la evaluación después de cada corrección relevante y ejecutar regresiones cruzadas para evitar degradaciones en otros idiomas.

## Estados y contadores

Mantener separados:

- `implementationStatus`: capacidad implementada o no.
- `runtimeExecutionStatus`: capa realmente ejecutada, parcial, no disponible o rechazada.
- `aiEvaluationStatus`: pendiente, en curso, aprobada, parcial o fallida.
- `technicalCiStatus`: build, type-check, tests, guards, benchmarks y matriz de plataformas.
- `externalHumanCertification`: `not-required` / `not-in-scope`; nunca es un bloqueo de RUNTIME-30.
- `humanGoldStatus`: solo se informa como no disponible/no requerido para esta ruta; no se usa como puerta de aceptación del producto.

No reutilizar el antiguo contador `0/30` y `0/97` de aceptación humana como si fuera el progreso de evaluación IA. Hasta que se ejecute una evaluación IA documentada para cada unidad, informar `AI-evaluated: pendiente de medición` o el conteo exacto obtenido. No transformar pruebas técnicas en aprobación lingüística.

## Criterio de aceptación operativa RUNTIME-30

Un idioma o variante puede marcarse como **AI-evaluated / accepted-internal** solo cuando:
- sus capacidades declaradas se ejecutan realmente en el runtime;
- existe cobertura evaluada de las cinco capas y de la integración;
- se han ejecutado casos ordinarios, ambiguos, negativos y adversariales apropiados;
- los resultados, errores, abstenciones y limitaciones están documentados;
- las regresiones pertinentes pasan en el commit indicado;
- no existen fallos críticos conocidos ocultos por promedios o por otras variantes.

La aceptación interna por IA debe permanecer claramente etiquetada como tal. No significa validación humana independiente, certificación nativa ni comprensión universal. Los requisitos de producto deben describir la cobertura y las limitaciones concretas, no afirmar perfección absoluta.

## Responsabilidad y prioridad

El asistente debe trabajar sobre el repositorio real, en `main`, respetar las instrucciones del propietario, revisar el estado antes de editar, implementar cambios funcionales, ejecutar CI y actualizar la documentación persistente. No debe pedir al propietario que programe, consiga revisores o repita autorizaciones ya concedidas.

La prioridad es el avance práctico de RUNTIME-30: morfología, sintaxis, semántica, relaciones gramaticales/semánticas, pragmática, ambigüedad, cobertura regional, integración y evaluación IA en paralelo.

## Corpus y propiedad intelectual

Esta política no amplía ni sustituye `PROJECT_PERMISSIONS.md`, `AGENTS.md` ni `1/data/external-corpus/authorized-literature-sources-v1.json` en materia de fuentes. Solo pueden usarse las fuentes exactas y operaciones autorizadas por esas reglas. Mantener licencias, jurisdicción, procedencia, hashes y restricciones de privacidad. No copiar código de terceros ni presentar corpus de terceros como propiedad original del proyecto.

## Documentos históricos

Las referencias anteriores a validación humana obligatoria, doble revisión, adjudicación externa, autenticación de hablantes o contadores 0/30 y 0/97 se conservan únicamente como registro histórico de la política anterior. No son tareas pendientes, no son puertas de aceptación y no pueden bloquear el desarrollo actual. Si un documento operativo contradice esta política, esta política vigente prevalece y el documento contradictorio debe actualizarse.


## Corrección de la puerta de aceptación interna — 2026-12-08

La implementación inicial del ledger exigía dos anotadores humanos distintos para que un caso pudiera contar como aprobado. Esa condición contradecía la decisión operativa vigente de que la evaluación IA interna no depende de revisores externos. Se corrigió `isEligiblePassingCase`: la anotación humana doble sigue admitida y validada cuando se proporciona, pero es opcional y no bloquea la aceptación interna.

La elegibilidad ahora exige simultáneamente: resultado aprobado, procedencia admisible (no `synthetic-contract` ni `real-unannotated`), capacidad implementada, ejecución real del runtime y CI aprobada. Los casos `authorized-external` siguen exigiendo autorización CC0 o dominio público estructurada, prueba de licencia/procedencia y SHA-256. La aceptación se denomina siempre `accepted-internal`; no equivale a gold humano ni a certificación independiente.

La regresión cubre matrices completas `ai-original` y `project-original` sin anotación humana, y confirma que los casos sintéticos/de texto real sin anotación no pueden aprobar. La anotación humana mal formada sigue rechazándose. Commits: `204e6e6` (puerta), `ea5d934` (pruebas), `f901fa4` (contrato de anotación opcional). Build y suite deben pasar en CI antes de atribuir la corrección como validada.

## Implementación del ledger de evaluación por IA — 2026-12-06

Se incorporó `src/runtime30-ai-evaluation-ledger.ts` y su exportación pública. El componente deriva el estado por tag exacto del catálogo, sin heredar aceptación desde el idioma base hacia una variante ni en sentido inverso.

- Universo de evaluación: los 30 idiomas base y los tags regionales catalogados (97 tags en total).
- Matriz por tag: seis dimensiones (`morphology`, `syntax`, `semantics`, `pragmatics`, `integration`, `robustness`) y cinco escenarios (`ordinary`, `negative`, `ambiguous`, `adversarial`, `abstention`): 30 celdas requeridas por tag.
- Cada registro exige clasificación de procedencia, resultado, estado de implementación, ejecución real del runtime, estado de CI, referencias de evidencia, commit y versión del runtime. No almacena texto bruto.
- **Ruta vigente de corrección lingüística (actualizada el 2026-12-08):** la evaluación interna por IA y los casos originales del proyecto pueden contribuir a `accepted-internal` sin revisores externos. Se requieren procedencia admisible, criterio documentado, capacidad implementada, ejecución real del runtime, referencias de evidencia y CI aprobada. Los casos `synthetic-contract` y `real-unannotated` siguen siendo diagnósticos y no aportan cobertura lingüística aceptada.
- La anotación humana doble es opcional. Si se proporciona, el ledger valida dos identificadores pseudónimos distintos, versión de guía, referencia de adjudicación y resolución de desacuerdos; esos metadatos no convierten por sí solos el resultado en gold independiente ni en certificación humana.
- `accepted-internal` solo se deriva si las 30 celdas tienen evidencia aprobada y, además, implementación completa, ejecución real y CI aprobada. Fallos, CI fallida o ejecución rechazada impiden la aceptación; casos inconclusos no se cuentan como aprobados.
- Los tags base y variantes se contabilizan por separado. Un caso `pt` no aprueba `pt-BR`, por ejemplo.
- La suite del ledger prueba catálogo, estados pendientes/parciales/fallidos, aceptación exacta de una variante, IDs duplicados, referencias ausentes y el bloqueo por CI fallida.

**Límite actual:** la implementación del ledger y sus pruebas no equivalen a haber completado las evaluaciones lingüísticas. No se deben contabilizar tags como aceptados hasta cargar casos reales de evaluación IA con sus referencias y regresiones. Los casos generados por IA siguen clasificados como evaluación interna, nunca como gold humano independiente. La anotación humana doble es opcional: cuando se aporta, el ledger valida sus metadatos y los conserva para auditoría; su ausencia no bloquea `accepted-internal` y su presencia no convierte el resultado en gold independiente ni en certificación humana.

## Corrección del evaluador en vivo — 2026-12-09

- Los casos `real-unannotated` se pueden ejecutar para inspección exploratoria y medir cobertura/abstención, pero su resultado siempre es `inconclusive`; una expectativa escrita sin referencia verificable no los convierte en Gold ni en una aprobación lingüística.
- Un caso clasificado como `real-unannotated` no puede llevar metadatos de anotación humana. Cuando existan referencias internas originales o anotaciones verificables, se debe usar la clase de procedencia correspondiente y conservar la trazabilidad.
- La exactitud del evaluador en vivo se calcula como `passed / (passed + failed)`. Las ejecuciones inconclusas se excluyen del denominador, no se cuentan como aprobaciones ni como fallos.
- Los informes incluyen métricas `perSourceClass` para separar `project-original`, `ai-original`, `authorized-external`, `synthetic-contract` y `real-unannotated`. No combinar estos grupos para declarar comprensión independiente.
- Esquema del evaluador actualizado a `runtime30-live-evaluation/1.1.0`. Esta corrección mejora la honestidad de medición; no acredita por sí sola comprensión real de ningún idioma.


## Revisión interna IA de recursos lingüísticos propios — 2026-12-09

Se añadió el modo explícito `ai-internal` para que los recursos propios puedan pasar por evaluación interna sin fingir identidades de revisores humanos. El modo humano existente se conserva como `human-double`; los manifiestos heredados aprobados sin modo explícito se normalizan a ese modo.

Una aprobación de recurso `ai-internal` solo es válida si contiene:
- una referencia distinta para la revisión primaria y otra para la revisión adversarial;
- la política `RUNTIME30_AI_EVALUATION_POLICY` y el esquema `runtime30-ai-resource-review/1.0.0`;
- SHA-256 revisado idéntico al SHA-256 declarado para los bytes del recurso;
- cero hallazgos bloqueantes, fecha UTC y una lista vacía de revisores humanos.

Los cargadores propagan modo y referencias a la procedencia de las salidas morfológicas, reglas de paradigmas y sintaxis. El léxico exige, además, que cada fila tenga estado `approved-ai-internal-review` y que sus dos referencias, evidencia y fecha coincidan exactamente con la atestación del recurso. No se mezclan recursos `human-double` y `ai-internal` en un mismo conjunto léxico.

**Este mecanismo no aprueba por sí solo los borradores existentes.** Un recurso solo entra al runtime cuando el manifiesto está aprobado con la atestación ligada a su hash y las filas/reglas correspondientes pasan sus validaciones. Los recursos pendientes permanecen pendientes. Los casos `synthetic-contract` y `real-unannotated` siguen sin aportar aceptación lingüística.

El modo `ai-internal` nunca satisface la familia `gold-evaluation`: Gold continúa requiriendo revisión humana doble y referencia de adjudicación. La aceptación `accepted-internal` no equivale a certificación independiente, competencia nativa ni comprensión universal.

La CI añade regresiones para hash incorrecto, referencias duplicadas, ausencia de pasada adversarial, revisores humanos ficticios, mezcla de modos y prohibición de usar revisión IA para Gold.


## Integración de revisión IA interna con segmentación léxica — 2026-12-09

La ruta de carga de paquetes léxicos ya admitía `approved-ai-internal-review`, con dos referencias distintas y atestación de recurso vinculada al SHA-256 del manifiesto. La segmentación de palabras aún rechazaba esas mismas filas, aceptaba únicamente `approved-native-speaker-review` y no permitía el campo `aiReviewReferences`. Esto impedía que el mecanismo de revisión interna llegara a la capa de segmentación.

Se corrigió el contrato del segmentador (engine `0.4.13`): acepta filas aprobadas mediante revisión humana doble o IA interna; para IA exige exactamente dos referencias distintas, ausencia de referencias de revisores humanos, evidencia y fecha UTC canónica. Preserva las referencias en la salida normalizada. El reconocimiento de estructuras anidadas congeladas también incluye `aiReviewReferences`, evitando reutilizar una validación cacheada si esa lista sigue siendo mutable.

La verificación del SHA-256 y la coherencia entre atestación del manifiesto y filas sigue siendo responsabilidad del cargador del paquete. La aceptación por IA continúa siendo interna, nunca Gold humano ni certificación independiente. Los recursos que todavía figuren como `pending` no se activan por este cambio.


## Propagación de revisión IA a semántica, roles y pragmática — 2026-12-09

Se corrigió una segunda desconexión del contrato de procedencia: los cargadores de contexto semántico, marcos de roles semánticos y pragmática aceptaban recursos aprobados, pero las salidas solo conservaban referencias de revisores humanos. Ahora las tres capas normalizan y propagan `reviewMode` (`human-double` o `ai-internal`) y, cuando corresponde, las referencias primaria y adversarial de IA.

- `language-semantic-context.ts`: los candidatos de desambiguación contextual conservan modo y referencias IA.
- `language-semantic-relations.ts`: las entradas y candidatos de marcos semánticos conservan modo y referencias IA.
- `language-pragmatics.ts`: los patrones idiomáticos y pragmáticos conservan modo y referencias IA.
- `runtime30-language-specialist-engine.ts`: la evidencia idiomática/cultural copia esas referencias a su campo de procedencia para auditoría.
- Las atestaciones siguen siendo validadas por el manifiesto y ligadas al SHA-256 de los bytes exactos. Hashes incorrectos se rechazan.

Se añadieron regresiones de carga válida, preservación de metadatos y rechazo de atestaciones ligadas a otro hash. El test de integración del especialista ahora usa referencias IA explícitas y una lista de revisores humanos vacía, en lugar de etiquetar una referencia IA como identidad de revisor humano.

Las versiones de motor afectadas suben a semántica contextual `0.4.1`, pragmática `0.5.1` y relaciones semánticas `0.3.1`. Este cambio solo habilita la trazabilidad de recursos que ya tengan revisión interna válida. No aprueba automáticamente paquetes pendientes, no valida la corrección lingüística de sus contenidos y no convierte `accepted-internal` en Gold humano ni en comprensión independiente.


## Correspondencia obligatoria entre dimensión y capas ejecutadas — 2026-12-12

El evaluador en vivo valida ahora que la dimensión declarada esté realmente representada por las capas solicitadas al runtime. Evita que una ejecución ortográfica, por ejemplo, rellene por error una celda de semántica o pragmática.

- `morphology` requiere `morphology`.
- `syntax` admite `syntax` o `grammatical-relations`.
- `semantics` admite `semantics` o `semantic-relations`.
- `pragmatics` admite `pragmatics`, `idioms` o `cultural-pragmatics`.
- `integration` exige al menos dos capas de análisis distintas para que exista una reconciliación entre evidencias.
- `robustness` es transversal; el escenario registrado proporciona la condición de estrés y la prueba debe solicitar al menos una capa.

Las combinaciones incompatibles se rechazan antes de invocar los motores. Las pruebas cubren rechazos deliberados y las familias válidas. Esta corrección protege la integridad de la matriz de evaluación; no aumenta por sí misma la cobertura lingüística ni aprueba ningún idioma.

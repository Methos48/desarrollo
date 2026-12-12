# RUNTIME-30 — informe verificable de ejecución

**Fecha del registro:** 2026-12-07  
**Repositorio:** `Methos48/desarrollo`  
**Rama:** `main`  
**CI técnica de este repositorio:** commit `9d80b106e8ac0084b9c039a28930091f9eb0f3be`, workflow `47913957113` en `success` (build/TypeScript y 554 pruebas PASS, 0 FAIL). Esta CI no ejecutó adquisición ni entrenamiento.  
**Nota de procedencia:** las referencias históricas a workflows `#47754018866`, `#47634270618`, `#47763075665` y `#47763075720` apuntan a `jmpixelapp-jpg/desarrollo`; no son ejecuciones de `Methos48/desarrollo` y no deben usarse como prueba de compilación o tests de este repositorio.

## Métricas históricas externas — no acreditadas para Methos48/desarrollo

> **Advertencia de procedencia:** las cifras de esta sección proceden de un informe histórico asociado a `jmpixelapp-jpg/desarrollo`. Las referencias de ejecución en el material histórico no son ejecuciones del repositorio actual. No contabilizar aquí las fuentes, ejemplos, modelos o checkpoints como adquiridos o entrenados en `Methos48/desarrollo`.

El material histórico describe una ejecución que afirma adquisición y entrenamiento de los tres motores. Esa ejecución no aparece en el historial de Actions de `Methos48/desarrollo`; sus métricas se conservan únicamente como antecedente externo y no demuestran actividad del repositorio actual.

| Indicador | Resultado registrado |
|---|---:|
| Idiomas base procesados por el entrenamiento | 30/30 |
| Recursos nuevos procesados por el modo estadístico | 141 |
| Recursos nuevos procesados por el modo neuronal | 141 |
| Puntos de código usados por el muestreo neuronal | 1.432.486 |
| Ejemplos de entrenamiento neuronal | 1.430.846 |
| Idiomas entrenados por el motor neuronal | 30 |
| Tamaño del vocabulario neuronal | 6.295 (límite 8.192) |
| Ventana de contexto neuronal | 8 puntos de código |
| Secuencias de entrenamiento por idioma | 12 |
| Checkpoint neuronal temporal | 2.213.216 bytes |
| Bundle temporal de checkpoints | 72.242.953 bytes |

El log identifica el modelo como `runtime30-position-aware-char-context-v4`, modo estadístico `full-rebuild`, modo neuronal `initial-training` y modo especialista `initial-full-corpus-rebuild`.

## Integridad, privacidad y trazabilidad

- `rawTextPersisted=false` y `rawTextUploaded=false`.
- `neuralModelTrained=true`.
- `independentGoldValidation=false`.
- SHA-256 del checkpoint neuronal temporal: `74456e342b5c20565117cb1f55efda200fe5442257bc87efe2e95be496bc74f9`.
- SHA-256 del bundle temporal: `d11fcad735eab33641cf9b56ab2668fa53324f037b14c9bc0192aeb07a33ef18`.
- El job ejecutó el paso de limpieza que elimina el directorio temporal al finalizar. Los hashes permiten identificar los artefactos de esa ejecución, pero **no** significan que los pesos estén retenidos. No hay checkpoint persistente disponible acreditado por este workflow.
- No se publicaron corpus, textos brutos, OCR, checkpoints ni artefactos de entrenamiento.

## Límite crítico: variantes regionales

El propio informe de entrenamiento registra:

`variantTrainingStatus = not-trained-separately; all corpus documents are assigned to their 30 base-language profiles`.

Por tanto, el resultado acredita entrenamiento por los 30 idiomas base, **no entrenamiento separado ni aceptación de las 97 variantes**. Los tags regionales presentes en los metadatos de fuentes tampoco prueban cobertura de todas las variantes objetivo. Se requiere un ciclo posterior con asignación locale-específica, particiones y métricas por variante; no se debe inferir rendimiento regional a partir del perfil base.

## Alcance real de los motores

- **Estadístico:** rebuild de perfiles con las 141 fuentes procesadas. El perfil de n-gramas es una señal ortográfica/distribucional, no comprensión lingüística.
- **Neuronal propio:** entrenamiento real confirmado de v4 con 30 idiomas y ventana de ocho puntos de código. El objetivo registrado es predicción contextual local de caracteres; no demuestra por sí mismo morfología, sintaxis, semántica ni pragmática.
- **Lingüístico especialista:** el pipeline ejecutó el modo de preentrenamiento especialista sobre el corpus. Sus agregados no equivalen a análisis lingüístico validado ni sustituyen los recursos explícitos por idioma/variante.
- **Integración/evaluación:** el job verificó el consumo del bundle por el runtime. Esta ejecución no constituye evaluación lingüística independiente ni aceptación interna completa de las cinco capas por cada variante.

La CI técnica focal que verificó el nuevo schema y las regresiones del preentrenamiento está documentada en [#47634270618](https://github.com/jmpixelapp-jpg/desarrollo/actions/runs/47634270618): 2.385/2.385 pruebas y 9/9 guardas reportadas como aprobadas. Esa CI es evidencia técnica, no gold lingüístico.

## Próximas tareas técnicas

1. Implementar retención privada persistente de checkpoints con control de acceso, versionado, manifiesto, hash y restauración comprobable; mantenerlos fuera del repositorio y de artefactos públicos.
2. Añadir muestreo, perfiles, evaluación y reporte separados por locale para las 97 variantes, sin etiquetar una variante como cubierta por herencia del idioma base.
3. Ampliar los objetivos neuronales más allá de predicción de caracteres únicamente cuando exista una tarea propia definida, datos autorizados adecuados y evaluación reproducible.
4. Ejecutar la matriz IA por idioma, variante y capa: morfología, sintaxis, semántica contextual, pragmática/cultura, integración y robustez adversarial; registrar abstenciones y fallos.
5. Medir regresiones, latencia, memoria y generalización por escritura, género y región. No convertir pérdida de entrenamiento en una medida de comprensión.

## Criterio de comunicación

Este informe separa adquisición/entrenamiento ejecutados, verificación técnica, integración observada y capacidades aún no demostradas. No declara las 97 variantes terminadas, no atribuye validación humana y no afirma que exista un checkpoint persistente.


## Referencia histórica de CI en jmpixelapp-jpg/desarrollo — no es verificación de este repositorio

La ejecución posterior a este informe terminó correctamente:

- Runtime Node.js 26 en Windows, Ubuntu y macOS: **3/3 jobs success**.
- QA de Área 1: **2.435/2.435 pruebas aprobadas**, 0 fallidas; type-check/build, auditoría de normalización Unicode, tablas Unicode generadas y benchmark ejecutados.
- Guardas de política de corpus: **9/9 pruebas aprobadas**, incluidos rechazo de CC-BY, fuentes no verificadas y fuentes fuera de allowlist.
- Verificación de muestras originales: **90 muestras propias en 30 idiomas (3 por idioma)**; las revisiones nativas permanecen pendientes y el contador de corpus empírico de ese paquete de muestras propias es 0.
- Las etapas de adquisición Tatoeba, Universal Dependencies y Common Voice del workflow general quedaron **skipped**. No las cuento como adquisición ni entrenamiento en esta ejecución.
- El informe de cobertura de paquetes sigue mostrando estados parciales, con pares variante/familia faltantes, no verificados o sin aprobación. Por tanto, CI verde no equivale a cobertura lingüística completa.

Ejecuciones: [matriz y QA #47763075665](https://github.com/jmpixelapp-jpg/desarrollo/actions/runs/47763075665) · [guardas #47763075720](https://github.com/jmpixelapp-jpg/desarrollo/actions/runs/47763075720).

**Conclusión histórica para jmpixelapp-jpg/desarrollo:** allí se registró compilación y regresiones técnicas; esto no demuestra el estado de `Methos48/desarrollo`. La cobertura de 97 variantes, los recursos lingüísticos aprobados por variante, la evaluación IA completa y la retención remota de checkpoints todavía no están acreditados. El entrenamiento neuronal sigue siendo predicción local de siguiente carácter, no comprensión profunda.


## Ejecución paralela adicional — 2026-12-07 06:27 UTC

### Integración RUNTIME-30
- Commit `39e40371`: el orquestador ahora rechaza IDs de evidencia que colisionan entre motores, no solo duplicados dentro de una respuesta individual.
- Commit `06ca3f43`: añade regresión que simula una colisión estadístico/neural y comprueba que la respuesta conflictiva se excluya sin perder evidencias válidas de los otros motores.
- CI #47763524875 terminó en **success**: compilación/type-check y regresiones; **2.436/2.436 pruebas** y **9/9 guardas de política**, 0 fallidas. El job declara expresamente que es una verificación sintética/de referencia y no invoca adquisición de corpus.
- Para evitar la cola de concurrencia anterior, el grupo de concurrencia del workflow de entrenamiento privado pasó de v8 a v9 (commit `ce3cb9c5`). Se inició la ejecución #47763891282. En la última consulta estaba en compilación y verificación de allowlist; la adquisición y el entrenamiento todavía no habían comenzado. No atribuirle nuevos datos ni pesos hasta que termine.

### COMPRENSIÓN-30
- La ejecución #47763633859 terminó correctamente: build, suite completa, entrenamiento DATA-77 y publicación del informe agregado.
- Entrenamiento con **1.940 documentos originales del proyecto**, **3.656 ejemplos de entrenamiento** y **10.368 ejemplos de evaluación**, distribuidos en ocho tareas (personaje, memoria, evento, diálogo, referencia, temporalidad, causalidad y coherencia).
- Exactitud agregada reportada: **87,74% frente a etiquetas débiles** generadas por reglas; no es gold humano ni prueba de comprensión generalizable. El informe conserva `goldEvaluation=false` y `productionEligible=false`.
- La ejecución #47763552556 había fallado tras 2.961 pruebas aprobadas por un `SyntaxError` al cargar el script de entrenamiento; la versión posterior del script y la ejecución #47763633859 terminaron correctamente. La corrección no convierte la métrica de etiquetas débiles en validación independiente.

### DATA-30
- El piloto de adquisición rumano/tamil #47763872457 seguía ejecutando las pruebas de Área 2; adquisición de textos ELTeC-rom y Project Madurai, entrenamiento y evaluación aún estaban pendientes en la última lectura.
- Una ejecución anterior (#47763844577) fue cancelada antes de la adquisición. No contarla como adquisición ni entrenamiento completado.

### Límites vigentes
- La ejecución de COMPRENSIÓN-30 usa DATA-77 original del proyecto; no es evidencia de que se hayan incorporado corpus externos.
- La ejecución RUNTIME-30 #47763891282 es la que debe confirmar el siguiente ciclo de adquisición/entrenamiento CC0/PD de sus 141 candidatos; hasta completar el paso de adquisición no hay nuevos conteos.
- No se ha acreditado entrenamiento independiente de las 97 variantes ni persistencia remota de checkpoints en esta tanda.


### Actualización de ejecución — 2026-12-07 06:29 UTC

- RUNTIME-30 #47763891282 superó la compilación y validación de la allowlist y entró en la etapa de adquisición/entrenamiento privado. La etapa seguía activa en la última consulta; aún no se dispone de un resultado final ni de nuevos conteos verificables.
- DATA-30 #47763872457: **1.351/1.351 pruebas del Área 2 aprobadas**. La adquisición ELTeC-rom terminó con 88 documentos aceptados, 0 en cuarentena y 2.000/500/500 ejemplos seleccionados para train/dev/test. El paso tamil falló: las cuatro obras configuradas no produjeron un conjunto válido de train/dev/test y el resumen indicó 0 train, 0 dev y 500 test. El pipeline se detuvo antes de combinar y entrenar el piloto. Por tanto, los 88 documentos rumanos se cuentan como adquiridos en la etapa privada, no como entrenamiento completado.
- El informe de fallo se conserva en la ejecución [DATA-30 #47763872457](https://github.com/jmpixelapp-jpg/desarrollo/actions/runs/47763872457). No se relajó el control de derechos ni se forzó la división de un mismo documento entre entrenamiento y evaluación.
- La integración narrativa Área 2→3 #47763872528 seguía en ejecución; no se declara aprobada hasta que finalice.


### Actualización de entrenamiento y calidad — 2026-12-07 06:31 UTC

- COMPRENSIÓN-30 #47764132465 terminó correctamente. La suite reportó **2.961/2.961 pruebas aprobadas**; el entrenamiento de ocho tareas se completó con 3.656 ejemplos de entrenamiento y 10.368 de evaluación.
- Exactitud agregada de evaluación frente a etiquetas débiles: **87,74%**. Por tarea, los resultados más débiles son **referencia 62,73%** (813/1.296) y **diálogo 87,73%** (1.137/1.296). El resto: personaje 95,60%, memoria 95,60%, evento 89,66%, temporalidad 83,56%, causalidad 95,76% y coherencia 91,28%.
- La calibración frente a etiquetas débiles también identifica diálogo como área débil (**50,27%**) y referencia en **73,26%**. Próxima mejora prioritaria: más ejemplos difíciles y negativos controlados para resolución de correferencia/referencia y atribución de diálogo; mantener evaluación separada por documento y evitar aumentar artificialmente la puntuación con etiquetas generadas por las mismas reglas.
- El reporte de entrenamiento muestra 30/30 idiomas y 97/97 etiquetas regionales presentes en su cobertura de datos de entrenamiento. Esto significa cobertura de etiquetas en el conjunto evaluado; **no demuestra 97 corpus regionales independientes, revisión nativa por variante ni entrenamiento lingüístico separado por locale**.
- Área 3 Literary Analysis Quality #47764132436 terminó con éxito y su suite también reportó **2.961/2.961 pruebas**.
- La integración narrativa Área 2→3 #47764221096 y el contrato cruzado #47764199955 continuaban en ejecución en la última consulta.
- DATA-30 #47764221014 fue cancelada antes de la adquisición. No se cuenta como entrenamiento completado.
- RUNTIME-30 #47763891282 continúa activo en la etapa de adquisición/entrenamiento privado; los logs de esa etapa aún no están disponibles. No se afirma todavía un nuevo total de obras o ejemplos.
- El ciclo de adquisición y entrenamiento de Area 1 #47764200020 está en cola. El preflight inicial ya tiene TypeScript/build y QA pendientes; los pasos de adquisición no han comenzado.

**Prioridad técnica derivada de los resultados:** reforzar referencia/correferencia y atribución de diálogo en COMPRENSIÓN-30, cerrar la adquisición tamil sin romper la separación train/dev/test por obra, completar el entrenamiento RUNTIME-30 y exigir evidencia por variante antes de considerar las 97 variantes listas.

### Actualización de COMPRENSIÓN-30 — 2026-12-07 06:38 UTC

- Se restauró en main la separación estratificada por idioma/tag exacto: development se distribuye entre entrenamiento y calibración, validation se integra de forma determinista en esos dos grupos y test permanece intacto. Se bloquea la fuga de una misma obra entre particiones.
- Se añadió selección de hiperparámetros mediante la partición de calibración (2, 4 y 6 épocas), con macro-exactitud de las ocho tareas como objetivo y micro-exactitud para desempate.
- La ejecución [COMPRENSIÓN-30 #47765140479](https://github.com/jmpixelapp-jpg/desarrollo/actions/runs/47765140479) terminó en success: build, suite completa, entrenamiento, calibración, evaluación y publicación del checkpoint/reporte agregado.
- Modelo propio: unicode-token-elman-rnn-bptt-multitask-v1, versión 0.3.0.
- Particiones por documento: 457 train, 187 calibration, 1.296 test (1.940 en total). Por ejemplos/tareas: 3.656 train, 1.496 calibration, 10.368 test.
- Hiperparámetros seleccionados por calibración: tokenSize 24, hiddenSize 16, ventana 53 tokens, 6 épocas, learning rate 0,025, seed 3012026.
- Exactitud frente a etiquetas débiles: calibración 84,63%; test 87,74%. Por tarea en test: personaje 95,60%, memoria 95,60%, evento 89,66%, diálogo 87,73%, referencia 62,73%, temporalidad 83,56%, causalidad 95,76%, coherencia 91,28%.
- Este ciclo no incorporó corpus externos (externalExamples=0); usó los 1.940 documentos originales asistidos por IA de DATA-77. No presentarlo como entrenamiento externo ni como validación gold. El informe declara goldEvaluation=false y productionEligible=false.
- La cobertura reportada es 30/30 idiomas y 97/97 tags exactos en las particiones del corpus original. Es cobertura de datos propios por etiqueta, no certificación humana de cada variante ni evidencia de corpus externos regionales.
- El workflow Área 3 #47765140493 terminó correctamente. La integración Área 2→3 #47765140430 seguía activa en la última consulta.
- El ciclo externo RUNTIME-30 #47763891282 sigue sin resultado final visible; no se suman nuevos documentos ni pesos a las métricas hasta que termine.


### Resiliencia de adquisición CC0/dominio público — 2026-12-07 06:46 UTC

- El ciclo anterior #47763891282 alcanzó muestras válidas en los 30 idiomas, pero tres fuentes Gutenberg devolvieron HTTP 504 (francés, rumano y danés) después de los reintentos acotados. El job terminó antes del entrenamiento; esa adquisición parcial no se contabiliza como modelo entrenado.
- En los commits `5789d6bc` y `d0d2f355`, el colector ahora pone en cuarentena únicamente fallos transitorios HTTP 5xx por fuente y continúa con las demás. No se omiten fallos de licencia, procedencia, hash, parsing ni reconstrucción del runtime.
- El entrenamiento admite el subconjunto efectivamente descargado solo si conserva las 30 lenguas y el mínimo agregado de 4.000 puntos de código por lengua. Cada muestra sigue vinculada a una entrada exacta de la allowlist; el informe registra IDs y códigos de las fuentes temporalmente fallidas. Si una fuente previamente entrenada deja de estar presente, el control de versiones de checkpoint fuerza el reinicio seguro del agregado afectado.
- Se añadió una regresión que simula un 504 en una fuente inglesa y verifica que el resto puede completar la validación 30/30 sin rebajar derechos.
- La verificación sintética y de política RUNTIME-30 #47766312977 terminó en success. La nueva adquisición/entrenamiento privado #47766313100 superó compilación y allowlist y estaba en la etapa de adquisición/entrenamiento al registrar esta actualización; todavía no se publican cifras nuevas de entrenamiento.
- No se habilitaron Tatoeba, UD ni Common Voice genérico: sus pasos continúan deshabilitados por la política vigente. La ruta externa activa sigue limitada a las obras individualmente verificadas CC0/dominio público de la allowlist.

## Matriz explícita de entrenamiento por etiqueta — implementación 2026-12-07

Se actualizó `scripts/train-approved-literature-runtime30.mjs` para emitir `variantTrainingMatrix` con una fila para cada una de las **97 etiquetas exactas** del catálogo. La matriz separa:

- fuentes asignadas al modelo base de cada uno de los 30 idiomas;
- fuentes cuyo locale coincide exactamente con una variante;
- puntos de código asociados a ese locale exacto;
- variantes con datos de locale disponibles pero todavía asignados al modelo base;
- variantes sin fuente específica registrada;
- entrenamiento separado y evaluación independiente (ambos permanecen en cero hasta que existan ejecuciones verificables).

El reporte pasa a esquema `1.10.0`. Se añadieron regresiones para exigir 97 tags únicos, 30 modelos base, cero variantes falsamente declaradas como entrenadas y cero evaluaciones independientes inventadas. Esta implementación mejora la trazabilidad y evita inferir entrenamiento regional a partir de metadatos; **no ejecuta por sí misma un entrenamiento nuevo por variante**.

Commits en `Methos48/desarrollo/main`:
- `7369a1a4` — matriz de preparación de las 97 etiquetas en el entrenador.
- `66f57af6` — regresiones de cobertura y estado por variante.

**Verificación de esta modificación:** los blobs publicados fueron recuperados y comparados con los commits. No hay ejecuciones de GitHub Actions asociadas a estos commits en el repositorio destino; por tanto, build y pruebas de esta modificación quedan pendientes de ejecución. La última evidencia de entrenamiento real de corpus sigue siendo el workflow documentado anteriormente, no esta modificación de reporte.

## Seguridad de checkpoints y corrección de procedencia — continuación 2026-12-07

### Motor neuronal / persistencia privada

Se añadió `src/runtime30-private-checkpoint-crypto.ts`, una primitiva de cifrado autenticado AES-256-GCM para bytes de checkpoints propios. Incluye IV aleatorio de 96 bits, etiqueta de autenticación, AAD ligada al identificador estable del artefacto, hash SHA-256 del texto claro y límites de tamaño. La clave de 32 bytes se suministra externamente y nunca forma parte del sobre cifrado. Se exportó desde `src/index.ts`.

Se añadió `scripts/encrypt-runtime30-private-artifacts.mjs` para cifrar archivos privados fuera del repositorio mediante `RUNTIME30_CHECKPOINT_ENCRYPTION_KEY` (base64 de 32 bytes). El comando crea el destino con permisos restrictivos y no imprime la clave ni el contenido. Ejemplo de uso después de compilar:

```sh
RUNTIME30_CHECKPOINT_ENCRYPTION_KEY="$RUNTIME30_CHECKPOINT_ENCRYPTION_KEY" node scripts/encrypt-runtime30-private-artifacts.mjs --input=/ruta-privada/checkpoint.json --output=/ruta-privada/checkpoint.enc.json --artifact-id=runtime30-neural-v1
```

Pruebas nuevas: round-trip, clave incorrecta, sustitución de ID, manipulación del ciphertext, validación de argumentos y permisos del archivo. **La primitiva y el comando ya están añadidos, pero todavía no están conectados automáticamente al entrenador principal ni al proceso de reanudación**; hasta completar ese cableado, el entrenador anterior sigue escribiendo checkpoints privados en formato JSON sin cifrar. No se debe confundir la disponibilidad de cifrado con el cifrado efectivo de todos los checkpoints.

### Motor lingüístico especializado

Se corrigió el marcador de procedencia de la evidencia de preentrenamiento estadístico: ahora declara `authorized-statistical-profile`, coincidiendo con el contrato y las pruebas del motor. El contenido sigue etiquetado como observación distributiva auto-supervisada; no se convierte en análisis morfológico, sintáctico ni semántico validado.

### Integración y evaluación

Los nuevos tests de cifrado y las regresiones del motor especializado se incorporan a la detección automática de suites `.test.mjs` del ejecutor del proyecto. No se ha podido ejecutar todavía `npm run typecheck`, `npm run build` ni el runner de pruebas en el entorno GitHub conectado. Por tanto, los cambios están publicados, pero su estado de validación queda pendiente.

Commits de esta continuación: `28f20e34`, `f5a41371`, `5962bb37`, `fbdbe17c`, `ea13cc04`, `83650b05`, `74bfed48`.

Corrección posterior de seguridad: se rechazan payloads vacíos en el cifrador y se añadió la regresión correspondiente (`0ef5e59d`, `1538f978`).

## Entrenamiento especialista separado por locale exacto — 2026-12-07

El entrenador ahora conserva dos flujos distintos de documentos:

- Los 30 perfiles base estadísticos y neuronales siguen recibiendo sus documentos bajo el tag base, sin mezclar el entrenamiento neuronal base con etiquetas regionales.
- Un flujo adicional envía al preentrenador especialista solo documentos cuyo `source.locale` resuelve a una variante exacta y canónica aceptada por `LANGUAGE_CATALOG`. Las etiquetas no catalogadas (por ejemplo `en-IN`, `en-IE`, `en-JM`, `en-NZ` y `en-ZA`) no se promueven a variantes aceptadas ni se renombran como otra región.

En la allowlist vigente de 141 recursos hay datos exactos para 18 variantes catalogadas: `de-AT`, `de-DE`, `en-AU`, `en-CA`, `en-GB`, `en-US`, `es-ES`, `es-MX`, `fr-CA`, `fr-FR`, `nb-NO`, `nn-NO`, `pt-BR`, `pt-PT`, `sv-SE`, `zh-CN`, `zh-Hans` y `zh-Hant`. El pipeline genera un checkpoint especialista privado adicional con observaciones distributivas de las nueve capas para esos locales, registra sus etiquetas, documentos, hash y bytes, y lo incluye en el bundle privado.

**Alcance que no debe sobreinterpretarse (corregido el 2026-12-09):** el adaptador Runtime30LanguageDocumentSpecialistEngine sí consume el checkpoint mediante #buildDistributionalEvidence y compara rasgos hasheados observados con perfiles entrenados para las capas especialista. La salida es evidencia distribucional provisional con estado candidate o abstained, nunca supported; no constituye un parse morfológico, sintáctico, semántico, pragmático ni cultural validado, no resuelve el significado por sí sola y no equivale a entrenamiento neuronal regional. Por tanto, el checkpoint está conectado a inferencia como señal candidata, pero **no demuestra comprensión lingüística** ni sustituye la evaluación independiente.

Se añadieron aserciones para los 18 locales exactos, nueve capas, salida privada, hash y presencia en el bundle. La compilación y la suite completa siguen pendientes de ejecución; el conector GitHub no ofrece aquí un entorno de ejecución de Node para este repositorio.

## Advertencia de atribución y estado de validación de Methos48 — 2026-12-07

Las cifras y workflows de la primera parte del documento se originaron en `jmpixelapp-jpg/desarrollo`. Se conserva esa información como antecedente histórico, pero no es evidencia de ejecución del repositorio actual `Methos48/desarrollo`. Los commits de esta rama incorporan ahora el flujo de 18 perfiles especialistas regionales exactos y su composición para el runtime. El test de selección de perfil regional se añadió, pero ni build, typecheck ni la suite de pruebas de esta rama han sido ejecutados por el conector disponible; quedan pendientes de CI o ejecución local.

## Integración del perfil regional en el motor especialista — actualización 2026-12-07

La construcción del bundle de tres motores ahora compone el checkpoint especialista base (30 perfiles) con el checkpoint regional exacto (18 perfiles), generando un digest del perfil compuesto y entregándolo al motor lingüístico especialista. La selección existente del runtime prioriza el tag regional exacto y solo usa el perfil base como fallback; nunca toma prestado un perfil de una región hermana. Los motores estadístico y neuronal principales continúan en 30 perfiles base, por lo que no se declara entrenamiento neuronal regional.

Se añadió una regresión directa para `pt-PT`: el runtime debe elegir el perfil exacto `pt-PT` antes de cualquier fallback. El reporte ahora expone 48 perfiles especialistas suministrados al runtime (30 base + 18 regionales), digest del perfil compuesto y la matriz regional con evaluación independiente pendiente.

Commits de este bloque: `90a1c774` (entrenamiento especialista por locale), `a3d39312` (matriz de estado), `e62499c8` (pruebas de entrenamiento regional), `f3480945` (colisión de rutas), `3550d353` (documentación), `24a60aae` (integración al bundle), `0bb8d621` (prueba de selección regional), `aa8627ef` y `c80aea1e` (estado y assertions de runtime), `580d2b86` (corrección de procedencia del informe).

**Validación:** estas pruebas se añadieron al repositorio, pero el conector no reporta ejecuciones Actions para estos commits. No se afirma que build, typecheck o suite hayan pasado.


## Corrección de estado de integración regional — 2026-12-07

La revisión del código del motor especialista detectó una discrepancia: `Runtime30LanguageDocumentSpecialistEngine` recibe `corpusPretraining` y `corpusPretrainingSha256` en el constructor, pero el análisis de solicitudes no utiliza esos perfiles para generar, priorizar ni puntuar evidencia. El transporte del checkpoint al bundle no demuestra consumo en inferencia. Se corrigió el estado emitido por la matriz y el resumen del entrenador para dejarlo explícito. El siguiente trabajo necesario es diseñar y probar una interfaz de señales distributivas que nunca las presente como parses revisados ni como evidencia gold; hasta entonces, los perfiles regionales cuentan como preentrenamiento privado almacenado, no como capacidad activa del runtime.

Esta corrección es de trazabilidad y evita sobredeclarar integración; no constituye una nueva adquisición ni entrenamiento. La compilación y las pruebas de estos cambios aún deben ejecutarse en CI.


## Entrenamiento neuronal regional exacto — actualización de implementación

Se añadió al pipeline de adquisición un flujo neuronal regional separado del checkpoint neuronal de los 30 idiomas base:

- Cada muestra cuya etiqueta regional resuelve a un tag canónico catalogado se divide en segmentos de entrenamiento y holdout conservando los límites de secuencia.
- Los segmentos de entrenamiento regionales se agrupan por tag exacto; no se mezclan con el modelo base ni se infiere un dialecto por parentesco.
- Se entrena un checkpoint neuronal regional separado del modelo base, con embeddings regionales independientes, semilla reproducible, presupuesto acotado (hasta 15.000 puntos de código, vocabulario de 2.048 unidades y embedding de dimensión 4) y procedencia de fuentes autorizadas.
- Los segmentos reservados se evalúan con NLL/top-1 y cobertura de vocabulario por variante. Es un diagnóstico *within-work* sobre la misma obra, no evaluación independiente ni gold.
- El checkpoint regional se guarda fuera del repositorio, se incorpora al bundle privado con el resto de los checkpoints y se reportan hash, tamaño, tags, ejemplos y métricas.
- La matriz de 97 tags diferencia ahora perfiles especialistas preentrenados de checkpoints neuronales regionales entrenados y evaluados en holdout.

**Integración funcional añadida:** el bundle de motores acepta el checkpoint neuronal regional y enruta una solicitud al modelo regional solo cuando el tag es canónico y está presente en ese checkpoint. Las demás etiquetas continúan usando el modelo base y declaran el fallback. El pipeline incorpora probes de runtime para cada tag regional entrenado y falla si el modelo regional exacto no es seleccionado. Esta comprobación de selección/invocación no equivale a validación lingüística independiente ni a gold evaluation.

El reporte de entrenamiento pasa a esquema `runtime30-authorized-literature-training-report/1.11.0`. La nueva ruta de entrenamiento, persistencia privada, selección regional de inferencia, probes y métricas se añadieron al script y a las pruebas automatizadas; la suite no se ha ejecutado desde este entorno, por lo que compilación y resultado real permanecen pendientes. La integración regional solo podrá considerarse verificada después de ejecutar el build, el pipeline de entrenamiento y las pruebas con los corpus autorizados.


## Integración regional especialista y probes de holdout exacto — 2026-12-07

La integración del especialista regional fue ampliada en el pipeline para que la cobertura no se mida solo por checkpoint generado:

- Al adquirir cada fuente cuyo locale exacto está catalogado, el pipeline conserva temporalmente segmentos de holdout asociados a ese locale. Esos segmentos no se incorporan a los entrenadores.
- Los probes regionales neural y especialista ahora usan texto retenido del mismo locale y de la misma fuente, no una muestra agregada del idioma base.
- Para cada tag exacto entrenado en el checkpoint especialista regional, el pipeline solicita las nueve capas y exige nueve señales distributivas del perfil cuyo `profileLanguageTag` coincida exactamente con el locale y cuya resolución sea `exact-locale`.
- La matriz de 97 tags distingue el preentrenamiento regional especialista de su consumo observado en inferencia; el resumen registra cuántos locales superan el probe de holdout.
- Las señales siguen siendo coincidencias distributivas no etiquetadas. El probe acredita selección y consumo del perfil sobre holdout interno; no acredita parses lingüísticos correctos, evaluación humana ni gold independiente.

**Estado de ejecución:** se actualizaron el script y sus aserciones de regresión en la rama `main`. En esta sesión no se ejecutaron adquisición, entrenamiento, build, typecheck ni tests; tampoco hay una ejecución de Actions acreditada para estos commits. Por ello, el nuevo resultado esperado es una condición del pipeline, no un resultado ya obtenido. El siguiente paso de verificación es ejecutar el pipeline en el entorno Node del proyecto y revisar los campos `runtimeVariantSpecialistRoutingIntegrated`, `runtimeVariantSpecialistChecks` y `variantSpecialistTrainingSummary`.



## Métricas de solapamiento del especialista — 2026-12-07

La evidencia distributiva del especialista ahora expone métricas descriptivas adicionales por capa:

- `matchedFeatureCoverage`: proporción de hashes de rasgos distintos observados en la entrada que también aparecen en el perfil seleccionado.
- `matchedObservedOccurrences`: ocurrencias en la entrada actual correspondientes a los rasgos coincidentes.
- `matchedProfileOccurrenceSupport`: frecuencia acumulada de esos rasgos en el corpus de entrenamiento.
- `matchedProfileDocumentSupport`: suma del soporte por documentos de entrenamiento para los rasgos coincidentes.

Estas cantidades permiten distinguir una coincidencia aislada de un solapamiento más extendido, pero no son precisión, confianza calibrada, significancia estadística ni prueba de que una característica sea morfológica/sintáctica/semántica. Los rasgos siguen siendo claves hash no etiquetadas y la evidencia sigue marcada como provisional. Se añadieron aserciones de regresión para los límites y tipos de estas métricas.

**Verificación:** los cambios de motor y test están en GitHub. No se ejecutó build ni suite Node en esta sesión; por tanto, la compilación y el resultado de las pruebas siguen pendientes.


## Adquisición verificable por locale exacto — 2026-12-07

El pipeline ahora valida y reporta la adquisición de corpus por etiqueta regional exacta:

- Cada fuente debe declarar un locale canónico admitido por el catálogo; si declara un tag no admitido, no canónico o perteneciente a otro idioma base, la adquisición se rechaza en lugar de atribuir el texto silenciosamente al idioma base.
- `exactLocaleAcquisitionSummary` informa por locale la cantidad de fuentes, puntos de código adquiridos, puntos destinados a entrenamiento y puntos reservados para holdout, además de los identificadores de fuente.
- La matriz de idiomas/variantes incluye cantidades regionales separadas para entrenamiento y holdout. Los identificadores y la procedencia se derivan de la allowlist ya autorizada; esto no agrega fuentes ni amplía permisos.
- Se añadieron aserciones para asegurar que los 18 locales regionales actualmente representados tengan fuente, datos de entrenamiento y holdout, y que las cantidades se reconcilien.

La comprobación de estos campos se realizará cuando se ejecute el pipeline. El cambio de código no demuestra por sí solo que se haya descargado corpus adicional ni que se haya completado un nuevo entrenamiento. Los datos crudos y checkpoints permanecen fuera del repositorio.

## Refuerzo de regresiones del especialista — continuación 2026-12-07

Se añadieron dos pruebas focales al adaptador del especialista:

- Un checkpoint privado con digest SHA-256 mal formado debe rechazarse al construir el motor, antes de cualquier análisis.
- Los tags desconocidos, mal formados o no canónicos deben producir abstención explícita sin invocar el runtime lingüístico.

Estas pruebas refuerzan la integridad del identificador del checkpoint y evitan que una etiqueta de idioma no admitida llegue a procesarse como si fuera una variante válida. El archivo actualizado quedó confirmado en `main` mediante el commit `bcea1725fb6951c65a11c45bda06353754686dda`.

**Estado de validación:** las aserciones están guardadas en GitHub, pero todavía no se han ejecutado en Node ni en GitHub Actions. No se cuentan como pruebas aprobadas hasta disponer del resultado de ejecución.

## Adquisición paralela y cuarentena de fallos — continuación 2026-12-07

Se expuso el coordinador de adquisición de fuentes autorizadas para poder probar su comportamiento de forma aislada. Se añadieron cuatro regresiones:

- El límite de concurrencia se respeta y los resultados conservan el orden del registro, aunque las fuentes se procesen en paralelo.
- Los errores HTTP 5xx transitorios se aíslan por fuente y se informan sin descartar las adquisiciones exitosas.
- Los errores permanentes (por ejemplo, HTTP 404) y los fallos de derechos/integridad no se convierten en éxitos parciales.
- Se rechazan límites de concurrencia inválidos; el máximo sigue acotado a cuatro trabajadores para evitar presión excesiva sobre los proveedores.

Commits: coordinador `812f7ac33dca1e5057ea245ae7e5586f37d7da2a`; pruebas `ce62cab2474c3a54cef1dc5683370818f6956968`.

**Validación pendiente:** cambios y tests confirmados en GitHub; no se ejecutaron Node/npm ni Actions en este entorno. Por tanto, todavía no se afirma que estas regresiones pasen en ejecución real.



### Resiliencia de adquisición — ampliación de cuarentena HTTP
- La adquisición por workers ahora distingue fallos transitorios agotados de errores permanentes: además de HTTP 5xx, HTTP 408 (timeout), 425 (too early) y 429 (rate limit) se aíslan por fuente después de agotar los reintentos del descargador.
- Los errores 4xx permanentes (por ejemplo 404), las fallas de derechos/licencia, integridad, parseo y validación del runtime siguen deteniendo el proceso; no se convierten en éxitos ni se silencian.
- Se añadió una regresión que verifica 408/425/429, conserva el orden de fallos y mantiene la adquisición exitosa de otras fuentes.
- Cambio de código y test en commits consecutivos de main. La ejecución Node/npm/CI debe confirmar la suite; esta sesión no ejecutó el runtime localmente.


### Corrección de compatibilidad entre adquisición y entrenamiento — 2026-12-07
- Se detectó y corrigió una validación cruzada: el descargador ya aislaba 408/425/429 agotados, pero el entrenador solo aceptaba 5xx en el informe de adquisición y habría abortado al recibir esas cuarentenas válidas.
- El entrenador ahora acepta exclusivamente 408/425/429/5xx asociados a IDs presentes en la allowlist; rechaza 404, errores de red no clasificados y cualquier fuente no autorizada.
- Se añadió una prueba unitaria específica para los seis códigos admitidos y los casos negativos.
- Código y prueba guardados en main. No se ha ejecutado Node/npm/CI en esta sesión.


### Prueba de integración adquisición → entrenamiento — 2026-12-07
- Se cerró la incompatibilidad entre la clasificación de fallos y la validación efectiva del entrenador: el pipeline principal usa ahora el mismo helper allowlist-aware para validar las cuarentenas HTTP transitorias.
- La fixture de adquisición simulada incluye un 429 agotado y autorizado; las pruebas de entrenamiento que usan esta fixture recorren el pipeline con ese fallo transitorio presente, sin admitir errores permanentes ni IDs ajenos a la allowlist.
- Esto es una prueba automatizada con fixtures, no evidencia de corpus real adquirido ni entrenamiento productivo. La ejecución Node/npm/CI sigue pendiente.


## Corrección de estado: consumo de perfiles especialistas en inferencia — 2026-12-07

Una inspección posterior del código actual de `src/runtime30-language-specialist-engine.ts` confirma que la integración descrita como pendiente en las notas históricas ya fue implementada después de aquella observación:

- `#buildDistributionalEvidence` extrae características de la solicitud y compara sus hashes SHA-256 con el perfil privado del locale exacto; si no existe, permite únicamente fallback al idioma base canónico, nunca a una variante regional hermana.
- La evidencia emitida usa `sourceKind: "authorized-statistical-profile"`, estado `candidate` o `abstained`, y declara expresamente que el solapamiento es distributivo no etiquetado, no un parse morfológico, sintáctico, semántico, pragmático ni cultural, ni una probabilidad calibrada.
- La suite contiene regresiones de consumo de perfiles, locale exacto, fallback al idioma base y abstención cuando solo existe un locale hermano. Esto confirma integración de señales estadísticas en inferencia por inspección de código y tests presentes; no confirma que el pipeline productivo haya entrenado un checkpoint con corpus recién adquirido ni que esas pruebas se hayan ejecutado en esta sesión.

Por tanto, las afirmaciones históricas de las secciones anteriores sobre ausencia de consumo en inferencia quedan supersedidas por esta corrección. Sigue pendiente ejecutar build, typecheck, suite completa y adquisición/entrenamiento real con las fuentes CC0/dominio público verificadas; la evaluación lingüística independiente continúa sin acreditarse.


### Resiliencia ante fallos de red agotados — continuación 2026-12-07

- Se detectó que `getBytes` reintentaba fallos de red/TLS hasta ocho veces y luego emitía `SOURCE_NETWORK_RETRIES_EXHAUSTED`, pero el coordinador de adquisición solo aislaba códigos HTTP transitorios. Un único fallo de conectividad podía abortar el lote completo y perder el aprovechamiento de otras fuentes ya adquiridas.
- El coordinador ahora pone en cuarentena únicamente ese código específico de reintentos de red agotados, además de HTTP 408/425/429/5xx. Los fallos de derechos, hosts, hashes, formatos, metadatos, OCR y runtime siguen siendo fatales; no se amplía la allowlist ni se relajan controles.
- El entrenador valida ese código solo cuando el `sourceId` pertenece a la allowlist vigente. Se añadieron regresiones para la cuarentena por fuente y la aceptación controlada del informe por el entrenador.
- Los cambios son código y pruebas añadidas; no se ejecutaron en Node/CI desde esta sesión. No se cuentan como descargas ni entrenamiento real.


### Integridad de identidad en cuarentenas por fuente — continuación 2026-12-07

- La validación del informe de adquisición ya no comprueba solo que `sourceId` esté en la allowlist: exige también que `languageBase` coincida exactamente con el idioma registrado para ese identificador.
- Se añadió una regresión positiva para HTTP transitorios/red agotada y negativas para idioma discordante, 404, error no transitorio e ID no autorizado. La fixture de integración mantiene los campos de idioma exactos.
- Cambio de código y prueba guardados en `main`. No se ejecutaron Node/npm ni CI; la corrección está inspeccionada en GitHub, pero aún no tiene resultado de ejecución.

- Revisión final del matcher: se corrigió el escape de la expresión regular HTTP para que `5xx` reconozca dígitos reales en JavaScript (no la secuencia literal `\\d`). El ajuste quedó en `bf30572`; la ejecución de la suite sigue pendiente.


### Coherencia del registro de fallos de adquisición — continuación 2026-12-07

- El entrenador ahora rechaza registros de cuarentena duplicados, fuentes marcadas simultáneamente como adquiridas y fallidas, y discrepancias entre `sourceId` e idioma. Esto evita que un informe incoherente se use como entrada para entrenamiento.
- Se corrigió una prueba previa que declaraba fallida una fuente que también había sido adquirida; la fixture ahora omite esas fuentes y recalcula el volumen por idioma usando solo las fuentes exitosas.
- Se corrigió además el caso negativo duplicado de red agotada: ahora prueba una discordancia real de idioma.
- Los cambios de código y pruebas están guardados en `main`; no se han ejecutado Node/npm ni CI en esta sesión. No se afirma adquisición ni entrenamiento productivo.


### Corrección de métricas descriptivas del entrenamiento regional y cobertura de obras — continuación 2026-12-07

- Se corrigió una limitación obsoleta del reporte generado: el checkpoint neuronal regional sí se enruta en inferencia para los tags canónicos exactos entrenados, y el pipeline ejecuta probes internos de selección sobre holdout. El reporte ahora lo declara sin atribuirle validación lingüística independiente.
- Se corrigió otra descripción obsoleta: la allowlist no contiene una sola obra por idioma. La inspección del manifiesto encontró 141 registros agrupados en múltiples obras por cada uno de los 30 idiomas (entre 2 y 15 títulos/autores distintos por idioma según los metadatos). Esto no garantiza equilibrio de dialectos, épocas, géneros o registros.
- Se añadieron aserciones de regresión para que el reporte de entrenamiento no vuelva a describir erróneamente esas dos condiciones.
- Cambios en `main`; pruebas aún no ejecutadas localmente ni en CI en esta sesión. La inspección del manifiesto cuenta obras registradas, no descargas realizadas.


### Protección transaccional de checkpoints privados — continuación 2026-12-07

- Se detectó un riesgo de pérdida de checkpoints al usar `--overwrite`: si la escritura de varios artefactos fallaba a mitad del proceso, el manejador anterior podía borrar archivos nuevos ya sustituidos sin restaurar las versiones previas.
- Se reemplazó la escritura secuencial por `writePrivateFilesTransaction`: prepara todos los archivos temporales con permisos privados, verifica destinos, conserva copias de respaldo durante el commit y revierte los destinos ya sustituidos si una renombración posterior falla. La limpieza de respaldos es posterior al commit y best-effort para evitar iniciar una reversión después de eliminar respaldos anteriores.
- Se añadieron pruebas para simular un fallo durante el commit y comprobar que todos los archivos anteriores se restauran, además de rechazar destinos duplicados.
- La verificación realizada en esta sesión confirma que los cambios y las pruebas están presentes en `main`; no ejecuté Node/npm ni CI. Por ello, el comportamiento está implementado y cubierto por pruebas escritas, pero todavía requiere ejecución en el entorno del proyecto.


### Corrección de regresión en cuarentena de fuentes — continuación 2026-12-07

- Se encontró una contradicción en la prueba de `isApprovedTransientSourceFailure`: el caso de agotamiento de reintentos estaba marcado como válido con un `languageBase` ajeno a la fuente y como inválido con el idioma correcto.
- Se invirtieron esas expectativas para que la prueba exija coincidencia exacta entre `sourceId` y `languageBase`, tanto para HTTP transitorio como para agotamiento de red.
- Se añadió una comprobación para cada uno de los 30 idiomas presentes en el registro, verificando que el error transitorio coincidente se acepta y el mismo error con idioma alterado se rechaza.
- Código de producción sin cambios en esta corrección: el defecto estaba en la prueba, que no protegía correctamente la condición ya implementada.
- El commit y el contenido se verificaron en GitHub; no se ejecutaron las pruebas Node ni CI en esta sesión.


### Corrección de atribución de licencia por obra — continuación 2026-12-07

- Se detectó que el adaptador de las 102 obras del repositorio literario devolvía `CC0-1.0` como licencia de cada obra, aunque el manifiesto y el frontmatter verifican `Public domain in the United States` para la obra individual y `CC0-1.0` para la colección.
- Se corrigió la salida de adquisición para conservar exactamente `item.license` (licencia de la obra), sin confundirla con la licencia de la colección. Esto evita atribuir a cada obra una licencia que corresponde al conjunto/infraestructura de distribución.
- Se añadió una prueba que compara ambos campos del registro y protege contra la regresión de etiquetar las obras como CC0.
- Cambio guardado en `main`; las pruebas aún requieren ejecución Node/CI. No representa descarga ni entrenamiento completados.


### Bloqueo de entrenamiento por discrepancia de licencia individual — continuación 2026-12-07

- Se endureció el límite entre adquisición y entrenamiento: el trainer ahora exige que `acquired.license` coincida exactamente con `workLicense` de la entrada autorizada para esa obra. Una discrepancia detiene el entrenamiento antes de incorporar el texto (`SOURCE_ACQUIRED_LICENSE_MISMATCH`).
- La identidad versionada de cada fuente/checkpoint ahora calcula el hash de licencia a partir de la licencia de la obra (`workLicense`), no de la licencia CC0 de la colección que aloja el archivo.
- Se ajustó el fixture de entrenamiento para representar la licencia individual y se añadió una prueba negativa que fuerza una etiqueta CC0 incorrecta para una obra de dominio público y exige que el trainer la rechace.
- Esto cierra la ruta de validación de derechos en la frontera de entrenamiento: la licencia no se limita a estar presente en el manifiesto, también debe viajar sin alteraciones desde el adaptador de adquisición hasta el trainer.
- Cambios guardados en `main`. No se ejecutaron Node/npm ni CI en esta sesión; los tests están añadidos, no declarados aprobados.


### Cobertura del control de licencia en las cuatro familias de corpus — continuación 2026-12-07

- Se amplió la regresión del límite adquisición→entrenamiento para las cuatro familias actualmente presentes en la allowlist: Common Voice sentence collector (CC0), archivos de obras de dominio público alojadas en colección CC0, escaneo de dominio público de Indonesia y Project Gutenberg.
- La prueba altera deliberadamente la licencia declarada por el adaptador para una fuente de cada familia y exige que el entrenador rechace la muestra (`SOURCE_ACQUIRED_LICENSE_MISMATCH`). Esto comprueba el contrato común de licencia para todas las familias, no descarga corpus ni simula una ejecución productiva de OCR o entrenamiento.
- El manifiesto actual contiene 141 entradas distribuidas en esas cuatro familias. La presencia de entradas autorizadas no demuestra que los 141 recursos hayan sido descargados ni procesados.
- La prueba nueva está incorporada al repositorio; no se ejecutaron Node/npm ni GitHub Actions en esta sesión.


### Validación de redirecciones antes de solicitar destinos externos — continuación 2026-12-07

- Se detectó que `getBytes` utilizaba `redirect: "follow"`: la validación del host final ocurría después de que `fetch` ya hubiera solicitado el destino de la redirección. Eso no cumplía el requisito de bloquear hosts ajenos antes de efectuar la petición.
- La adquisición ahora utiliza redirecciones manuales, valida HTTPS, host incluido en allowlist y ausencia de credenciales antes de cada salto, limita la cadena a cinco redirecciones y comprueba que la URL final reportada coincida con la cadena validada.
- Se añadieron pruebas para bloquear un destino externo antes de solicitarlo, permitir un salto relativo dentro de un host autorizado y rechazar URLs con credenciales.
- Esto protege las descargas de las cuatro familias de fuentes sin ampliar la allowlist. Las pruebas se añadieron, pero no se ejecutaron en Node ni en CI durante esta sesión.


### Cobertura adicional de límites de redirección — continuación 2026-12-07

- Se amplió la regresión de adquisición para verificar que una cadena superior a cinco saltos se detiene antes de solicitar el sexto destino y que una respuesta de redirección sin cabecera `Location` se rechaza sin reintentos ni seguimiento.
- Los casos complementan las pruebas de destino externo, redirección relativa dentro de un host permitido y URL con credenciales. Las pruebas permanecen pendientes de ejecución en Node/CI; la inspección de archivos no sustituye su ejecución.
- El cambio no descarga corpus ni modifica checkpoints. Mantiene las fuentes autorizadas y sus pruebas de licencia intactas.


### Detección de muestras idénticas entre obras antes del entrenamiento — continuación 2026-12-07

- La allowlist actual contiene 141 fuentes en los 30 idiomas base, con entre 2 y 15 fuentes declaradas por idioma. Esa distribución describe registros autorizados; no acredita que cada obra se haya descargado.
- Se añadió una barrera en el límite adquisición→entrenamiento: calcula SHA-256 de la muestra normalizada y rechaza muestras idénticas repetidas dentro del mismo idioma (`SOURCE_DUPLICATE_SAMPLE`). Así no se cuentan dos veces textos idénticos ni se presentan copias como obras independientes en el entrenamiento/holdout.
- La regresión de entrenamiento ahora usa muestras de prueba distintas por fuente y añade un caso negativo con dos obras realmente incluidas en la allowlist del mismo idioma.
- El rechazo es deliberadamente conservador: no intenta detectar similitud parcial o paráfrasis. La prueba se añadió al repositorio, pero todavía no se ejecutó en Node/CI. No se descargaron corpus ni se generaron checkpoints en esta sesión.


### Protección adicional de la interpretación especializada contra segmentos copiados entre fuentes — continuación 2026-12-07

- En el preentrenamiento especializado de nueve objetivos, la identidad documental ya no se usa como única barrera contra duplicados. Ahora se calcula una huella del texto normalizado NFC y se exige unicidad por idioma, incluso si el mismo pasaje llega bajo dos `sourceId` distintos.
- Esto evita que una copia de una obra, registrada como otra fuente, aumente artificialmente `documentSupport` y la prioridad de sus patrones en los perfiles de morfología, sintaxis, relaciones, semántica, pragmática, modismos y ambigüedad.
- Se añadió regresión explícita con dos identificadores de fuente diferentes y se actualizaron las pruebas de duplicado/NFC.
- La protección es de igualdad exacta tras normalización NFC; no detecta fragmentos parcialmente solapados, traducciones ni paráfrasis. No convierte las señales distributivas en anotaciones lingüísticas verificadas.
- Cambios confirmados en código y pruebas. No se ejecutó `npm test`, TypeScript ni entrenamiento en esta sesión; la validación de ejecución queda pendiente de CI/entorno Node.


### Corrección de procedencia de licencia en el perfil estadístico — continuación 2026-12-07

- Se detectó que el trainer validaba la licencia individual de cada obra, pero al agregar los registros al perfil estadístico asignaba `collectionLicense ?? workLicense`. Eso podía hacer que la salida estadística atribuyera a una obra la licencia de la colección, aunque la obra tuviera una declaración jurídica individual distinta.
- Corregido: los registros estadísticos ahora conservan exclusivamente `source.workLicense`, igual que la validación de adquisición y el control de entrenamiento neural. La licencia de colección permanece como metadato separado de procedencia y no sustituye los derechos de la obra.
- Añadida una regresión que recorre las fuentes del fixture con licencias de obra/colección distintas y exige que el perfil refleje la licencia individual.
- Esta corrección mejora la trazabilidad jurídica de los datos que alimentan el entrenamiento estadístico; no implica que se haya descargado corpus ni ejecutado entrenamiento en esta sesión.


### Jurisdicción explícita para cada obra de dominio público del repositorio literario — continuación 2026-12-07

- La auditoría de los 102 registros `cc0-repository-file` encontró 89 obras cuya jurisdicción no estaba escrita en el manifiesto, aunque la licencia individual ya decía `Public domain in the United States`. El generador del informe completaba ese dato con un valor predeterminado; eso ocultaba que el registro no lo declaraba explícitamente.
- Se añadieron `rightsJurisdiction: "United States"` a esos 89 registros. La política ahora exige esa declaración exacta además de la licencia individual, el indicador de verificación, el repositorio y el commit fijados.
- Se añadió una regresión que rechaza una obra sin jurisdicción y verifica los 102 registros. No se amplió la afirmación a dominio público mundial: la base jurídica declarada sigue siendo Estados Unidos.
- Esta es una mejora de seguridad/procedencia de la adquisición; no demuestra que los archivos hayan sido descargados ni que el entrenamiento se haya ejecutado. Pruebas aún pendientes de ejecución Node/CI.


### Eliminación de jurisdicciones predeterminadas en los manifiestos de adquisición y entrenamiento — continuación 2026-12-07

- La revisión posterior encontró que tanto el informe de adquisición como el manifiesto privado del trainer todavía podían sustituir una jurisdicción ausente por `United States`. Aunque el registro canónico ya exige jurisdicción por familia, ese fallback podía ocultar una regresión en la procedencia.
- Ambos componentes ahora copian únicamente `source.rightsJurisdiction`; no inventan un valor por defecto. La política canónica sigue rechazando registros sin jurisdicción y el manifiesto contiene jurisdicción explícita para cada fuente autorizada.
- Se añadió una prueba que inspecciona ambos caminos de salida, prohíbe el fallback y comprueba que todos los registros tengan jurisdicción declarada.
- Cambio de procedencia y trazabilidad; no representa descargas ejecutadas, checkpoints producidos ni pruebas ejecutadas. Node/CI siguen pendientes.

## Registro verificable de Methos48/desarrollo — 2026-12-07

- La inspección de Actions del repositorio encontró 49 ejecuciones en el corte consultado, con nombres `RUNTIME-30 verification` e `Import RUNTIME-30 folder 1`; no apareció ninguna ejecución de `RUNTIME-30 authorized private training` (workflow ID `444052514`).
- Commit `a3f3ccd1d064d36e8bd56c2e44910c759a8a6d51`: CI `47913345974` terminó en `success` tras corregir una aserción obsoleta del descubridor.
- Commit `9d80b106e8ac0084b9c039a28930091f9eb0f3be`: CI `47913957113` terminó en `success`; TypeScript/build y **554 pruebas aprobadas, 0 fallidas**. Incluye auditoría del registro, tres motores, runtime, corpus, integración, seguridad y ledger de evaluación.
- Estas dos ejecuciones son verificaciones técnicas. No descargaron textos, no entrenaron los motores, no crearon nuevos checkpoints y no verificaron persistencia privada.
- El workflow de entrenamiento actual es manual (`workflow_dispatch`) y requiere los tres secretos del almacén privado. En este entorno de trabajo no hay una acción disponible para despacharlo; no se afirma que haya sido iniciado ni que los secretos estén configurados.
- El inventario de 141 entradas es una allowlist auditada por metadatos; no se cuenta como 141 fuentes adquiridas. La cobertura de fuentes por locale no equivale a entrenamiento independiente de 97 variantes.


## Actualización verificable — CI de commit 39faf1a6

- GitHub Actions run [#47915974226](https://github.com/Methos48/desarrollo/actions/runs/47915974226), asociado exactamente a `39faf1a61849e9bad51b8f54c3e69bb168e48b86`, terminó en **success** el 2026-12-07.
- Job `verify-runtime30`: setup, checkout, Node.js, instalación de dependencias y paso integral `Verify RUNTIME-30 engines, corpus policy, locale coverage and evaluation` completados correctamente.
- Los logs muestran 12 bloques de pruebas con **555 aprobaciones y 0 fallos** (sumatoria de los resúmenes de cada proceso). La ejecución también completó el paso de verificación TypeScript/build y la auditoría de la allowlist según el workflow.
- La suite incluye la regresión corregida de propagación de cancelación al checkpoint regional exacto y al fallback base. La fixture estadística se ajustó para usar el perfil bilingüe canónico y el sufijo JSON LF requerido.
- **Alcance de esta CI:** verificación de código, políticas y fixtures. No ejecutó el workflow manual `RUNTIME-30 authorized private training`; no descargó corpus, no produjo pesos/checkpoints de esta ejecución y no probó persistencia remota.
- La política vigente sí autoriza entrenamiento privado con las 141 entradas ya existentes de la allowlist, sujetas a auditoría efectiva por recurso. No se amplió la allowlist.
- El ciclo privado sigue sin poder iniciarse desde esta sesión: la integración GitHub disponible permite consultar y editar archivos, pero no ofrece `workflow_dispatch`. Tampoco permite consultar el contenido de los secretos. El workflow requiere `RUNTIME30_CHECKPOINT_STORE_URL`, `RUNTIME30_CHECKPOINT_STORE_TOKEN` y `RUNTIME30_CHECKPOINT_ENCRYPTION_KEY`.
- No se debe inferir entrenamiento de 30 idiomas ni 97 variantes a partir de esta CI verde. La adquisición, entrenamiento, recuperación cifrada y evaluación por locale siguen pendientes de ejecución verificable en el runner privado.


### Continuación verificable — CI RUNTIME-30 #47941238950

- La rama `main` está en el commit `2f500d41932a34138bf2340ce9d33adddde2e683`; la ejecución [RUNTIME-30 verification #47941238950](https://github.com/Methos48/desarrollo/actions/runs/47941238950) corresponde exactamente a ese commit y terminó en **success**.
- El job `verify-runtime30` completó build/TypeScript, auditoría de fuentes y políticas, pruebas de los motores, integración, cobertura exacta de locales y ledger de evaluación.
- Los logs contienen 12 bloques de pruebas: **560 aprobaciones, 0 fallos** (suma de los resúmenes TAP de cada bloque). Desglose: 5 + 141 + 4 + 2 + 247 + 27 + 11 + 23 + 5 + 80 + 3 + 12.
- La corrección del orquestador ahora deja explícito el estado degradado cuando no existe un motor neuronal opcional; las regresiones ya no confunden la ausencia del motor con una ejecución neural exitosa. Los casos que necesitan salida completa usan un motor simulado válido.
- La CI es evidencia de compilación y verificación técnica. **No** ejecutó el workflow manual de adquisición/entrenamiento, no descargó corpus, no produjo nuevos pesos y no recuperó checkpoints del almacén privado.
- La auditoría de locales continúa separando presencia de fuentes exactas de entrenamiento y aceptación: las fuentes base no se heredan como evidencia regional. El registro de allowlist contiene 141 entradas y 30/30 idiomas base, pero eso no acredita 141 descargas ni 97 variantes entrenadas.
- El workflow privado sigue requiriendo ejecución manual y los secretos `RUNTIME30_CHECKPOINT_STORE_URL`, `RUNTIME30_CHECKPOINT_STORE_TOKEN` y `RUNTIME30_CHECKPOINT_ENCRYPTION_KEY`. La integración disponible en esta sesión permite leer y escribir archivos y consultar Actions, pero no ofrece `workflow_dispatch`; por ello no se afirma que el entrenamiento se haya iniciado.
- Próxima acción operativa necesaria: ejecutar en GitHub Actions el workflow **RUNTIME-30 authorized private training** con un presupuesto inicial moderado, comprobar el manifiesto de adquisición por fuente y verificar que el almacén privado confirme escritura y recuperación autenticada de los checkpoints. Mantener fuera del repositorio los textos brutos y los pesos.

## Continuación verificable — CI RUNTIME-30 #78 (2026-12-07)

- Commit verificado: `9e5806d2727f87d9e819e2551ea2239fce897fba`.
- Ejecución: [RUNTIME-30 verification #78](https://github.com/Methos48/desarrollo/actions/runs/47946008370), evento `push`, conclusión **success**.
- Job `verify-runtime30`: build/verificación integral completada; paso `Verify RUNTIME-30 engines, corpus policy, locale coverage and evaluation` terminó en **success**.
- Logs descargados del job `147071669873`: 12 bloques TAP, **563 pruebas aprobadas y 0 fallidas**. El bloque de motores incluye `runtime30-variant-neural-budget.test.mjs`.
- Este resultado valida código, regresiones, política y fixtures en CI. **No** acredita adquisición nueva de corpus, ejecución del entrenamiento privado, generación de pesos en esta ejecución, persistencia remota ni validación humana.
- El ajuste regional publicado en los commits `9417968`, `81f82ab`, `1c6db4a` y `9e5806d` hace escalar el presupuesto de muestreo neuronal exacto por cantidad de fuentes regionales distintas, con un máximo de 120.000 puntos de código. La prueba cubre escalado, límite superior, cero fuentes y argumentos inválidos.
- La allowlist continúa siendo una lista de fuentes autorizables, no un manifiesto de descargas completadas. Las 30 lenguas base presentes en el registro no equivalen a 97 variantes adquiridas, entrenadas o evaluadas.
- El workflow `RUNTIME-30 authorized private training` sigue siendo `workflow_dispatch` manual y requiere los secretos privados de almacenamiento/cifrado. Esta sesión no dispone de una acción GitHub para despacharlo; por tanto no se afirma que haya comenzado entrenamiento real.

## Continuación verificable — CI RUNTIME-30 #81 (2026-12-07)

- Commit verificado: `aacb481264f38350c571dbba7a63cd10ab9f3e02`.
- Ejecución: [RUNTIME-30 verification #81](https://github.com/Methos48/desarrollo/actions/runs/47946666601), evento `push`, conclusión **success**.
- Job `verify-runtime30`: build/verificación integral y auditoría finalizaron correctamente.
- Logs del job `147073913603`: 12 bloques TAP, **565 pruebas aprobadas y 0 fallidas**.
- Cambio incluido: `ccc0be9` añade un resumen de muestras neuronales por etiqueta regional exacta. El resumen separa cada locale, cuenta fuentes versionadas distintas una sola vez y registra cantidad de bloques y puntos de código sin exponer texto ni IDs privados. `aacb481` añade pruebas para separación `en-GB`/`en-US`, conteo de fuentes repetidas, Unicode suplementario y rechazo de tags base/no catalogados o documentos inválidos.
- La prueba pasa en CI. El resumen se produce cuando el ciclo privado de entrenamiento se ejecute; esta CI no adquiere corpus ni genera checkpoints.
- Continúa pendiente ejecutar `RUNTIME-30 authorized private training` mediante `workflow_dispatch` con el almacén privado y las claves configuradas. No hay evidencia nueva de adquisición ni entrenamiento real en esta sesión.


## Continuación técnica — tokenización contextual determinista de escrituras sin espacios

- Commit de implementación: `5b3e6d33cc52e5bdd6dfa26d6384f4b5adc2ffe7`.
- Commit de regresiones: `e7dae7fb249358373e1f662afe793435901ffaab`.
- El preentrenamiento especialista ya no reduce chino, japonés y tailandés a puntos de código aislados. Usa bigramas de caracteres solapados, conserva las marcas combinantes junto al carácter base y corta secuencias en límites de puntuación/espacio.
- La estrategia queda identificada como `project-deterministic-script-character-ngrams`; no se presenta como segmentación de palabras ni como analizador morfológico validado.
- Se elevó el esquema de perfiles especialistas a `runtime30-specialist-corpus-pretraining/1.5.0`.
- Las regresiones cubren los 30 idiomas, las tres escrituras sin espacios, las vocales combinantes tailandesas y la nueva estrategia declarada.
- Verificación de estos commits: workflow #291/#292 pendiente al momento de esta actualización. No declarar las pruebas aprobadas hasta que finalicen.


## Verificación integral posterior — RUNTIME-30 #295 (2026-12-08)

- Commit evaluado: `a869b0897f5ed2236d7eadcff6bb340005b8d3b0`.
- Ejecución: [RUNTIME-30 verification #295](https://github.com/Methos48/desarrollo/actions/runs/48055218264), conclusión **success**.
- Los cuatro grupos terminaron correctamente: motores estadístico/neural/especialista/checkpoints; cobertura de fuentes; morfología/sintaxis/semántica/pragmática/integración; adquisición y ledger.
- Logs TAP: **601 pruebas aprobadas, 0 fallidas** (310 integración/capas, 167 motores y checkpoints, 7 cobertura, 117 adquisición/ledger).
- La prueba incluye el esquema especialista `1.5.0`, bigramas contextuales para zh/ja/th, marcas combinantes tailandesas y reconstrucción de checkpoints especialistas antiguos.
- Esto demuestra build y regresiones técnicas del código. No equivale a gold validation ni a comprensión aceptada.

## Entrenamiento privado en curso — RUNTIME-30 authorized training #110

- Ejecución: [workflow #48055218085](https://github.com/Methos48/desarrollo/actions/runs/48055218085).
- Auditoría CC0/dominio público, build, suite de motores/integración/checkpoints, instalación/verificación OCR, ciclo de cifrado de checkpoints y restauración del checkpoint cache: **success**.
- El paso de adquisición de corpus y entrenamiento multi-motor está **in_progress**; la persistencia del checkpoint y la comprobación final de ausencia de texto plano todavía están pendientes.
- Hasta que finalice, no afirmar que se adquirieron todas las fuentes ni que se completó un nuevo entrenamiento.


## Optimización de ejecución paralela de motores — 2026-12-08

- Commits: `cbdaf73a6e1ebab51fee62c79da7971ad909300` (lanzamiento paralelo) y `677f057c99a6c4144c945ab9ab10f3203891d300` (captura segura de errores de workers).
- El preentrenamiento especialista de las nueve capas y sus perfiles regionales se inicia inmediatamente después del perfil estadístico, antes de comenzar el entrenamiento neuronal. Los workers especialistas y neuronal progresan en paralelo sobre muestras ya adquiridas, verificadas y con procedencia comprobada.
- Los fallos asíncronos de ambos workers se capturan y propagan explícitamente al punto de sincronización; no se silencian ni quedan como rechazos de promesas sin manejar.
- Se añadió una regresión que exige que el evento de inicio especialista aparezca antes del inicio neuronal y que declare el solapamiento.
- Verificación: [RUNTIME-30 #299](https://github.com/Methos48/desarrollo/actions/runs/48056188591), todos los cuatro jobs **success**.
- Logs TAP: **607 pruebas aprobadas, 0 fallidas** (310 capas e integración, 167 motores/checkpoints, 7 cobertura, 123 adquisición/ledger).
- Esta optimización reduce serialización entre motores; no cambia el nivel de evidencia lingüística ni convierte el preentrenamiento autosupervisado en comprensión validada.
- El ciclo privado #110 continúa en adquisición/entrenamiento. El siguiente ciclo #112 queda en cola para incorporar la ejecución paralela; no se debe atribuir esta optimización al ciclo #110, que comenzó antes de estos commits.


## Auditoría de diversidad de fuentes por idioma — 2026-12-08

- El registro contiene **152 entradas autorizadas** y al menos dos fuentes por cada idioma base.
- La distribución observada es desigual: inglés 15; chino 9; español y portugués 8; francés y alemán 7; japonés 6; italiano, coreano y sueco 5; la mayoría 4; checo 3; turco 2.
- Cada idioma dispone de un origen Common Voice CC0 verificado; el resto de la distribución combina los textos CC0 fijados, obras de dominio público verificadas y, para indonesio, escaneos de dominio público con OCR.
- El muestreo equilibrado iguala el techo de puntos de código por idioma, pero no iguala diversidad de autores, géneros, períodos, registros o variedades.
- Prioridad de ampliación de fuentes: turco y checo primero; después idiomas con cuatro fuentes. No se añade un corpus grande sin verificar licencia, procedencia por obra, filtros de privacidad, formato y coste de ingestión.
- Esta auditoría cuenta entradas del registro; no afirma que las 152 fuentes ya hayan sido descargadas o entrenadas en el ciclo #110.


## Incidencia de adquisición OCR y corrección — 2026-12-08

### Evidencia del ciclo #110

- El ciclo privado #110 terminó en **failure** durante adquisición, no durante compilación ni entrenamiento.
- El log confirma **151 de 152 fuentes adquiridas**, con al menos una fuente válida en **30/30 idiomas**.
- Única fuente fallida: `commons-id-manoesia-1930` (indonesio), código `SOURCE_OCR_TIMEOUT`, tiempo total de espera/proceso 510.146 ms. El timeout de una herramienta Tesseract abortó el lote completo aunque el resto de fuentes ya se había adquirido.
- No se completó el entrenamiento ni se guardó un nuevo checkpoint a partir de ese lote. No contar #110 como entrenamiento completado.

### Correcciones incorporadas en main

- `SOURCE_OCR_TIMEOUT` ahora puede ponerse en cuarentena únicamente cuando procede de una fuente allowlisted de tipo `commons-public-domain-scan` del idioma indonesio. No se relajan controles de licencia, hashes, formato, identidad de obra ni errores permanentes.
- El validador de fallos del entrenador aplica la misma restricción por tipo de fuente e idioma; las regresiones comprueban que el mismo código no se acepte para fuentes textuales ni para idiomas distintos.
- Se acotó el OCR de `Manoesia` a las páginas 5–10 (antes 5–15) para reducir el coste de la próxima adquisición; el archivo PDF y sus pruebas de derechos/hash permanecen fijados.
- El presupuesto automático pasó de 4.000 a **20.000 puntos de código por idioma**, distribuido entre sus fuentes autorizadas. El presupuesto neuronal global sigue limitado por su propia política; el aumento amplía principalmente los datos disponibles para perfiles estadísticos y preentrenamiento especialista.
- El workflow de entrenamiento automático y el valor predeterminado del CLI quedaron alineados en 20.000; el modo manual conserva las opciones 4.000/20.000/60.000/120.000.
- La fuente OCR que falle queda registrada como fallo de fuente y se reintentará en ciclos futuros; no se declara adquirida ni entrenada.

### Verificación

- [RUNTIME-30 verification #308](https://github.com/Methos48/desarrollo/actions/runs/48057289997): cuatro jobs success; **610 pruebas aprobadas, 0 fallidas** para la corrección de cuarentena OCR, el nuevo presupuesto predeterminado y las regresiones asociadas.
- La primera verificación posterior al cambio de páginas, [#309](https://github.com/Methos48/desarrollo/actions/runs/48057460766), falló porque la allowlist canónica en `external-corpus-policy.mjs` todavía fijaba el rango 5–15. Se sincronizó la autorización canónica con el rango 5–10 en el commit `b576ba9406cbbead6cf7118eebe14dc2106be9af`; la política no se debilitó.
- La siguiente verificación detectó una aserción de regresión que todavía esperaba 5–15. Se actualizó también esa prueba en `1/tests/runtime30-authorized-registry-audit.test.mjs`, commit `3e07064cb5471268e79d9505757d8911721e0d76`. La suite debe volver a ejecutarse contra este último commit antes de marcar el cambio como validado.
- Las ejecuciones de entrenamiento pendientes anteriores fueron reemplazadas/canceladas en la cola de la misma rama; el ciclo de entrenamiento debe iniciarse desde el último `main` con los tres cambios coordinados.
- Próximo entrenamiento privado: debe comprobarse que adquiere las fuentes restantes, procesa el corpus, entrena los motores y persiste el checkpoint cifrado antes de declarar éxito.


## Estado técnico y de evaluación actualizado — 2026-12-09

Este apartado prevalece sobre cualquier cifra o diagnóstico anterior que describa un estado posterior de la misma implementación. Las secciones anteriores conservan su valor como historial de ejecuciones y no deben leerse como el estado actual de la allowlist.

### Fuentes y paquetes por idioma

- La allowlist canónica actual contiene **147 obras autorizadas en 30/30 idiomas**. Distribución de derechos declarados: 32 entradas CC0-1.0 y 115 entradas de dominio público (114 de Estados Unidos y 1 de Indonesia, conservando las dos etiquetas de EE. UU. tal como aparecen en el manifiesto). Es un recuento de autorizaciones, **no** de descargas completadas ni de textos entrenados.
- La distribución de obras registradas es desigual: inglés 15, chino 9, español y portugués 8, francés y alemán 7, japonés 6, italiano y coreano 5, la mayoría 4, checo, indonesio y sueco 3, y rumano y turco 2.
- El índice de paquetes propios conserva 30/30 paquetes con estado tracking-only. Cada paquete tiene cuatro recursos JSONL activos de léxico básico, léxico ampliado, ortografía Unicode y puntuación/tipografía, más un borrador de léxico ampliado. La presencia de estos archivos no significa que haya recursos morfológicos o sintácticos revisados y aprobados.

### Qué hacen realmente los tres motores

- El motor estadístico evalúa perfiles de n-gramas de caracteres para evidencia ortográfica; no interpreta sintaxis ni significado.
- El motor neuronal actual predice el siguiente punto de código con una ventana contextual de ocho caracteres Unicode. Sus probabilidades son distribuciones de predicción ortográfica, no confianza lingüística calibrada.
- El especialista ejecuta el runtime de documento y además consulta el checkpoint auto-supervisado mediante coincidencia de rasgos distribucionales. Esos rasgos solo emiten candidate o abstained; no pueden elevarse a supported ni transformarse en reglas gramaticales o significados verificados sin recursos aprobados y evaluación.

### Evaluación ejecutable añadida

Se incorporó 1/src/runtime30-live-evaluation.ts y su suite 1/tests/runtime30-live-evaluation.test.mjs. Cada caso invoca el orquestador real, compara estado y evidencia requerida/prohibida, y mide cobertura, exactitud y abstención por idioma, dimensión y escenario. El informe conserva hashes SHA-256 y diagnósticos, no el texto de entrada ni los payloads completos. Los casos ligados a un sourceId exigen la lista exacta de IDs de entrenamiento y se rechaza cualquier solapamiento. La transferencia al ledger deja CI en pending por defecto.

Las pruebas unitarias del ejecutor usan motores de fixture para verificar el contrato, errores, abstención y procedencia; **no son una evaluación de comprensión en 30 idiomas**. Todavía no hay una matriz de casos lingüísticos con evidencia suficiente y aceptación accepted-internal para declarar idiomas comprendidos. Las pruebas técnicas, los 147 registros de fuentes, los 30 paquetes y los checkpoints no sustituyen esa medición.


## Incidencia de volumen mínimo tras reservar holdout y corrección — 2026-12-09

- El ciclo privado del commit 2660d11 adquirió y validó 142 de las 147 obras permitidas. Aun con dos fuentes griegas temporalmente inaccesibles, seleccionó una obra completa de holdout para cada idioma: 30/30 idiomas, 30 obras reservadas y cero solapamientos con entrenamiento.
- La ejecución se detuvo correctamente antes de entrenar al detectar que, para griego, el presupuesto automático anterior de 20.000 puntos por idioma se dividía entre cuatro fuentes registradas (5.000 por fuente). Tras excluir una obra completa, la fuente restante aportaba 3.748 puntos de entrenamiento, por debajo del mínimo explícito de 4.000. El problema era la insuficiencia de muestra por la distribución estática del presupuesto, no una licencia inválida ni fuga de datos.
- Corrección en main: el presupuesto automático por idioma pasa a **24.000 puntos**. En el caso de cuatro fuentes registradas, el techo equilibrado pasa a 6.000 por obra; la partición existente deja 4.500 puntos de entrenamiento y conserva el holdout completo. No se reduce el mínimo de 4.000, no se elimina el holdout y no se relajan controles de procedencia.
- Se actualizan el entrenamiento ordinario, el ciclo efímero, las opciones del workflow manual/automático y las regresiones. El límite máximo continúa en 120.000 puntos por idioma. El default automático equivale a un techo total de 720.000 puntos, sujeto a las fuentes realmente adquiridas y a los límites independientes del entrenador neuronal.
- Las dos obras Gutenberg griegas que fallaron siguen marcadas como fallos transitorios y no se cuentan como adquiridas. El nuevo presupuesto permite avanzar con la muestra real disponible; no convierte esas dos descargas fallidas en éxitos.
- Estado de validación de la corrección: pendiente de la siguiente CI y del nuevo ciclo privado. No se declara entrenamiento ni checkpoint nuevo hasta que las etapas de adquisición, entrenamiento, cifrado, persistencia y verificación terminen satisfactoriamente.


## Ampliación autorizada de corpus rumano — 2026-12-09

Se incorporó a la allowlist la obra **Povești**, de Ioan Slavici (1848–1925), Project Gutenberg eBook #62916. Su ficha individual identifica el idioma rumano y declara dominio público en EE. UU.; el registro conserva el enlace de derechos del libro, la URL canónica de texto, la fecha de publicación y la última actualización. Para Brasil se registra la Ley 9.610/1998, artículo 41, plazo de 70 años y entrada en dominio público desde 1996-01-01, calculada a partir del fallecimiento del autor. La adquisición automatizada usa el mirror oficial de Gutenberg; la página canónica del libro continúa siendo la prueba bibliográfica y de derechos.

El registro y la instantánea cerrada pasan de **147 a 148 obras autorizadas** y el rumano de 2 a 3 fuentes. Con una obra completa reservada para holdout, quedan potencialmente dos obras distintas disponibles para entrenamiento del especialista, que exige soporte de al menos dos obras. La nueva obra está **registrada y autorizada, pero todavía no se cuenta como descargada, procesada ni entrenada** hasta que el nuevo ciclo privado termine correctamente.


## Cierre del primer entrenamiento privado real y hardening de Project Gutenberg — 2026-12-09

### Entrenamiento estadístico, neuronal y especialista completado

El ciclo privado del commit 94fbe4f terminó en success: superó las puertas de auditoría, compilación, regresiones, instalación/verificación OCR, ciclo cifrado de checkpoints, adquisición y entrenamiento, cifrado con round-trip y persistencia del caché privado. El informe de ese ciclo registró:

- Allowlist de 147 obras; 142 adquiridas y validadas; 5 fallos transitorios de red.
- Holdout independiente de una obra completa por cada idioma (30/30), con 112 obras distintas para entrenamiento y cero solapamientos con el holdout.
- 688.206 puntos Unicode muestreados; 1.344 documentos de entrenamiento especialista; 1.344 registros estadísticos; 383.790 ejemplos neuronales añadidos.
- Los tres motores entrenaron: estadístico (perfil de n-gramas), neuronal (predicción del siguiente punto de código) y especialista (perfiles autosupervisados de nueve capas). Se guardaron siete artefactos cifrados; el round-trip se verificó y ningún checkpoint en claro se persistió.
- Evaluación de identificación de idioma del motor estadístico sobre el holdout: top-1 96,67 % y top-3 recall 100 % en 30 idiomas. Es una prueba de huellas ortográficas/identificación de idioma, no comprensión semántica.
- El holdout neuronal incluyó 59.547 ejemplos en 30 idiomas, con pérdida logarítmica media 3,6424. La exactitud de siguiente carácter por idioma fue baja y variable; por tanto, no se interpreta como comprensión ni confianza lingüística.
- El especialista no produjo evidencia supported; sus señales candidate/abstained continúan siendo provisionales. Los idiomas con solo una obra de entrenamiento disponible tras reservar el holdout necesitan más textos independientes.

### Causa y corrección de cinco fallos de adquisición

Los cinco fallos del primer ciclo fueron Project Gutenberg: dos daneses (12987, 12698), dos griegos (34169, 32796) y uno noruego (30027), todos SOURCE_NETWORK_RETRIES_EXHAUSTED. El adaptador consultaba la página web humana de derechos de Gutenberg desde un proceso automatizado, contrario a la política oficial de robots. La corrección deja de consultar esas páginas durante adquisición: descarga por el mirror oficial, valida desde la cabecera del texto el título, autor, idioma, eBook ID y el aviso de redistribución, mantiene la página canónica de derechos como referencia registrada y verifica la ley brasileña en un único documento cacheado. La política oficial pide usar mirrors para descargas automatizadas, no el sitio principal: https://www.gutenberg.org/policy/robot_access.html.

### Evidencia territorial completa para las 13 obras Gutenberg

Todas las 13 obras ahora llevan evidencia individual brasileña vinculada a la Ley 9.610/1998, artículo 41 (70 años tras el fallecimiento). Las fechas publicDomainFrom se calculan como authorDeathYear + 71 y el código contrasta cada fecha con la ley descargada y su SHA-256. Esto no cambia la licencia declarada de cada obra ni su jurisdicción estadounidense registrada; añade la verificación territorial brasileña para su uso desde Brasil.

### Estado de la ampliación

La allowlist cerrada continúa en 148 IDs y 30 idiomas. La obra rumana Povești está registrada y autorizada; los 13 libros Gutenberg tienen evidencia territorial brasileña completa; no se afirmará que todos estén adquiridos hasta el próximo ciclo privado de 148 fuentes, que debe volver a superar las etapas de adquisición, entrenamiento, cifrado y persistencia.

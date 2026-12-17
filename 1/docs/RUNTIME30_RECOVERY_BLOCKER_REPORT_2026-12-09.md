# RUNTIME-30 — recuperación del ciclo de entrenamiento

**Fecha del informe:** 2026-12-09 (zona local del proyecto; los eventos de Actions aparecen en UTC como 2026-12-10).  
**Repositorio:** `Methos48/desarrollo` · **rama:** `main` · **área:** `1/`.

## Alcance y regla de evidencia

Este informe separa cuatro hechos que no deben confundirse: autorización de fuentes, adquisición íntegra, ejecución de actualizaciones de los motores y mejora de calidad en una evaluación independiente. Un build o una prueba del pipeline no es aprendizaje. Un aumento de ejemplos/features tampoco es, por sí solo, una mejora lingüística.

No se incorporan código, modelos ni pesos neuronales de terceros. No se amplió ni reinterpretó la allowlist durante esta reparación.

## Allowlist observada

El snapshot canónico disponible al inspeccionar el repositorio es:

- Snapshot: `RUNTIME30-TRAINING-SOURCE-AUTHORIZATION-2026-12-09-156`.
- Política: `OWNER-CC0-PD-TRAINING-2026-12-05`.
- Entradas declaradas: **156** IDs de fuente.
- Cobertura objetivo: los **30** idiomas base.
- Archivo: `data/external-corpus/runtime30-training-source-authorization-v1.json`.

El paso de auditoría de fuentes del workflow de entrenamiento terminó correctamente en la ejecución #336. Esto verifica el registro y su política, no demuestra que las 156 fuentes hayan sido descargadas, que cada obra haya superado la revisión individual de derechos ni que todos sus bytes se hayan incorporado al entrenamiento. Los datos de Tatoeba del catálogo de referencia no forman parte de esta autorización de entrenamiento y permanecen fuera del flujo.

### Distribución observada por idioma y variante

El registro `authorized-literature-sources-v1.json` contiene exactamente 156 obras/colecciones, distribuidas así por `languageBase`:

| Idioma base | Fuentes | Locales explícitos observados |
|---|---:|---|
| árabe | 4 | ar |
| bengalí | 4 | bn |
| checo | 3 | cs |
| danés | 6 | da |
| alemán | 7 | de, de-AT, de-DE |
| griego | 5 | el |
| inglés | 15 | en, en-AU, en-CA, en-GB, en-IE, en-IN, en-JM, en-NZ, en-US, en-ZA |
| español | 8 | es, es-ES, es-MX |
| persa | 4 | fa |
| francés | 7 | fr, fr-CA, fr-FR |
| hebreo | 4 | he |
| hindi | 4 | hi |
| indonesio | 3 | id, id-ID |
| italiano | 5 | it |
| japonés | 6 | ja |
| coreano | 5 | ko |
| neerlandés | 4 | nl |
| noruego | 4 | no, nb-NO, nn-NO |
| polaco | 4 | pl |
| portugués | 8 | pt, pt-BR, pt-PT |
| rumano | 4 | ro |
| ruso | 4 | ru |
| sueco | 7 | sv, sv-SE |
| tamil | 4 | ta |
| tailandés | 4 | th |
| turco | 2 | tr |
| ucraniano | 4 | uk |
| urdu | 4 | ur |
| vietnamita | 4 | vi |
| chino mandarín | 9 | zh-CN, zh-Hans, zh-Hant |

Las etiquetas `unknown` no se cuentan como variante regional. Los recuentos de fuentes no equivalen a volumen de texto, balance de ejemplos ni calidad lingüística. La allowlist presenta por tanto una distribución desigual (2 fuentes para turco frente a 15 para inglés), y solo nueve idiomas muestran variantes regionales identificadas explícitamente. La adquisición debe informar puntos de código, obras independientes y locales efectivos por idioma; no basta con sumar fuentes.

### Modalidad de voz y locales adicionales: selección, no adquisición

Los archivos `runtime30-common-voice-manifest-selection-v1.json` y `common-voice-v27-availability.json` definen una vía de voz separada del corpus textual:

- La selección apunta a **Common Voice Scripted Speech 27.0**, release registrado con fecha 2026-09-17, previsto CC0-1.0 y con restricciones de no identificar hablantes, no re-alojar y no redistribuir.
- Se seleccionaron **31 entradas de locale** para esa modalidad (incluye Bokmål y Nynorsk como dos entradas noruegas). La selección sigue marcada `selected-not-acquired`; los 31 registros de selección todavía tienen el ID exacto de dataset MDC sin resolver. El manifiesto ordena verificar versión, licencia y archivo exacto antes de descargar.
- El snapshot de disponibilidad contiene **27 paquetes** con identificador y deja sin coincidencia exacta los tags base `no`, `sv` y `zh`. Esto es una discrepancia de alias/locale, no permiso para remapearlos automáticamente.
- Hay **4 candidatos regionales** registrados y pendientes de revisión: `sv-SE`, `zh-CN`, `zh-HK` y `zh-TW`. En particular, `zh-HK` no se debe clasificar automáticamente como mandarín; primero se debe determinar la variedad hablada y la escritura.
- Estos paquetes son datos de voz; no se incorporan al entrenador de literatura textual ni se suman a las 156 fuentes textuales. Requieren adquisición y evaluación acústica propias, credenciales oficiales y cumplimiento de las restricciones de la plataforma.

Por ello, los locales de voz son una fuente potencial de equilibrio regional, no evidencia de que las variantes ya estén adquiridas o entrenadas.

### Distribución de derechos declarados

En el campo `workLicense` de los 156 registros se observan **32 CC0-1.0**, **123 de dominio público declarado en Estados Unidos** (102 con la etiqueta "Public domain in the United States" y 21 "Public domain in the USA") y **1 de dominio público declarado en Indonesia**. El alcance territorial de dominio público es relevante: la etiqueta de dominio público de una jurisdicción no prueba automáticamente que la obra esté en dominio público en todos los países. Las 156 entradas tienen una jurisdicción registrada y al menos una referencia de derechos/licencia en el manifiesto (CC0 o prueba de dominio público, incluidos los campos alternativos `rightsProofUrl`/`lawProofUrl`); el paso de auditoría del workflow pasó. Las 123 entradas estadounidenses no deben presentarse como licencias CC0 ni como dominio público mundial. Esto acredita que el registro contiene referencias y pasó el control del repositorio, no una opinión legal universal ni una comprobación en vivo de todas las páginas remotas. Además, 17 registros no tienen locale explícito; `unknown` no se interpreta como una variante regional.

## Causa raíz de los ciclos que no llegaban al entrenamiento

La inspección del workflow y de los registros de las ejecuciones anteriores mostró que el trabajo de entrenamiento está protegido por una secuencia de gates: auditoría de la allowlist, build, suite de motores/checkpoints, herramientas de adquisición, ciclo de checkpoint cifrado y solo después descarga/adquisición y entrenamiento. Cuando falla una prueba del grupo de motores, los pasos posteriores se omiten. En particular, las ejecuciones anteriores #333 y #334 no llegaron a adquirir corpus ni a guardar checkpoints nuevos.

En la verificación #684 se ejecutaron **201 pruebas** del grupo de motores: **199 pasaron y 2 fallaron**. Los defectos reproducidos fueron:

1. **Orden de las filas de métricas especialista.** El entrenador produce un resumen determinista ordenado ordinalmente por etiqueta. El wrapper exigía el orden de presentación de una lista canónica distinta, aunque las 30 etiquetas estaban presentes y no había duplicados. Esto rechazaba un checkpoint válido antes de persistirlo.
2. **Expectativa incorrecta de grafema tamil.** Una prueba pedía que `க்ஷி` fuera un único grafema extendido según el perfil Unicode predeterminado. Esa secuencia ortográfica tamil no es un único EGC en el perfil UAX #29 genérico actual. Se cambió la muestra de un solo EGC a `கி` (base tamil más signo vocálico dependiente) y se añadió una expectativa explícita de dos EGC para `க்ஷி`. No se introdujo una excepción en los datos Unicode ni se alteró el algoritmo genérico.
3. **Expectativas de prueba obsoletas tras corregir el validador.** Una aserción todavía esperaba que intercambiar dos filas válidas arrojara error, y el mock del ciclo usaba etiquetas ficticias (`language-0`, etc.) en vez de las 30 etiquetas RUNTIME-30. Se alinearon con la nueva semántica del validador y con la misma lista canónica compartida.

## Cambios integrados en main

- `d147ff8e6985f8f2351b70c787c77cd625f02259` — valida cobertura exacta como conjunto de idiomas, sin atribuir significado al orden de las filas; ajusta la expectativa de segmentación tamil.
- `58deb874d8f69d6b0cc780d166915904d836c7e9` — corrige la prueba para aceptar el intercambio de filas válidas y seguir rechazando omisiones, etiquetas desconocidas, duplicados y métricas incoherentes.
- `3675138b4cac38cb2e3779f5f265634bbca350f0` — exporta desde el wrapper una única lista canónica de las 30 etiquetas y hace que la prueba reutilice esa lista.
- `5cbfda3e4f6ecdbbc30c6c921ebc6436896c99f2` — cambia el fixture de persistencia para usar las 30 etiquetas reales y deriva el tamaño del conjunto de la propia lista canónica.

El validador continúa comprobando: 30 tags exactos, sin duplicados, valores de observaciones/features enteros y positivos, límites de retención, sumas agregadas consistentes y cobertura de subpalabras. La relajación afecta solo al orden de las filas; no relaja el contenido.

## Estado verificable de la ejecución #336

**Workflow:** RUNTIME-30 authorized corpus training  
**Run ID:** `48453321928`  
**Commit de checkout:** `5cbfda3e4f6ecdbbc30c6c921ebc6436896c99f2`  
**URL:** https://github.com/Methos48/desarrollo/actions/runs/48453321928

En la última inspección de esta intervención:

| Paso | Resultado |
|---|---|
| Checkout de `main` | aprobado |
| Instalación de dependencias | aprobado |
| Auditoría de allowlist y política CC0/dominio público | aprobado |
| Build TypeScript de RUNTIME-30 | aprobado |
| Pruebas de motores/checkpoints | en ejecución |
| Verificación de herramientas PDF/OCR | pendiente |
| Pruebas del ciclo de checkpoint cifrado | pendiente |
| Restauración de checkpoint cifrado | pendiente |
| Adquisición, entrenamiento y persistencia | pendiente |
| Verificación de que no se publicó texto/checkpoint en claro | pendiente |

El commit de la ejecución #336 incluye el marcador `RUNTIME30-RETRAIN-NEURAL`: cuando llegue al paso de entrenamiento, obliga a reconstruir el checkpoint neuronal a partir de la muestra balanceada de las fuentes vigentes, en lugar de reutilizarlo sin cambios. El motor estadístico conserva el checkpoint compatible y agrega únicamente las nuevas versiones de fuente que no estén ya registradas; el especialista reconstruye su checkpoint si su esquema/ledger ya no es compatible. Por tanto, los deltas estadístico y especialista deberán confirmarse en el reporte final del ciclo; el marcador neuronal por sí solo no acredita entrenamiento ni resultado.

## Presupuesto de adquisición por defecto para ciclos automáticos

La inspección encontró que el entrenador TypeScript ya establece `DEFAULT_MAX_CODE_POINTS=24000`, y que el suelo de entrenamiento es 4.000 puntos por idioma después de reservar la obra de holdout. El workflow sobrescribía accidentalmente ese valor con 60.000 en pushes automáticos, contradiciendo su comentario operativo. Se corrigió el workflow para usar **24.000 puntos por idioma** como valor automático por defecto, y mantener 60.000/120.000 como opciones de ejecución manual. Esto no reduce la allowlist ni omite la auditoría individual de las 156 entradas: el límite afecta al presupuesto de texto muestreado por idioma que llega a los motores después de la adquisición y validación. El total potencial de muestra de entrenamiento es así de hasta 720.000 puntos antes de los holdouts y límites específicos de cada motor, en vez de hasta 1.800.000 con el override anterior.

**No hay todavía en este informe conteos de fuentes adquiridas, hashes de obras aceptadas, ejemplos neuronales nuevos, records estadísticos añadidos, documentos especialista entrenados, métricas pre/post ni SHA del checkpoint persistido.** Se completarán solo desde el resumen/log real de una ejecución que alcance esos pasos.

## Límites arquitectónicos y evaluación pendientes

- El motor neuronal actual es un predictor propio de siguiente punto de código Unicode, con contexto de ocho puntos de código y embeddings de carácter, idioma y posición. No es un modelo de palabras/subpalabras ni un parser semántico o pragmático. No se debe describir como comprensión lingüística general.
- El especialista de nueve capas obtiene señales autosupervisadas y subléxicas distribucionales. Las features no demuestran que los límites morfológicos sean correctos ni constituyen etiquetas de verdad.
- El harness `runtime30-live-evaluation.ts` puede ejecutar motores reales contra expectativas para dimensiones morfología, sintaxis, semántica, pragmática, integración y robustez, y escenarios ordinario, negativo, ambiguo, adversarial y abstención. La matriz completa por idioma/variante aún no está conectada al ciclo privado.
- La comparación estadística/neural pre/post y la evaluación especialista independiente deben informarse por idioma. El especialista sigue marcado como no medido en la comparación numérica pre/post existente hasta conectar su evaluación de casos y oráculos revisados.
- Los casos sintéticos de contrato validan el harness, no la competencia de un idioma. Las métricas agregadas no pueden ocultar regresiones por idioma.

## Criterio para cerrar la reparación

La reparación del bloqueo de validación solo se considerará confirmada cuando la suite completa del commit actual pase. La adquisición/aprendizaje solo se considerará efectivo cuando el ciclo informe fuentes descargadas y aceptadas con procedencia/licencia/hashes, deltas reales de los motores, evaluación comparable sin fuga, checkpoint cifrado cuyo SHA sobreviva a la lectura de vuelta y ausencia de material plano en el repositorio o artefactos públicos. La mejora de capacidad solo se declarará con cambios medibles en los conjuntos de evaluación independientes, sin ocultar regresiones por idioma o variante.


## Diagnóstico de repetición de transportes Project Gutenberg — 2026-12-10

La inspección de los logs de la ejecución #336 (interrumpida antes de finalizar el lote) encontró 12 obras Project Gutenberg con `SOURCE_NETWORK_RETRIES_EXHAUSTED` y 23 eventos de fallo: 11 obras registraron el fallo inicial y el del retry completo; la obra rumana `project-gutenberg-ro-nuvele-64597` registró el primer fallo antes de que el workflow fuese cancelado. El adaptador ya había recorrido sus tres mirrors rsync, los endpoints HTTPS ODU/PGLAF y su fallback curl limitado; después, para las 11 obras que alcanzaron el retry, el pool repitió la cadena completa. Los tiempos acumulados observados por obra variaron entre unos 44 y 280 segundos, sin recuperación en esos reintentos. La ejecución fue cancelada durante la adquisición y no se considera entrenamiento completado.

Se modificó `mapSourcesWithConcurrency` para no repetir a nivel de fuente un error de red agotado de Project Gutenberg. Se conservan los tres mirrors rsync, ambos mirrors HTTPS, curl limitado, validación de ID/título/autor/idioma/derechos y el registro de la fuente en cuarentena cuando todos los transportes fallan. Las demás familias de fuentes mantienen el retry limitado existente. Se añadió una prueba que demuestra que una obra Gutenberg agotada ejecuta una sola vez el adaptador, registra el fallo y permite continuar con el lote.

**Efecto esperado:** evita reejecutar una cadena completa de transporte ya agotada por cada libro inaccesible. El tiempo ahorrado real dependerá del número de libros que fallen en una ejecución futura; no se declara un porcentaje de aceleración medido. Este cambio no amplía la allowlist ni transforma fallos de red en obras adquiridas.


## Diagnóstico de fallo de entrenamiento #342 — 2026-12-10

La ejecución #342 terminó en `failure` después de completar adquisición/validación de **135/156 obras**. Los 21 registros Project Gutenberg terminaron en `SOURCE_NETWORK_RETRIES_EXHAUSTED`; 42 eventos corresponden al fallo inicial y al retry de nivel de fuente que aún estaba en la versión de ese ciclo. La partición conservó 107 obras de entrenamiento y 28 obras completas de holdout, sin solapamiento, pero solo pudo medir holdout independiente para 28/30 idiomas (faltaron danés y rumano por disponer de una única obra). No llegó a iniciar la construcción estadística, neuronal ni especialista, y no produjo un checkpoint nuevo.

El error final fue `LANGUAGE_TEXT_TOO_SHORT` para griego en la comprobación previa a los motores. La causa concreta es que el presupuesto por idioma se dividía entre **todas** las obras de la allowlist, no entre las obras que finalmente se descargaban. El registro griego contiene cinco obras; con el presupuesto anterior de 24.000, cada obra recibía solo 4.800 puntos. Tras la reserva de una obra completa y el holdout interno de 4/16 bloques, la única obra de entrenamiento griega aportaba aproximadamente 3.600 puntos, por debajo del mínimo de 4.000. El danés tiene seis obras en el registro y el rumano cuatro; las fuentes Gutenberg inaccesibles dejan muy pocos puntos efectivos en sus fuentes supervivientes.

### Corrección aplicada al siguiente ciclo

El presupuesto predeterminado del workflow pasa a **36.000 puntos por idioma**, y la misma opción queda disponible para ejecuciones manuales. Con el registro actual, el presupuesto por obra pasa a 6.000 puntos para danés (6 obras), 7.200 para griego (5) y 9.000 para rumano (4). Después de reservar el 25% como holdout interno quedan, respectivamente, 4.500, 5.400 y 6.750 puntos si solo una obra de cada idioma llega a entrenamiento. Se mantiene el mínimo de 4.000, la reserva de obra completa cuando hay dos o más obras adquiridas y la política de no solapar entrenamiento y evaluación.

La red/descarga de Gutenberg permanece separada de este ajuste: los mirrors se intentan con el adaptador limitado y la corrección de código evita repetir una segunda vez toda la cadena si ya se agotó. Las obras que no se puedan obtener siguen marcadas como fallidas; el nuevo presupuesto no inventa fuentes ni convierte fallos en contenido. El presupuesto neuronal sigue limitado a 300.000 puntos, y los holdouts neuronales a 24.000 por pasada con softmax exacta.

**Estado:** se ha corregido el mínimo de muestras para el patrón de indisponibilidad observado y se añade una prueba que comprueba el cálculo con los conteos reales de la allowlist. Solo el siguiente ciclo podrá confirmar que las fuentes restantes bastan para entrenar los tres motores y crear el checkpoint cifrado.


---

## Auditoría y reparación de la ejecución #48527059800 — 2026-12-10

**Repositorio:** `Methos48/desarrollo` · **rama:** `main` · **área:** `1/`  
**Ejecución:** [RUNTIME-30 authorized corpus training #48527059800](https://github.com/Methos48/desarrollo/actions/runs/48527059800)  
**Commit de entrenamiento:** `618123bb8db90bff379698fb4044dc4ccb74c814`  
**Job:** `149084459239`

### Resultado real del ciclo

La auditoría del registro, el build, las pruebas de motores/checkpoints, la instalación de herramientas y la recuperación del checkpoint cifrado terminaron correctamente. La adquisición produjo **156/156 eventos de fuente adquirida y validada**, cada uno con SHA-256 de la fuente muestreada y su identidad allowlist. La partición separó **126 fuentes de entrenamiento** y **30 obras completas independientes de holdout**, una por cada idioma base; el informe del ciclo registró cero fugas entre conjuntos.

Distribución de las 156 fuentes por idioma base: inglés 15; chino 9; español y portugués 8 cada uno; alemán, francés y sueco 7 cada uno; danés 6; japonés e italiano 6 y 5, respectivamente; y turco 2. El reparto no equivale a equilibrio de volumen. Los 156 registros contienen 32 declaraciones CC0-1.0, 123 declaraciones de dominio público de Estados Unidos y una de Indonesia. El dominio público declarado para una jurisdicción no se presenta como autorización mundial. No se amplió la allowlist, no se usó código/modelo/peso neuronal de terceros y los datos de Tatoeba permanecieron excluidos.

Los motores llegaron a estas etapas:

| Frente | Trabajo observado en #48527059800 |
|---|---:|
| Estadístico | 1.524 registros; perfil SHA-256 `072d04b976bb23803c0db51a2a58ced21d1569f4616313de86f49f12713aab23` |
| Neuronal | 228 documentos, 19 fuentes nuevas, 92.621 puntos de código muestreados, 375.256 ejemplos, seis épocas acumuladas en el checkpoint |
| Especialista | 1.512 documentos, 30 idiomas y las nueve capas; checkpoint SHA-256 `7df4f7ccdd2914374896abe47db14b0a8c11b41f7e76407f256a833b4251edd5` |
| Variantes | 19 locales exactos en el perfil neuronal de variantes; no equivale a cobertura de las 67 variantes del catálogo |

El presupuesto neuronal disponible era de 632.586 puntos, pero el conjunto incremental aportó solo 92.621. La causa no fue que el algoritmo descartara arbitrariamente 80% del corpus: el checkpoint anterior ya contenía las otras versiones de fuente, y el modo incremental seleccionó únicamente las 19 versiones nuevas. El ciclo actualizó solo los adaptadores lingüísticos y mantuvo congelados los tensores compartidos.

### Evaluación independiente pre/post

El conjunto de comparación neuronal fue la misma muestra de obras completas no utilizadas para el entrenamiento, con 3.162 puntos de código comparados y 30/30 idiomas. La evaluación independiente adicional utilizó 50.606 puntos de código y también cubrió los 30 idiomas.

| Métrica | Antes | Después | Cambio |
|---|---:|---:|---:|
| Identificación estadística top-1 | 93,33 % | 96,67 % | +3,33 puntos porcentuales |
| Identificación estadística top-3 | 100 % | 100 % | 0 |
| Margen estadístico medio | 1,4373 | 1,7874 | +0,3502 |
| Neural NLL media (menor es mejor) | 4,2430 | 4,2333 | -0,0097 |
| Neural siguiente-punto top-1 | 15,04 % | 15,14 % | +0,10 puntos porcentuales |

La evaluación estadística corrigió el ranking top-1 del chino; el noruego siguió confundido con el danés. El NLL neuronal mejoró de media, pero empeoró en danés, griego, francés e italiano. La precisión neuronal empeoró en danés, griego, francés y sueco. La matriz estadística de margen también perdió margen en danés, italiano, neerlandés y noruego.

**Decisión correcta:** `PREPOST_QUALITY_GATE_FAILED`; el candidato fue rechazado. No se actualizó el checkpoint privado persistente ni se guardó una nueva caché aceptada. El informe de entrenamiento se creó en el espacio temporal, pero eso no equivale a persistencia durable. Tampoco se declara una mejora lingüística general a partir de identificación ortográfica o predicción de puntos de código.

### Correcciones introducidas para el siguiente ciclo

1. `6857d561d919b7e8d429fe6d2cea6a55c8c385d1` aumenta el presupuesto neuronal de reconstrucción de 300.000 a 600.000 puntos de código equilibrados y, cuando se solicita reconstrucción completa, exige cobertura efectiva de las 30 lenguas y de todas las fuentes de entrenamiento no reservadas para holdout. El nuevo evento `neural-full-corpus-rebuild-coverage` registra cifras por idioma, fuentes, puntos y separación del holdout. Una reconstrucción incompleta falla antes de entrenar y no se presenta como completa.
2. `9dd2d6c2ae1fe514a5ee12dc9016bcdabfb80a3b` configura la ejecución manual para 120.000 puntos por idioma y reconstrucción completa de los tres motores por defecto; amplía a 110 minutos el paso de adquisición/entrenamiento. El marcador `RUNTIME30-FULL-RETRAIN-120K` activa el mismo presupuesto en un push de recuperación.
3. El commit de recuperación siguiente debe contener `RUNTIME30-FULL-RETRAIN` y `RUNTIME30-RETRAIN-NEURAL`: así el workflow reconstruye estadístico, neuronal y especialista desde el conjunto exacto de fuentes vigentes. El checkpoint anterior se conserva como baseline de comparación y solo se reemplaza tras superar todos los gates, cifrado, verificación SHA-256 y lectura de vuelta.

**Estado de estas correcciones:** código y workflow escritos en `main`; la verificación de CI y el nuevo ciclo completo deben confirmarse con el run de Actions que se dispara por el commit de recuperación. Hasta que ese run cierre, no se atribuyen cifras nuevas de entrenamiento ni se declara resuelto el bloqueo de calidad.


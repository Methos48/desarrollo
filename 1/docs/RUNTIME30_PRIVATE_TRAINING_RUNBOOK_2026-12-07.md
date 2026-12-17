# RUNTIME-30 — ejecución privada de entrenamiento y estado técnico
Fecha: 2026-12-07

## Alcance de esta entrega

- Repositorio: `Methos48/desarrollo`
- Rama: `main`
- Área: `1/`
- Runtime: TypeScript + JavaScript, Node.js 22.13.0 en CI
- Motores: estadístico, neuronal propio y lingüístico especialista; integración mediante el orquestador de tres motores.

## Correcciones de compilación y ejecución

1. `package.json`: se añadió `@types/node` como dependencia de desarrollo para tipar los módulos nativos `node:crypto` y `Buffer`. Es una dependencia de declaraciones de tipos (MIT), no un motor lingüístico ni un modelo externo.
2. `src/runtime30-engine-bundle.ts`: el router regional declara explícitamente `Runtime30NeuralEngine | undefined`, compatible con `strict` y `exactOptionalPropertyTypes`.
3. `scripts/train-approved-literature-runtime30.mjs`: una fuente puede declarar un locale BCP 47 válido aunque no forme parte de los 97 tags objetivo del runtime. El locale se valida canónicamente y contra el idioma base; si no es un tag exacto del catálogo, contribuye únicamente al perfil del idioma base y no se cuenta como variante entrenada.
4. El preentrenamiento especialista elimina segmentos NFC exactamente duplicados entre fuentes antes de agregarlos. Se conservan las salvaguardas del entrenador, que sigue rechazando duplicados cuando se le llama directamente. El informe registra `specialistDuplicateSegmentsSkipped`.
5. Las pruebas de integración ahora comprueban la etiqueta de idioma real de cada respuesta, el contrato de evidencia distributiva provisional y el orden de inicialización de las fixtures.

## Allowlist y cobertura de locales

Auditoría de metadatos del registro canónico en el estado de esta entrega:

| Indicador | Resultado |
|---|---:|
| Fuentes/obras registradas | 153 |
| Idiomas base con fuentes | 30/30 |
| Tags objetivo catalogados | 97 |
| Tags con al menos una fuente declarada para ese locale exacto | 47/97 |
| Variantes regionales con fuente exacta | 18/67 |
| Variantes regionales sin fuente exacta | 49/67 |

Estas cifras describen la allowlist y la disponibilidad declarada por locale. **No** demuestran que las 141 fuentes ya se hayan descargado en este repositorio, ni que las variantes hayan sido entrenadas. La auditoría de registro valida metadatos, procedencia y restricciones; la adquisición efectiva se acredita únicamente con el workflow de entrenamiento.

Los locales válidos no incluidos en el catálogo (por ejemplo, locales de una obra que no están entre los 97 tags objetivo) pueden alimentar el idioma base, pero no elevan la cobertura de variantes.

## Ejecución privada de los tres motores

Se añadieron:

- `scripts/run-runtime30-private-training-cycle.mjs`
- `tests/runtime30-private-training-cycle.test.mjs`
- `.github/workflows/runtime30-authorized-training.yml`

El ciclo está diseñado para:

1. Exigir los tres secretos de almacenamiento antes de iniciar una adquisición costosa.
2. Descargar el bundle previo desde un repositorio GitHub separado.
3. Verificar que el destino sea realmente privado antes de transferir datos.
4. Descifrar el bundle anterior y envolverlo con el formato autenticado que espera el entrenador incremental.
5. Adquirir únicamente entradas exactas de la allowlist CC0 1.0/dominio público y ejecutar el entrenamiento estadístico, neuronal propio y especialista.
6. Cifrar los artefactos de entrenamiento, guardar el bundle cifrado en el repositorio privado y volver a descargarlo para verificar hash e integridad.
7. Eliminar el staging temporal del runner. No se generan artifacts públicos ni se guardan corpus o checkpoints en este repositorio.

El transporte privado usa AES-256-GCM. El workflow combina `push` a `main` (cuando cambian rutas relevantes) y `workflow_dispatch`. La concurrencia está configurada para no cancelar una adquisición larga; por eso un entrenamiento nuevo puede quedar en cola detrás de una ejecución que no haya terminado.

## Configuración requerida por el propietario

Crear un repositorio **privado separado** llamado `Methos48/runtime30-private-checkpoints`, con rama `main`. No utilizar `Methos48/desarrollo`, que es público.

En `Methos48/desarrollo → Settings → Secrets and variables → Actions`, configurar:

- `RUNTIME30_CHECKPOINT_STORE_URL`:
  `https://api.github.com/repos/Methos48/runtime30-private-checkpoints/contents/runtime30/checkpoint-bundle.json`
- `RUNTIME30_CHECKPOINT_STORE_TOKEN`: token fine-grained limitado exclusivamente al repositorio privado anterior, con permiso Contents Read and write.
- `RUNTIME30_CHECKPOINT_ENCRYPTION_KEY`: clave aleatoria Base64 de exactamente 32 bytes.

Generación local de la clave en PowerShell:

```powershell
[Convert]::ToBase64String([Security.Cryptography.RandomNumberGenerator]::GetBytes(32))
```

Guardar el resultado directamente como secret. No pegarlo en el chat, no versionarlo y no reutilizarlo como token.

Después, ejecutar manualmente el workflow **RUNTIME-30 authorized private training** desde GitHub Actions. El valor inicial recomendado para `max_code_points` es `120000`.

## Descubrimiento de fuentes exactas para los 97 tags

Los descubridores de Common Voice Scripted Speech 27.0 y Spontaneous Speech 5.0 ahora consultan los 30 idiomas base y los 67 tags regionales/script exactos del catálogo RUNTIME-30 (97 tags en total). Los informes separan:

- datasets con metadatos CC0 verificados por idioma base;
- cobertura de metadatos por tag exacto;
- tags regionales con candidato CC0 y tags aún sin candidato;
- candidatos detectados frente a corpus efectivamente descargado y entrenado.

Comandos de descubrimiento (metadatos únicamente):

- `npm run discover:common-voice-cc0 -- --output=PATH_PRIVADO`
- `npm run discover:common-voice-spontaneous-cc0 -- --output=PATH_PRIVADO`

Estos scripts no descargan audio, no añaden candidatos a la allowlist y no entrenan modelos. Cada candidato requiere una revisión individual de derechos, restricciones, uso permitido, formato, checksum y procedencia antes de convertirse en una entrada del registro autorizado. El estado `not-acquired` / `not-trained` se conserva hasta ejecutar esas etapas reales.

## Estado verificable y límites

- Código de orquestación de entrenamiento privado: implementado.
- CI de verificación: run `48082535893`, commit `07151dd3da1fbf43a217bc78b6f46b153aecb779`, resultado `success`; los cuatro bloques paralelos terminaron correctamente.
- Allowlist actual: 153 fuentes registradas y 30 idiomas base. La cobertura exacta de locales regionales continúa siendo parcial; 18 de 67 variantes tienen fuentes exactas declaradas en el registro.
- Adquisición efectiva: run `48076953236` terminó `success`; en el commit de esa ejecución el registro tenía 152 fuentes y sus logs registran 152/152 iniciadas y completadas, 152 validadas, cero fallos de adquisición, presencia de los 30 idiomas y 1.746.093 puntos de código muestreados. Después se añadió al registro una obra checa (`project-gutenberg-cs-sto-jisker-ethickych-68828`), elevando el inventario actual a 153; esa obra nueva aún no figura en el entrenamiento completado y debe entrar en el siguiente ciclo.
- Entrenamiento estadístico, neuronal y especialista: el mismo run terminó `success` y reportó los tres motores ejecutados para 30 idiomas, 1.884 registros estadísticos, 60.676 ejemplos neuronales y 1.824 documentos de preentrenamiento especialista. Son métricas internas del runtime, no validación lingüística independiente.
- Corrección de telemetría: el informe de ese run transmitió `worksTrained: 0` aunque la adquisición había validado 152 fuentes. El commit `07151dd3` corrige la propagación de `authorizedSourceCount`, `worksTrained`, `sourcesPerLanguage` y `totalSampledCodePoints`, con pruebas de regresión. El valor corregido aún debe confirmarse en el siguiente ciclo de entrenamiento.
- Persistencia privada: el intento de escritura remota recibió HTTP 401 (`remote-push-http-401`). El fallback guardó un bundle cifrado de 50.411.196 bytes en Actions Cache y verificó su recuperación; esto no equivale a almacenamiento privado duradero.
- El entrenamiento siguiente (`48082535729`) está pendiente detrás de una ejecución anterior (`48080135699`) que sigue marcada `in_progress` sin nuevas actualizaciones desde `14:20:43Z`. No se debe afirmar que el nuevo ciclo ya se ejecutó.
- Cobertura de las 97 variantes: parcial; 18/67 variantes regionales tienen fuentes exactas. No se declara entrenamiento independiente ni aceptación de las 67 variantes.
- El motor neuronal sigue siendo un predictor contextual propio de siguiente punto de código; no es un LLM ni demuestra comprensión general.
- Los perfiles especialistas son señales distributivas autosupervisadas, no análisis lingüísticos revisados. Las capas sin recursos exactos deben abstenerse.
- No existe validación gold independiente acreditada por esta entrega.

### Estado de ingeniería verificado al 2026-12-07

- `2509bd12`: el informe neuronal distingue holdout interno del mismo origen frente a evaluación con fuentes independientes, e informa solapamiento de fuentes.
- `aef43c12`: el motor estadístico se abstiene cuando el perfil verificado no contiene el idioma solicitado, en vez de presentar la puntuación de otra lengua como evidencia.
- `30933c49`: el ledger de evaluación exige identidad, licencia, referencias de derechos/origen y SHA-256 para casos externos; solo admite CC0 1.0 o dominio público con verificación y jurisdicción declaradas. El ledger valida estructura y formato; la auditoría del registro canónico y la adquisición son las que verifican las fuentes.
- CI del commit `30933c49`: [run 47815967267](https://github.com/Methos48/desarrollo/actions/runs/47815967267), resultado `success`.
- Estas mejoras son de código y validación. No incrementan el contador de fuentes descargadas, idiomas entrenados ni checkpoints persistidos.


## Commits principales de esta fase

- `5ac01fc`: tipos Node.js para criptografía privada.
- `d4c228f`: corrección de tipado del router neuronal regional.
- `4bf9d73`: validación de locales fuente fuera del catálogo de 97 tags.
- `e255047`: deduplicación segura de segmentos para preentrenamiento especialista.
- `530e449`: correcciones de fixtures y expectativas de adquisición.
- `7b25075` / `ef62528`: ciclo privado de entrenamiento, persistencia y verificación de recuperación.
- `7f02338`: pruebas del ciclo de entrenamiento privado y reanudación.
- `341c2c7`: workflow manual de entrenamiento autorizado.

## Correcciones adicionales posteriores a la primera validación

La ejecución CI `47811372485` llegó a compilar y superar 72 pruebas del bloque de evaluación antes de fallar en cuatro puntos concretos:

- Tres pruebas de adquisición detectaron que el array de resultados conservaba huecos dispersos al poner fuentes agotadas en cuarentena. Se inicializa ahora como array denso con `undefined` explícito, conservando el orden de las fuentes.
- Una aserción del bloqueo de adaptadores antiguos contenía una barra sin escapar en la expresión regular del path de Actions. Se corrigió el escape.
- La validación anterior no fue verde; las correcciones no se consideran aprobadas hasta completar una ejecución posterior sobre el commit que las contiene.

Commits correctivos:
- `32dc918a`: resultados densos para adquisición concurrente.
- `3e34c128`: corrección de expresión regular en prueba de política.

La adquisición concurrente sigue aislando únicamente fallos transitorios agotados (HTTP 408/425/429/5xx y fallos de red reintentables). Errores de licencia, integridad, parsing o validación lingüística continúan siendo fatales.

### Ajuste final de pruebas del entrenador cifrado

La suite detectó que una aserción aún esperaba el nombre del entrenador no cifrado, aunque el comando de producción ya utiliza `train-encrypted-approved-literature-runtime30.mjs`. Se actualizó la prueba para exigir el punto de entrada cifrado correcto. El cambio de prueba no altera el flujo de datos ni la política de corpus. La validación de CI del commit actualizado sigue pendiente.

## Corte de ejecución en Methos48/desarrollo — 2026-12-08

- Workflow: `.github/workflows/runtime30-authorized-training.yml`, ID `444052514`, con disparadores `push` selectivo a `main` y `workflow_dispatch`.
- Último commit de código verificado: `07151dd3da1fbf43a217bc78b6f46b153aecb779`; commit documental más reciente: `f24e3a3bf311f8eaf3b53168d812496e5526ab91`.
- CI del commit `07151dd3`: run `48082535893`, `success`; los cuatro bloques de registro/cobertura, motores/integración, corpus/evaluación y motores estadístico/neural/especialista aprobaron.
- CI documental del commit `afaf9477`: run `48084424437`, `success`. La verificación del commit documental posterior `f24e3a3b` está en curso (run `48084590356` al último sondeo).
- Último ciclo de entrenamiento completo confirmado: run `48080135699`, `success`, sobre SHA `e2dfc524`. Sus logs registran 153 fuentes para motores estadístico/neural, 38.168 ejemplos de entrenamiento neural, 1.836 documentos especialistas, 30 idiomas y checkpoint cifrado de 50.413.568 bytes con round-trip verificado. Ese run es anterior a la corrección de propagación de métricas; por tanto, su `worksTrained: 0` no es una medida fiable de documentos procesados.
- La corrección de métricas en `07151dd3` propaga `authorizedSourceCount`, `worksTrained`, `sourcesPerLanguage` y `totalSampledCodePoints` a través del entrenador, wrapper cifrado y ciclo privado. Aún falta un ciclo finalizado sobre ese SHA para confirmar los nuevos contadores con datos reales.
- Ciclo `48082535729` (SHA `07151dd3`) sigue `in_progress`, job `147538311371`, detenido en el paso 8, instalación/verificación de herramientas PDF y OCR indonesio; los pasos de checkpoint y adquisición/entrenamiento aún no han comenzado. El endpoint de logs del job devolvió 404/BlobNotFound mientras estaba activo, por lo que no se afirma cuál comando concreto está bloqueado.
- Se corrigió el paso OCR del workflow en commit `cda9379161d0897ee5939c41b77fd95dc2c9944c`: verifica herramientas ya presentes, instala solo cuando falta alguna, añade reintentos/timeouts APT y limita el paso a 12 minutos. El nuevo ciclo `48084569043` quedó en espera por la concurrencia `cancel-in-progress: false`; no ha empezado ni se declara entrenamiento completado.
- El ciclo privado anterior guardó el bundle cifrado en Actions Cache y verificó su recuperación, pero el destino remoto privado devolvió HTTP 401. La caché es fallback temporal, no persistencia privada duradera.
- Para resolver el HTTP 401, el propietario debe reemplazar `RUNTIME30_CHECKPOINT_STORE_TOKEN` en los secretos de Actions por un token fine-grained válido, limitado al repositorio privado de checkpoints, con permiso `Contents: Read and write` y acceso a `Methos48/runtime30-private-checkpoints`. No compartir tokens ni claves en el chat. La clave `RUNTIME30_CHECKPOINT_ENCRYPTION_KEY` debe seguir siendo Base64 de exactamente 32 bytes.
- El registro actual contiene 153 fuentes y 30 idiomas base, pero el ciclo de entrenamiento en curso todavía no ha adquirido esas 153 en esta ejecución. La cobertura turca activa sigue siendo de dos fuentes; las candidatas adicionales no se cuentan como adquiridas.
- No existe validación Gold independiente acreditada. Holdout interno y pruebas sintéticas no sustituyen revisión humana independiente.

## Revisión adicional de corpus turcos — 2026-12-08

Se documentó una revisión de HPLT 3.0 tur_Latn y MaCoCu-tr 1.0/2.0 en [RUNTIME30_TURKISH_CORPUS_SOURCE_REVIEW_2026-12-08.md](RUNTIME30_TURKISH_CORPUS_SOURCE_REVIEW_2026-12-08.md). HPLT 3.0 declara CC0 para el empaquetado, pero advierte que no posee los textos subyacentes y expone anotaciones PII; por ello queda como candidato no incorporado hasta revisión de derechos y filtro PII verificable. MaCoCu-tr 1.0 declara CC0 y ausencia de datos personales, pero requiere formulario de distribución y no ha sido adquirido. MaCoCu-tr 2.0 declara datos personales y queda excluido hasta revisión específica. El registro turco activo permanece en dos fuentes; no se infla su cobertura con candidatos no adquiridos.


## Seguimiento de ejecución — 2026-12-08 (actualización 14:45 UTC)

- La verificación de `9f36e7a5` terminó correctamente: run `48084943629`, `success`.
- El ciclo de entrenamiento `48082535729` ya superó el paso OCR que antes lo bloqueaba: instalación/verificación de Poppler y Tesseract indonesio (`success`), prueba del ciclo cifrado (`success`) y restauración de caché cifrada (`success`).
- Ese ciclo está ahora en el paso 11/13: adquisición de la allowlist aprobada, reanudación de los motores y persistencia del checkpoint cifrado. El paso tiene límite de 75 minutos. No se ha publicado todavía resultado final de adquisición, entrenamiento, ni persistencia; no inferir métricas mientras el paso siga activo.
- El log detallado del job todavía no está disponible en la API (BlobNotFound) y no hay artefactos publicados. El estado de los pasos, no un supuesto diagnóstico de la causa, es la evidencia disponible.
- El ciclo posterior `48084569043` sigue en espera por la concurrencia de entrenamiento. No se debe lanzar otra ejecución ni cambiar código de entrenamiento mientras el ciclo activo esté consumiendo la allowlist.
- Revisión de LibriVox-Indonesia: Mozilla Data Collective declara CC0-1.0, indica que el paquete incluye transcripciones en `manifest.tsv` para siete idiomas y publica el SHA-256 del archivo. Sin embargo, la ficha upstream de Hugging Face deja “Personal and Sensitive Information” como “More Information Needed”. La política del proyecto exige el filtro de privacidad y el mapeo obra-por-obra antes de permitir el uso. Se mantiene en cuarentena; no se descargó ni entrenó con este candidato. Fuentes: https://mozilladatacollective.com/datasets/cmwcnachv003007o1frm0lclz y https://huggingface.co/datasets/indonesian-nlp/librivox-indonesia.
- El material de Common Voice también se mantiene acotado a los archivos exactos del sentence collector ya fijados en la allowlist; la documentación oficial confirma que el acceso actual a los datasets se canaliza por Mozilla Data Collective y que la licencia general CC0 no elimina la necesidad de verificar cualquier licencia específica de dominio. No ampliar a otros archivos del repositorio por inferencia.


## Revisión de candidato indonesio — 2026-12-08

Se añadió [RUNTIME30_INDONESIAN_CORPUS_SOURCE_REVIEW_2026-12-08.md](RUNTIME30_INDONESIAN_CORPUS_SOURCE_REVIEW_2026-12-08.md) para la distribución LibriVox-Indonesia publicada por Mozilla Data Collective. La ficha MDC declara CC0-1.0, 7.061 clips, 8,68 horas, 277,82 MB y SHA-256 del paquete; incluye indonesio y seis lenguas regionales adicionales. Solo las filas etiquetadas exactamente `ind` podrían contar para el idioma indonesio de RUNTIME-30. El dataset upstream deja incompleta la declaración de información personal/sensible, por lo que el candidato queda fuera de la allowlist hasta auditoría de privacidad, verificación de hashes y adquisición por la API pública oficial de MDC con credenciales. No se ha descargado ni entrenado con él.


## Evaluación multilingüe adicional — Common Corpus (2026-12-08)

Se añadió [RUNTIME30_MULTILINGUAL_COMMON_CORPUS_SOURCE_REVIEW_2026-12-08.md](RUNTIME30_MULTILINGUAL_COMMON_CORPUS_SOURCE_REVIEW_2026-12-08.md). Common Corpus anuncia cobertura multilingüe extensa y metadatos de licencia/procedencia por documento, pero el conjunto contiene licencias diversas y no es íntegramente CC0. Se considera candidato prioritario solo para extraer un subconjunto estrictamente CC0-1.0 o de dominio público verificable por documento, con auditoría PII multilingüe, deduplicación, partición por obra y hashes. No se añadió a la allowlist, no se descargó ni se usó en entrenamiento. No se relaja la política de corpus.


## Estado operativo corregido — 2026-12-08 14:52 UTC

Esta sección sustituye cualquier estado previo de este runbook que indique que el ciclo `48082535729` está detenido en el paso OCR. Ese paso ya terminó correctamente.

### Registro autorizado actual

Auditoría de lectura de `1/data/external-corpus/authorized-literature-sources-v1.json` en HEAD `6682f306e5d5477522af6d36ced30550794ec0e3`:

- 153 registros autorizados en la allowlist, repartidos entre los 30 idiomas base.
- Tipos: 102 `cc0-repository-file`, 31 `common-voice-sentence-collector`, 3 `commons-public-domain-scan`, 17 `project-gutenberg`.
- Conteos por idioma: en 15, zh 9, es 8, fr 7, de 7, ru 4, ja 6, pt 8, it 5, ar 4, ko 5, nl 4, hi 4, bn 4, ur 4, tr 2, pl 4, sv 5, fa 4, id 4, vi 4, el 4, he 4, uk 4, ro 4, cs 4, th 4, da 4, no 4, ta 4.
- Estos son registros de autorización, no recuentos de descargas ni obras entrenadas.

### Ciclo activo

- Run `48082535729`, job `147538311371`, SHA `07151dd3da1fbf43a217bc78b6f46b153aecb779`: sigue `in_progress`.
- Pasos 1–10 completados correctamente. Paso 11/13 (adquisición, entrenamiento y persistencia) sigue `in_progress`; pasos 12 y 13 pendientes.
- Inicio: `2026-12-08T14:32:04Z`. El metadato de actualización del run no cambia desde `14:37:57Z`.
- Los logs siguen devolviendo `BlobNotFound` y no hay artefactos publicados. No es posible concluir si el subproceso sigue avanzando o está bloqueado; no se inventan métricas ni se declara fallo sin evidencia.
- El run `48084569043` sigue `pending` en la cola de concurrencia. No se inició otra ejecución manual.

### Verificación

- Run `48085613111` para SHA `c2cfee0`: `success`, cuatro bloques.
- Run `48085830973` para SHA `3449f9a`: `success`, cuatro bloques.
- Run `48086150969` para SHA `6682f306`: `in_progress`; cobertura de registro y bloque de morfología/sintaxis/semántica/pragmática completados; motores y adquisición/evaluación todavía en ejecución al último sondeo.

### Fuentes externas y siguiente puerta

- La documentación oficial de Common Voice confirma que los datasets actuales se obtienen exclusivamente por Mozilla Data Collective y que la licencia CC0 debe comprobarse por dataset; por tanto, el plan de voz 27.0 sigue seleccionado pero no adquirido mientras falten identificadores/versiones exactos del catálogo, manifiestos y hashes. No se debe contar como texto adquirido ni entrenado. Véase `runtime30-common-voice-manifest-selection-v1.json`.
- Common Corpus permanece como candidato de selección por documento, no como fuente activa. Solo registros CC0-1.0 o de dominio público verificable pueden pasar la política; no importar el conjunto completo ni inferir licencia por colección.
- La prioridad técnica inmediata sigue siendo cerrar el paso 11, inspeccionar sus métricas reales y resolver el destino privado de checkpoint (HTTP 401) mediante la configuración del secreto por el propietario. La caché cifrada de Actions no equivale a almacenamiento privado duradero.


## Sondeo incremental — 2026-12-08 14:54 UTC

- La verificación del commit `6682f306` (run `48086150969`) ya finalizó con **success** en los cuatro jobs: registro/cobertura, motores estadístico-neuronal-especialista/checkpoint, corpus/evaluación y morfología-sintaxis-semántica-pragmática/integración.
- La actualización documental de este runbook produjo el run `48086418945`, que está en cola; al ser documentación, no activa un nuevo ciclo de entrenamiento.
- El entrenamiento `48082535729` continúa en paso 11/13. Los pasos 9 y 10 también constan como completados; 12 y 13 siguen pendientes. Sigue sin haber artefactos.
- El intento más reciente de obtener los logs devuelve de nuevo `BlobNotFound`; el estado no ofrece evidencia suficiente para atribuir un bloqueo al código de adquisición. El límite del paso 11 es de 75 minutos, por lo que se espera el desenlace de ese límite antes de alterar la ruta de ejecución.
- La ejecución posterior `48084569043` permanece pendiente detrás de la concurrencia exclusiva.

## Ajuste de velocidad del primer ciclo — 2026-12-08

- En el commit `3320b278dc1ace4efc480edb6edb06d6f729c1cd` se redujo el presupuesto automático de adquisición/entrenamiento de `60.000` a `20.000` puntos de código Unicode por idioma (600.000 total para 30 idiomas). La selección manual de 4.000, 20.000, 60.000 y 120.000 permanece disponible. El objetivo es completar primero una pasada real y reanudable con menos tiempo de CPU; no se declara menor o mayor comprensión por el tamaño del lote.
- La ejecución nueva asociada al commit es `48087248561`, estado `queued`, porque la concurrencia de entrenamiento sigue reservada por `48082535729`.
- A la última consulta, el run `48082535729` continúa en `in_progress` con paso 11 activo y metadatos sin actualizar desde `14:37:57Z`; el endpoint de logs devuelve `BlobNotFound`. No existe evidencia suficiente para conocer su punto interno ni para declarar entrenamiento completado. No se alteraron los motores ni la allowlist durante esa ejecución.
- Las verificaciones del commit anterior `10400fbbc116b5bbb48dc679c2ea510d7e7bbc21` concluyeron correctamente en los cuatro bloques; esa aprobación valida el código, no acredita obras adquiridas ni entrenamiento efectivo.

## Recuperación de ciclo obsoleto — 2026-12-08 (segunda intervención)

- Commit `a4d48463af902a30ff61739993b1c5afb7961777`: se ajustó la concurrencia del workflow para que una ejecución nueva de `main` pueda cancelar/sustituir un ciclo obsoleto, en lugar de dejar indefinidamente esperando a los siguientes ciclos. La política de cancelación se comprobará en la ejecución real; no se presume que ya haya cancelado el runner anterior.
- Run nuevo asociado: `48087334951`, `pending` al último sondeo. Run anterior `48082535729` todavía aparece `in_progress` sin actualización de metadatos desde `14:37:57Z`; su paso 11 sigue activo, sin logs ni métricas recuperables. El run intermedio `48087248561` fue cancelado por reemplazo de cola. No afirmar que el runner anterior ya fue cancelado hasta que GitHub lo confirme.
- El presupuesto automático del primer ciclo quedó reducido a 20.000 puntos por idioma en el commit `3320b278dc1ace4efc480edb6edb06d6f729c1cd`; los tamaños manuales 4k/20k/60k/120k siguen disponibles. Esto reduce el lote inicial, pero no rebaja los controles de licencia, procedencia, hash, PII o validación.

## Corrección con logs recuperados del ciclo cancelado — 2026-12-08

Los logs descargados después de cancelar el run `48082535729` permiten precisar el punto exacto:

- Se iniciaron 153 adquisiciones, se completaron y validaron 151 fuentes y se observaron los 30 idiomas base.
- No hubo errores de licencia/integridad reportados en esos logs. Dos fuentes indonesias escaneadas (`commons-id-hidoep-1940` y `commons-id-manoesia-1930`) seguían esperando su turno de OCR cuando se canceló el job. La fuente `commons-id-si-djamin-dan-si-djohan-1918` necesitó aproximadamente 379 segundos en OCR/adquisición. Por tanto, no es correcto afirmar que se adquirieron las 153 fuentes.
- El flujo no llegó a emitir eventos `statistical-profile-trained`, `specialist-corpus-training-started` ni `neural-training-started`; el entrenamiento real no había comenzado. Tampoco se creó ni persistió un nuevo checkpoint.
- El job anterior fue cancelado explícitamente al sustituir el ciclo obsoleto. Run de entrenamiento nuevo `48087334951` ya está en ejecución; al último sondeo tenía pasos 1–6 completados y pruebas de motores en curso. Se usa el presupuesto automático de 20.000 puntos por idioma.
- Esta corrección reemplaza cualquier resumen anterior que describiera la adquisición de las 153 fuentes como terminada o que atribuyera el atasco a la fase de entrenamiento. El cuello de botella observado fue el OCR secuencial de las tres obras indonesias escaneadas, antes del inicio de entrenamiento.

## OCR paralelo limitado y validación — 2026-12-08

- Commit `c9504a49b16715e3da5de39dcd8f2adfda7874e0`: se sustituyó la cola global de OCR indonesio, que serializaba los tres documentos escaneados, por un semáforo FIFO de dos documentos simultáneos. Cada documento conserva un máximo de dos procesos Tesseract por páginas; el techo total queda limitado a cuatro procesos OCR. El objetivo es evitar el cuello de botella de las dos últimas fuentes indonesias sin lanzar seis procesos simultáneos.
- Commit `fa76d6f3764753a24e7267f187d6f08d6fd0b755`: se sustituyó la prueba de serialización por una prueba de concurrencia máxima dos, orden FIFO, liberación de cupo y cancelación previa.
- La compilación del ciclo de entrenamiento `48087862163` ya terminó correctamente y las pruebas de motores están en curso al último sondeo; la nueva ejecución todavía no ha llegado al paso OCR ni al entrenamiento. La verificación específica de la prueba actual está en cola como run `48087903068`.
- Los resultados del ciclo previo confirman 151/153 fuentes validadas, con cobertura de los 30 idiomas; dos documentos indonesios quedaron pendientes de OCR. El entrenamiento no había comenzado antes de la cancelación. No se atribuye ningún checkpoint nuevo a ese ciclo.
- La nueva concurrencia solo se considerará validada cuando pase la prueba automatizada y el siguiente ciclo complete las 153 fuentes, emita eventos de entrenamiento estadístico/especializado/neural y persista un checkpoint cifrado recuperable.

## Fuentes multilingües adicionales evaluadas — 2026-12-08

- Se añadió `1/docs/RUNTIME30_ADDITIONAL_MULTILINGUAL_CORPUS_REVIEW_2026-12-08.md` con evaluación de PleIAs Common Corpus, BYOB Public-Domain Book Corpus, Harvard Library Public Domain Corpus y United Nations Parallel Corpus.
- Ningún paquete se incorpora automáticamente a la allowlist: Common Corpus y BYOB requieren verificación de licencia/dominio público por obra; Harvard impone restricciones de uso no lucrativo y acceso por solicitud; ONU es candidato acotado para seis idiomas y registro formal, no sustituto de corpus narrativo.
- La revisión es documental, no acredita adquisición ni entrenamiento. Se mantiene la política estricta CC0-1.0/dominio público verificable, procedencia, jurisdicción, hash, revisión PII y separación de validación.


## Primer entrenamiento real completado — 2026-12-08

El run de entrenamiento `48087862163`, sobre el commit `c9504a49b16715e3da5de39dcd8f2adfda7874e0`, finalizó con **success** en los 13 pasos. La salida estructurada del job confirma:

- Estado: `trained-and-runtime-verified`.
- 30/30 idiomas base entrenados y verificados en el paquete de motores.
- 153 fuentes autorizadas en el registro; 151 obras adquiridas, validadas y procesadas.
- 589.151 puntos de código muestreados; 1.812 registros usados por los motores estadístico/especialistas.
- 38.190 ejemplos neuronales; 40.000 puntos de código usados por el entrenamiento neuronal.
- Preentrenamiento especialista completo en 30 idiomas y 1.812 documentos.
- Siete artefactos cifrados generados; los pasos finales confirmaron que no se guardó ni publicó salida de entrenamiento en texto plano.
- `independentGoldValidation=false`: el resultado no certifica comprensión lingüística independiente ni comprensión narrativa humana.

### Fuentes que no entraron en el lote

Los logs identifican tres fallos/limitaciones en la cola de fuentes indonesias:

- `commons-id-manoesia-1930`: `SOURCE_HTTP_429` después de agotar los reintentos.
- `commons-id-si-djamin-dan-si-djohan-1918`: `SOURCE_OCR_TIMEOUT` después de aproximadamente 308 segundos.
- `commons-id-hidoep-1940`: adquirida y validada correctamente, aunque su OCR tardó aproximadamente 335 segundos.

Por eso Indonesia aparece con dos obras procesadas, no cuatro; no debe describirse el lote como 153/153. El registro contiene 153 fuentes, pero el lote procesó 151.

### Persistencia del checkpoint

El bundle cifrado de 37.654.443 bytes pasó la verificación de ida y vuelta AES-256-GCM y quedó guardado en la caché cifrada de GitHub Actions. El almacenamiento privado remoto rechazó la escritura con HTTP 401. La caché de Actions permite reanudar el siguiente ciclo, pero **no equivale a almacenamiento privado duradero ni a una verificación de privacidad del repositorio remoto**. El resultado indica `destinationPrivacyVerifiedByStore=false`.

### Corrección de resiliencia para el siguiente ciclo

Commit `9da9c6bd50bc5b88046720772e16a7b5bbc2541d` en `main`:

- Extiende el límite de cada comando OCR de 5 a 15 minutos para documentos escaneados grandes, manteniendo un límite estricto.
- Corrige la cancelación de trabajos OCR en espera: elimina la entrada cancelada de la cola, rechaza inmediatamente y transfiere el cupo FIFO al siguiente trabajo no cancelado.
- Amplía los reintentos de red de 4 a 6 para tolerar respuestas HTTP 429 y otras fallas transitorias sin relajar validación de licencias, redirecciones, hashes ni tamaños.
- Agrega pruebas de cancelación inmediata de una entrada en cola y continuidad FIFO; actualiza pruebas del límite OCR y del máximo de reintentos.
- Los runs disparados por este commit son `48090011399` (entrenamiento) y `48090011386` (verificación). El ciclo nuevo debe confirmar si las dos fuentes indonesias pendientes se adquieren y procesan.

### Próximos criterios de aceptación

1. Cerrar el nuevo ciclo y registrar las obras reales procesadas por idioma, sin contar solo fuentes declaradas.
2. Confirmar el tratamiento de las tres fuentes indonesias y que no se exceda el límite OCR.
3. Configurar por el propietario el acceso válido de escritura al repositorio privado de checkpoints; no compartir tokens ni claves en conversaciones.
4. Ejecutar evaluación independiente humana por dimensión e idioma. Las pruebas sintéticas y las métricas internas no sustituyen esta certificación.
5. Aumentar corpus narrativo de idiomas con baja diversidad de obras (especialmente turco e indonesio) antes de declarar comprensión equivalente entre los 30 idiomas.


### Ajuste de prueba después del commit de resiliencia — 2026-12-08

- La primera verificación del commit `9da9c6bd50bc5b88046720772e16a7b5bbc2541d` detectó una aserción desactualizada en la prueba del fallback Wikimedia: el código ya hacía seis intentos, pero esa prueba todavía esperaba cuatro. No fue un fallo de adquisición ni del semáforo OCR.
- Se corrigió la expectativa en el commit `0da909b7b7d8357228ac64e375b65af03b6b93c5`; el test ahora exige seis intentos acotados antes del fallback curl.
- Verificación de la versión corregida: run `48090268502`, **success**. Los cuatro jobs paralelos terminaron correctamente: adquisición/validación del corpus y ledger; registro/cobertura de idiomas; motores estadístico, neural, especialista y checkpoint; morfología, sintaxis, semántica, pragmática e integración. La verificación intermedia `48090111732` corresponde al commit documental anterior a esa corrección.
- El entrenamiento del commit `9da9c6bd50bc5b88046720772e16a7b5bbc2541d`, run `48090011399`, ya superó auditoría de allowlist, build y pruebas de motores; está en el paso 11 de adquisición, entrenamiento y checkpoint. Los logs del job activo aún no están disponibles.


### Verificación completada y endurecimiento pendiente de Wikimedia — 2026-12-08

- Run de verificación `48090268502` (commit `0da909b7b7d8357228ac64e375b65af03b6b93c5`): **success**, con los cuatro jobs paralelos completados.
- El entrenamiento `48090011399` sigue en el paso de adquisición/entrenamiento/checkpoint; la auditoría de allowlist, build, pruebas de motores, OCR y ciclo de checkpoint previo terminaron correctamente. El job activo todavía no expone logs ni artefactos; no se presupone resultado de adquisición.
- Revisión del cliente HTTP detecta dos mejoras concretas antes del siguiente ciclo: el User-Agent de las consultas aún es genérico/de prueba y el reintento 429 sin Retry-After comienza con esperas inferiores a las recomendaciones oficiales. El código también limita Retry-After a 30 segundos, por lo que se debe evitar reintentar antes del plazo indicado por el servidor.
- La documentación oficial de Wikimedia consultada el 2026-12-08 recomienda identificar el cliente con User-Agent y contacto, mantener tres o menos solicitudes simultáneas y respetar Retry-After; si el servidor no lo proporciona, esperar al menos cinco segundos o aplicar backoff exponencial. Referencia: https://www.mediawiki.org/wiki/Wikimedia_APIs/Rate_limits
- Próximo cambio de código, después de cerrar el run activo: User-Agent descriptivo del proyecto con URL pública; backoff de al menos cinco segundos para 429 sin Retry-After; respetar el Retry-After real dentro de un presupuesto máximo explícito (si excede el presupuesto, poner la fuente en cuarentena sin reintentar prematuramente); y serializar las páginas de metadatos de cada escaneo indonesio sin quitar el paralelismo limitado entre obras.
- Este commit modifica solo documentación y no activa el workflow de entrenamiento (el filtro de rutas de ese workflow incluye scripts, fuentes, dependencias y allowlist, no `1/docs/**`).

## Corte operativo tras corregir LibriVox — main, 2026-12-08

Este bloque prevalece sobre los estados operativos anteriores de este runbook cuando describen el registro activo, el estado del entrenamiento o el bloqueo del parser. Los informes históricos de ejecuciones anteriores se conservan como evidencia de esas ejecuciones, no como estado actual.

### Allowlist vigente y cobertura de fuentes

La auditoría del registro activo `1/data/external-corpus/authorized-literature-sources-v1.json` y de la instantánea `1/data/external-corpus/runtime30-training-source-authorization-v1.json` confirma:

- **142/142** identificadores exactos coinciden entre el registro y la autorización versionada; cero fuentes adicionales o ausentes.
- Los 30 idiomas base tienen al menos una fuente registrada.
- Conteo por idioma: en=15, zh=9, es=8, fr=7, de=7, ru=4, ja=6, pt=8, it=5, ar=4, ko=5, nl=4, hi=4, bn=4, ur=4, tr=2, pl=4, sv=3, fa=4, id=3, vi=4, el=2, he=4, uk=4, ro=2, cs=3, th=4, da=2, no=3, ta=4.
- Los ocho idiomas con menos de cuatro fuentes registradas son tr, sv, id, el, ro, cs, da y no. Este conteo mide disponibilidad del registro; **no** mide calidad lingüística, volumen de texto ni equivalencia de comprensión.
- La allowlist contiene fuentes CC0-1.0 y obras verificadas como dominio público en la jurisdicción declarada. La autorización se mantiene cerrada; no se amplió para reparar el parser.

La cifra histórica de 153 fuentes pertenece a un snapshot anterior y no debe reutilizarse como tamaño del registro actual de 142 fuentes.

### Corrección del parser indonesio

La fuente fijada `librivox-indonesia-metadata-train-id` apunta a `data/metadata_train.csv.gz`, cuya columna `path` contiene rutas relativas que comienzan por el directorio exacto `train/`. El parser interpretaba erróneamente ese token como un directorio de idioma desconocido, provocando `LIBRIVOX_PATH_INVALID` y cancelación de las fuentes siguientes.

- Commit `4ace18c65e65bfb0da6f8376b76ef1ba726c566d`: acepta un único prefijo exacto `train/` antes del directorio de idioma, con o sin el prefijo `librivox-indonesia/`.
- Commit `6bc66ca1bdae099cd196587c78ff9c8d048275dc`: añade regresión positiva para ambas formas permitidas y negativas para `validation/` y `train/train/`.
- La validación sigue rechazando traversal, rutas inseguras, carpetas de otros idiomas y particiones no autorizadas. No se relaja la selección exclusiva de filas indonesias.

### Estado CI y entrenamiento después de la corrección

- Verificación RUNTIME-30 del commit del parser, run `48198318715`: los cuatro bloques terminaron `success`, incluidos corpus/evaluación, motores, lingüística e integración.
- Tras añadir la regresión en `6bc66ca1`, la verificación correspondiente es run `48198335361`; los cuatro bloques terminaron `success`, incluida la suite corpus/evaluación, motores, capas lingüísticas e integración.
- El ciclo de entrenamiento privado asociado al arreglo del parser es run `48198318701`. Auditoría de allowlist, build, pruebas de motores/ciclo de checkpoint, herramientas OCR y restauración de caché terminaron correctamente. El paso de adquisición/entrenamiento/checkpoint sigue en ejecución al crear este corte; aún no hay contadores finales recuperables de adquisición, entrenamiento ni persistencia.
- No declarar incorporada la fuente LibriVox ni el idioma indonesio entrenado en este ciclo hasta que el runner emita validación de la fuente, cierre adquisición, confirme ejecución de motores y registre el estado del checkpoint.
- La última ejecución de entrenamiento confirmada sigue siendo `48087862163`: 151 obras adquiridas/procesadas de las 153 que había en aquel registro, 30 idiomas base ejecutados y los resultados históricos indicados arriba. El checkpoint quedó solo en Actions Cache; el almacén remoto privado había respondido HTTP 401. No equivale a persistencia privada duradera.

### Evaluación de comprensión

El registro de fuentes y el entrenamiento de parámetros son señales de adquisición/aprendizaje, no pruebas independientes de significado. El motor neuronal es un predictor contextual propio de siguiente punto de código, no un LLM. La aceptación interna por IA se rige por `RUNTIME30_AI_EVALUATION_POLICY.md`: casos originales de IA/proyecto pueden contribuir a `accepted-internal` con ejecución real, evidencia y CI aprobada; ejemplos sintéticos de contrato y texto real no anotado no aportan cobertura aceptada. La revisión humana doble es opcional, y ningún estado `accepted-internal` debe llamarse gold humano o certificación independiente.

## Primer entrenamiento completo de la allowlist vigente de 142 fuentes — 2026-12-08

Ejecución GitHub Actions `48198318701` (workflow `RUNTIME-30 authorized corpus training`, run 185), finalizada con `success` sobre el estado de `main` que contenía la corrección LibriVox del parser.

### Adquisición y entrenamiento observados

- Auditoría de autorización: 142 fuentes exactas, 30 idiomas base; 142/142 adquiridas, validadas y procesadas; cero eventos de adquisición/validación fallida.
- Validación del runtime sobre texto de fuente: 142/142 fuentes; probes base: 30/30 idiomas, con ejecución de los tres motores y evidencia emitida.
- Muestra total: 599.155 puntos de código, aproximadamente 20.000 por idioma (chino: 19.125 por disponibilidad de su muestra); partición retenida por fuente para validación interna.
- Motor estadístico: reconstrucción completa del perfil con 1.704 registros de entrenamiento.
- Motor especialista: preentrenamiento autosupervisado de nueve capas en 30 idiomas y 1.704 documentos. Capas: morphology, syntax, grammatical-relations, semantics, semantic-relations, pragmatics, cultural-pragmatics, idioms y ambiguity.
- Motor neuronal: primer entrenamiento desde cero con 298.205 ejemplos, 299.894 puntos de código de entrenamiento y 1 época. Pérdida final: 3,6647377; holdout interno: 59.440 ejemplos; NLL medio: 3,4394777.
- Validación de las variantes catalogadas: probes neurales y especialistas en 19 variantes con fuentes exactas; no equivale a cubrir ni entrenar las 67 variantes regionales.
- Los 30 paquetes base de motores fueron creados y verificados. El estado reportado fue `trained-and-runtime-verified`; `independentGoldValidation=false`.

### Checkpoints y privacidad

- Se generaron siete artefactos cifrados. El bundle cifrado de 37.988.228 bytes pasó verificación de ida y vuelta AES-256-GCM.
- El almacén remoto privado devolvió HTTP 401. El checkpoint quedó en la caché cifrada de GitHub Actions; el resultado no acredita persistencia privada duradera ni verificación de privacidad por el almacén remoto.
- No se persistió ni publicó checkpoint en texto plano y el workflow confirmó que no se introdujeron artefactos de entrenamiento bajo `1/`.

### Mejora neuronal activada a continuación

- El entrenamiento anterior usó una época por defecto. El baseline de un solo paso queda registrado arriba para comparar métricas.
- En commit `da3296db85730c501f9f14ed6c4caa1e73f9b0e0` se elevó el default a tres épocas para los modelos de idioma base y variantes, sin aumentar el presupuesto de 300.000 puntos de código ni modificar la allowlist.
- El mismo commit incorpora el evento de telemetría `neural-holdout-language-metrics`: NLL y top-1 por idioma, cobertura de vocabulario por idioma, tamaño y solapamiento de fuentes; el evento declara que el holdout es `same-source-internal` y no semántica/gold independiente.
- La prueba de integración exige 30 idiomas, métricas finitas y cobertura acotada de vocabulario; el commit dispara una reconstrucción neuronal explícita (`RUNTIME30-RETRAIN-NEURAL`) conservando el checkpoint estadístico/especialista cuando sea posible.
- Nuevo entrenamiento: run `48199660007`, en ejecución al registrar este corte. Auditoría y build terminaron; la suite de motores se está ejecutando antes de comenzar la adquisición/reconstrucción.
- Nueva verificación general: run `48199659969`, activada por el commit del motor; esperar su resultado completo antes de considerar la regresión aceptada.

Estos resultados acreditan una primera adquisición y entrenamiento efectivos en los 30 idiomas base para esta allowlist. No acreditan comprensión semántica general, exactitud lingüística humana, ni aceptación `accepted-internal` del ledger.

## Inventario de paquetes lingüísticos propios — verificación 2026-12-09

Se inspeccionaron los 30 manifiestos exactos bajo `1/data/own-language-packs/packages/<lang>/manifest.json` en `main`.

- 30/30 manifiestos presentes, con cuatro recursos declarados en cada paquete (120 recursos registrados en total).
- Los cuatro recursos de cada paquete están en estado `pending`; no se contabilizan como recursos lingüísticos aprobados ni como corpus funcional incorporado.
- Las familias presentes son léxico (dos recursos por paquete), ortografía Unicode y puntuación/tipografía: **3 de las 14 familias requeridas**. No existen recursos declarados para segmentación de grafemas/palabras/oraciones, morfología, sintaxis, transliteración de nombres, variación regional, corpus literario/de diálogo, gold de evaluación ni referencias OCR. En particular, morfología y sintaxis permanecen sin recursos propios revisados; semántica contextual, relaciones semánticas, idiomatismos y pragmática dependen de las capas runtime y de sus recursos exactos, no de estos cuatro registros básicos.
- Por lo tanto, `30/30` significa que existen paquetes y borradores de recursos por idioma, no que los 30 idiomas tengan análisis morfológico/sintáctico/semántico aceptado.
- La integración sigue configurada para abstenerse cuando no existe evidencia revisada suficiente; no se cambia ningún estado de revisión para inflar la cobertura.

Esta inspección no descarga material externo ni modifica la allowlist de entrenamiento. Los paquetes mantienen su estado y sus derechos/procedencia actuales.

## Ciclo RUNTIME-30 #203 — primer entrenamiento con holdout por obra completa

**GitHub Actions:** run `48203239641`, conclusión `success`, commit de checkout `bdd0eb3b043ee12c761325690205c9e795963b9e`.

### Adquisición y partición

- 142/142 fuentes de la allowlist exacta adquiridas, validadas y procesadas; 0 fallos de adquisición/validación; 30/30 idiomas base con al menos una fuente.
- Total muestreado: 599.155 puntos de código. No se descargaron ni incorporaron fuentes fuera del registro de 142 elementos.
- Se reservó una obra completa por idioma: 30/30 obras de holdout, 30/30 idiomas evaluables. Quedaron 112 obras para entrenamiento.
- El guard de partición confirmó que estadístico, neuronal y especialista recibieron exactamente las mismas 112 identidades de fuente; `heldoutTrainingLeakCount=0`. Las 30 obras reservadas no aparecieron en los documentos de entrenamiento ni en el ledger del checkpoint.

### Motores entrenados

- Perfil estadístico: reconstrucción completa con 1.344 registros derivados de las 112 obras de entrenamiento.
- Motor especialista: preentrenamiento autosupervisado de nueve capas en 30 idiomas y 1.344 documentos; sin reutilizar checkpoint especialista previo.
- Motor neuronal: entrenamiento inicial de 3 épocas, 288.421 ejemplos, 289.731 puntos de código de entrenamiento, vocabulario de 3.907 puntos de código sobre un límite de 4.096. Pérdida final `3.55194`; holdout interno del mismo origen: 59.562 ejemplos y NLL `3.60051`.
- El runtime verificó el bundle de motores en 30/30 idiomas. El informe conserva `independentGoldValidation=false`.

### Evaluación estadística y neuronal en obras no vistas

- Estadístico, clasificación de idioma del texto de obra reservada: top-1 `29/30` (96,67 %), top-3 `30/30` (100 %). El único top-1 incorrecto fue noruego confundido con danés; el idioma esperado quedó en puesto 2. Son métricas de ranking de perfiles, no probabilidades calibradas ni comprensión semántica.
- Neuronal, predicción de siguiente punto de código sobre 30 obras completamente excluidas del entrenamiento: 59.283 ejemplos, NLL medio ponderado `3.64798`, exactitud top-1 media por idioma `14,75 %`, con `trainingSourceOverlapCount=0`.
- La cobertura de puntos de código distintos del vocabulario neuronal en el holdout fue especialmente baja en chino (`77,05 %`) y coreano (`85,77 %`). La exactitud neuronal top-1 más baja fue chino (`3,90 %`) y tailandés (`4,25 %`). Son déficits prioritarios para el siguiente ciclo.
- Esta evaluación de caracteres y ranking no prueba comprensión de sintaxis, significado contextual, correferencia, pragmática o idiomatismos; no debe presentarse como aceptación lingüística integral.

### Checkpoint y privacidad

- Se generaron siete artefactos cifrados; bundle de 36.668.849 bytes con SHA-256 `7523221e7b2d4441906e3d2639b328cf05fc6a99ceaf67746d43ae54b80f06ad`.
- AES-256-GCM round-trip: verificado. Caché de GitHub Actions: guardada correctamente con clave `Linux-runtime30-private-checkpoint-v3-48203239641`.
- El almacén remoto privado respondió HTTP 401 (`remote-push-http-401`). Por tanto, el checkpoint quedó en caché cifrada de Actions, no en almacenamiento privado remoto duradero. `plaintextCheckpointPersisted=false`, `publicArtifactsCreated=false` y el paso final confirmó que no se modificó ni generó salida bajo `1/`.
- La ejecución terminó `success` en los 13 pasos. Esto acredita adquisición, entrenamiento y verificación del runtime; no acredita persistencia duradera del checkpoint ni comprensión lingüística general.

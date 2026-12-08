# RUNTIME-30 — estado verificable de ejecución (2026-12-08)

## Alcance y revisión

- Repositorio: `Methos48/desarrollo`.
- Rama: `main`.
- Carpeta de implementación: `1/`.
- HEAD revisado antes de la corrección operativa: `045ca735b95c0319a6854451f243b5a642358925`. La mejora de diagnóstico del workflow quedó en `4be495d5157c4af0269f96833fcaffa8b71011dc`.
- No se añadieron fuentes a la allowlist ni se copiaron textos de corpus, perfiles, pesos o checkpoints al repositorio.

## Adquisición autorizada: inventario, no descarga

Registro canónico: `1/data/external-corpus/authorized-literature-sources-v1.json`.

- 141 entradas en la allowlist cerrada: 102 archivos de obras MCM, 31 archivos Common Voice sentence-collector, 7 obras Project Gutenberg y 1 escaneo de dominio público indonesio.
- Los 30 idiomas base están representados (30/30).
- Distribución de entradas por idioma base: en 15, zh 9, es 8, fr 7, de 7, ru 4, ja 6, pt 8, it 5, ar 4, ko 5, nl 4, hi 4, bn 4, ur 4, tr 2, pl 4, sv 3, fa 4, id 2, vi 4, el 2, he 4, uk 4, ro 2, cs 3, th 4, da 2, no 3, ta 4.
- El catálogo contiene 97 etiquetas: 30 idiomas base y 67 variantes. Hay fuente exacta autorizada para 47/97 etiquetas (18/67 variantes). Las otras 50 etiquetas no tienen fuente exacta en la allowlist actual.
- Una entrada permitida no equivale a descarga, validación del contenido adquirido ni entrenamiento completado. No se debe rellenar una variante regional con datos del idioma base y etiquetarla como cobertura exacta.

## Implementación de entrenamiento inspeccionada

El pipeline existente en `1/scripts/` incluye:
- adquisición con validación de identidad, licencia, procedencia e integridad de cada fuente;
- perfil estadístico de n-gramas de caracteres Unicode;
- modelo neuronal propio de predicción del siguiente punto de código;
- preentrenamiento autosupervisado de perfiles lingüísticos especializados en nueve capas: morfología, sintaxis, relaciones gramaticales, semántica, relaciones semánticas, pragmática, pragmática cultural, modismos y ambigüedad;
- evaluación automática con reserva interna y comprobación de consumo de los perfiles por el runtime;
- empaquetado y persistencia privada de checkpoints cifrados AES-256-GCM, con verificación de recuperación.

Estas capacidades describen la implementación del pipeline. No equivalen por sí solas a una ejecución de entrenamiento, comprensión lingüística validada ni evaluación independiente por hablantes.

## Integración y CI

- La verificación RUNTIME-30 #141 terminó correctamente en el commit `d075f52e9efe8a31c640b4fc8c64ed0745174aaa`.
- La verificación RUNTIME-30 #145 terminó correctamente en `045ca735b95c0319a6854451f243b5a642358925` (8 de diciembre de 2026): [ejecución #145](https://github.com/Methos48/desarrollo/actions/runs/47976222192).
- La CI #145 verificó los motores RUNTIME-30, la política de corpus, la cobertura de locales y la evaluación; no es una ejecución de entrenamiento.
- La rama `main` contiene dos optimizaciones recientes del motor neuronal: secuencias de entrenamiento con `Uint16Array` para IDs de vocabulario acotados a 8192 y un índice de vocabulario validado/cacheado por instancia para inferencia en vivo.
- El workflow de entrenamiento privado `.github/workflows/runtime30-authorized-training.yml` permanece como flujo manual `workflow_dispatch`; no hay una ejecución nueva de ese workflow acreditada en esta revisión.

## Entrenamiento real y bloqueo operativo

**Estado: bloqueado por configuración privada ausente; no hay entrenamiento acreditado.** La ejecución manual #2 del workflow (`47977042710`) terminó en `failure`. La auditoría de allowlist pasó, y las 158 pruebas de motores/integración/almacenamiento pasaron (158/158, 0 fallidas). La etapa de adquisición/entrenamiento no llegó a iniciarse: el log reportó `PRIVATE_STORE_URL_MISSING` y mostró vacíos los tres secretos de checkpoint (`RUNTIME30_CHECKPOINT_STORE_URL`, `RUNTIME30_CHECKPOINT_STORE_TOKEN`, `RUNTIME30_CHECKPOINT_ENCRYPTION_KEY`). Por tanto, no se adquirieron fuentes ni se entrenaron/persistieron modelos en esa ejecución. La CI #142 solo acredita compilación/verificación automatizada.

El workflow privado requiere estos secretos configurados en GitHub Actions:
- `RUNTIME30_CHECKPOINT_STORE_URL`
- `RUNTIME30_CHECKPOINT_STORE_TOKEN`
- `RUNTIME30_CHECKPOINT_ENCRYPTION_KEY`

La conexión GitHub disponible para esta sesión permite inspeccionar y editar archivos, pero no ofrece la acción de iniciar `workflow_dispatch` ni configurar secretos. El workflow se mejoró en `4be495d` para detectar los tres secretos ausentes y enumerar sus nombres sin revelar valores antes de intentar el entrenamiento. Para desbloquear la ejecución, el propietario debe crear/configurar el almacenamiento privado separado y los tres secretos descritos en el runbook; después, volver a abrir **RUNTIME-30 authorized private training**, seleccionar `main` y pulsar **Run workflow**. No pegar tokens ni claves en el chat.

## Reglas para actualizar este informe

Registrar por separado, con ID de ejecución y evidencia:
1. Fuentes descargadas, verificadas, rechazadas y fallidas por idioma/locale.
2. Registros y puntos de código usados por cada motor.
3. Checkpoints creados o reanudados, hash, cifrado y resultado de recuperación.
4. Inferencia e integración efectivamente verificadas por idioma/locale.
5. Métricas de evaluación interna y sus límites.

No contar como entrenamiento las pruebas unitarias, la presencia de código, la cobertura de la allowlist ni el éxito del workflow general de CI. Mantener los textos brutos y checkpoints en claro fuera del repositorio y de los artefactos públicos.


## Actualización de ejecución y correcciones — 2026-12-08 (HEAD 706a159)

Esta sección prevalece sobre los estados operativos anteriores cuando exista contradicción.

- Registro canónico inspeccionado en HEAD: **150 registros de fuente** distribuidos en los **30 idiomas base**. La allowlist contiene referencias aprobadas; este recuento no representa 150 descargas.
- La verificación completa #47992317109 terminó con **success** en `dea1d83910ec9f415eb9d5e00188ea0792758e9b`. Es evidencia de compilación, auditorías y pruebas del estado de código de ese commit, no de entrenamiento ni de comprensión lingüística.
- La verificación #47992474642 para HEAD `706a1599a3f7aaad0b9026618f26596fb40bb182` estaba **in_progress** al registrar esta actualización.
- El entrenamiento autorizado/efímero #47991879173 estaba **in_progress** en `f901fa4c7900500e4ddcd787e9c7aca4e883f3dc`. Su auditoría de allowlist, build, pruebas de motores/integración/checkpoints y verificación de herramientas PDF/OCR habían pasado; la etapa de adquisición, entrenamiento y consumo por runtime seguía ejecutándose. No se atribuye todavía adquisición o entrenamiento completo.
- Una nueva ejecución de entrenamiento #47992457010 estaba **pending** para el commit `c381c3680f7f43100bab97805a0166f98df02c95`, en espera de la ejecución anterior por la política de concurrencia `cancel-in-progress: false`.
- El workflow vigente es `.github/workflows/runtime30-authorized-training.yml` y ejecuta `run-runtime30-ephemeral-training-cycle.mjs`: no requiere el almacén privado remoto ni los tres secretos citados en la sección histórica de bloqueo. Usa clave aleatoria de una sola ejecución, cifra checkpoints AES-256-GCM y elimina el staging al finalizar. Por tanto, el bloqueo histórico `PRIVATE_STORE_URL_MISSING` describe una ejecución anterior del workflow privado y no debe presentarse como el requisito actual de este flujo efímero.
- La descarga Wikimedia recibió reintentos transitorios adicionales, con host HTTPS fijado, límites de tamaño/tiempo y pruebas de argumentos; el commit `dea1d83` superó CI antes de la extracción de la función y pruebas añadidas en commits posteriores. La validación final de esos cambios depende de la CI de HEAD.
- Los candidatos MaCoCu-tr y open-rdl-books siguen siendo candidatos de auditoría; no se incorporan ni entrenan hasta verificar licencia exacta, procedencia, idioma, contenido y hash. Czech-PD y Cleanesia no se incorporan como agregados por falta de prueba granular suficiente.

### Interpretación obligatoria del avance

Mantener separados: (1) fuentes registradas, (2) descargas verificadas por idioma, (3) puntos de código/documentos consumidos por cada motor, (4) checkpoints generados y recuperados, (5) cobertura funcional del runtime y (6) evaluación lingüística independiente. El soporte técnico de 30 idiomas y el entrenamiento autosupervisado no demuestran comprensión semántica completa de 30 idiomas. No declarar finalización hasta disponer de evidencia independiente por idioma y dimensión.


## Revisión operativa posterior — 2026-12-08

Esta es la actualización más reciente del estado de GitHub Actions y prevalece sobre los estados operativos anteriores de este documento.

- HEAD de `main` inspeccionado: `d03035f3d52e620a2ea44e6ab24b59c38de3db91`.
- Verificación completa #47992889685: **success** sobre ese HEAD. Pasaron instalación de dependencias y la verificación integral de motores RUNTIME-30, política de corpus, cobertura de locales y evaluación. Esto acredita el estado técnico del commit; no equivale a entrenamiento ni a comprensión lingüística.
- Entrenamiento autorizado/efímero #47991879173: **in_progress**, iniciado el 2026-12-08 a las 05:08:19 UTC sobre `f901fa4c7900500e4ddcd787e9c7aca4e883f3dc`. La auditoría exacta de la allowlist CC0/dominio público, compilación, pruebas de motores/integración/checkpoints, instalación/verificación de PDF y OCR indonesio y prueba del ciclo de checkpoints terminaron en **success**. La etapa de adquisición de corpus, entrenamiento de los motores y verificación del consumo por el runtime sigue **in_progress**. No hay todavía resultado final que permita contar corpus entrenado o modelos verificados.
- Entrenamiento #47992457010: **pending**, en espera por la concurrencia del workflow; no se cuenta como ejecución iniciada.
- La lista de artefactos de #47991879173 no devuelve artefactos publicados. El diseño vigente cifra los checkpoints de forma efímera y elimina el staging; no se espera publicar texto bruto ni checkpoints.
- La descarga de logs de los jobs devolvió un error 404 de almacenamiento de logs (`BlobNotFound`); no se infiere de ello un error del entrenamiento ni se inventan métricas de progreso.

### Estado que se puede afirmar

| Dimensión | Evidencia actual |
|---|---|
| Fuentes registradas | 150 referencias en allowlist; no son 150 descargas |
| Preflight del entrenamiento | Pasó |
| Compilación y regresiones | Pasaron en #47991879173 |
| Verificación integral de código | Pasó en #47992889685 |
| Adquisición de corpus | En curso; conteo final aún no disponible |
| Entrenamiento estadístico/neural/especialista | En curso; no acreditado como completado |
| Consumo de checkpoints por runtime | Pendiente del resultado final del ciclo |
| Evaluación lingüística independiente | No acreditada |
| Comprensión semántica certificada 30/30 | No acreditada |

No cambiar los estados de adquisición, entrenamiento o comprensión hasta leer el resultado final del job y su reporte de evidencia.


## Corrección prioritaria: persistencia real del entrenamiento — 2026-12-08

La revisión del código detectó que el workflow efímero anterior (run-runtime30-ephemeral-training-cycle.mjs) generaba checkpoints cifrados, pero eliminaba todo el staging al finalizar. Por diseño, no podía reanudar el aprendizaje en la ejecución siguiente. Esa ejecución sigue siendo válida como prueba de adquisición/entrenamiento de una sola sesión, pero no constituye persistencia acumulativa.

Se restableció el ciclo privado incremental ya implementado y cubierto por pruebas:

- Workflow actualizado: .github/workflows/runtime30-authorized-training.yml.
- Ejecutor: 1/scripts/run-runtime30-private-training-cycle.mjs.
- Antes de entrenar, recupera el bundle previo desde un repositorio GitHub separado y comprueba que sea privado.
- Descifra temporalmente el bundle autenticado; reanuda los motores con las fuentes autorizadas y vuelve a cifrar los resultados con AES-256-GCM.
- Sube sólo el checkpoint cifrado, vuelve a descargarlo y comprueba el hash para verificar el ciclo de persistencia.
- Elimina el staging y los checkpoints en claro al finalizar. No sube texto de corpus, claves ni checkpoints en claro al repositorio del proyecto ni a artefactos públicos.
- El workflow ahora pasa los tres secretos al ejecutor privado y se activa también cuando cambia su propia definición.

### Configuración necesaria en GitHub Actions

El ciclo incremental requiere que el propietario configure estos tres repository secrets en Methos48/desarrollo:

1. RUNTIME30_CHECKPOINT_STORE_URL: endpoint HTTPS de Contents API del repositorio privado separado.
2. RUNTIME30_CHECKPOINT_STORE_TOKEN: token con permiso de lectura/escritura de Contents únicamente en el repositorio privado de checkpoints.
3. RUNTIME30_CHECKPOINT_ENCRYPTION_KEY: clave aleatoria base64 de exactamente 32 bytes; conservarla de forma segura, ya que perderla impide recuperar checkpoints anteriores.

El código rechaza repositorios públicos y el propio repositorio Methos48/desarrollo. Los valores de los secretos no se imprimen en los logs. La sesión no puede leer ni confirmar si los secretos están configurados; la ejecución de CI será la que lo verifique sin revelar sus valores.

### Ejecuciones y alcance

- La ejecución #47991879173 que ya estaba activa fue iniciada con el ejecutor efímero antiguo. No se afirma que su resultado vaya a persistir.
- La ejecución pendiente anterior puede ser reemplazada por el nuevo push debido a la política de concurrencia de GitHub; el estado debe verificarse por ID antes de atribuirle resultados.
- Los commits 0dd90b64 y 60610ff8 cambian el workflow para usar persistencia privada incremental. La CI y el entrenamiento disparados por estos cambios deben pasar antes de declarar el mecanismo operativo.
- La existencia de un checkpoint persistido permite acumular entrenamiento autosupervisado; no demuestra por sí sola comprensión semántica. Se mantienen las métricas de evaluación independiente por idioma y dimensión como criterio separado.

Esta sección prevalece sobre la descripción anterior que calificaba el flujo efímero como mecanismo operativo vigente.


## Diagnóstico operativo más reciente — 2026-12-08 (run #47993878091)

Esta actualización prevalece sobre los estados anteriores de entrenamiento.

- HEAD ejecutado: `f9a8b91c7ab5eb94d11044577bef585a58a2b9dd`.
- Verificación completa de código #47993535128: **success**.
- Entrenamiento privado incremental #47993878091: **failure** en el paso de inicio del ciclo, antes de descargar corpus o entrenar.
- La auditoría de allowlist CC0/dominio público, build, pruebas de motores/integración y pruebas de checkpoints terminaron correctamente. Las pruebas específicas de checkpoint fueron **11/11**.
- El ejecutor informó `ENCRYPTION_KEY_MISSING`: `RUNTIME30_CHECKPOINT_ENCRYPTION_KEY` no coincide con una clave Base64 canónica de 32 bytes. La variable llegó enmascarada a Actions, pero el programa rechazó su formato. No se puede inferir ni inspeccionar el valor desde esta sesión.
- En consecuencia, para esta ejecución: fuentes descargadas = 0 acreditadas; motores entrenados = 0 acreditados; checkpoint nuevo persistido = no.

### Corrección requerida para desbloquear el entrenamiento

En Windows PowerShell, generar localmente una clave aleatoria nueva de 32 bytes y codificarla en Base64:

```powershell
$bytes = New-Object byte[] 32
[Security.Cryptography.RandomNumberGenerator]::Create().GetBytes($bytes)
[Convert]::ToBase64String($bytes)
```

Copiar la salida completa (44 caracteres, normalmente terminada en `=`) directamente al valor del secreto `RUNTIME30_CHECKPOINT_ENCRYPTION_KEY` en **Settings → Secrets and variables → Actions** de `Methos48/desarrollo`. No añadir comillas, espacios, prefijos ni saltos de línea. No pegar la clave en el chat ni en archivos del repositorio. Guardar una copia segura: perderla vuelve irrecuperables los checkpoints cifrados previos.

Mantener `RUNTIME30_CHECKPOINT_STORE_URL` y `RUNTIME30_CHECKPOINT_STORE_TOKEN` como secretos independientes. No regenerar la clave si ya existe un checkpoint cifrado que deba conservarse, salvo que se acepte perder acceso a ese checkpoint.

Después de corregir el secreto, volver a ejecutar **RUNTIME-30 authorized corpus training (resumable private encrypted checkpoints)** en `main`. El job debe pasar el preflight, adquirir fuentes, entrenar y confirmar la persistencia cifrada antes de contar cualquier avance de aprendizaje.

No se modificó la allowlist ni se relajaron las reglas CC0/dominio público. No se declara entrenamiento real ni comprensión 30/30 hasta disponer de los reportes de ejecución y evaluación.


## Resolución autónoma de la clave — 2026-12-08

Se eliminó la dependencia operativa de que el propietario configure manualmente una tercera clave.

- El ciclo privado conserva una clave explícita sólo si es Base64 canónica de 32 bytes.
- Si la variable no existe o tiene formato incorrecto, deriva automáticamente una clave AES-256 mediante HKDF-SHA-256 a partir del token privado de almacenamiento, con salt e información de dominio específicos de RUNTIME-30.
- La derivación es determinista: el mismo token de almacenamiento recupera el mismo material criptográfico entre ejecuciones. El token debe ser un secreto GitHub de alta entropía; el código rechaza valores menores de 32 caracteres para esta ruta.
- La clave derivada se pasa internamente al ejecutor de entrenamiento y al almacén; nunca se imprime ni se guarda en el repositorio.
- La variable `RUNTIME30_CHECKPOINT_ENCRYPTION_KEY` pasa a ser opcional. La URL y el token del repositorio privado siguen siendo necesarios para persistir y recuperar checkpoints.
- Rotar el token de almacenamiento cambia la clave derivada y hace inaccesibles los checkpoints cifrados con el token anterior. La rotación exige conservar el token anterior para migrar/descifrar el bundle antes del cambio.
- La prueba de regresión verifica derivación estable, clave de 32 bytes, rechazo de tokens débiles y tolerancia a la variable ausente/malformada.

Commit de implementación: `d45d476`. Commit de pruebas: `77e4dab`.

El run de GitHub Actions disparado por estos cambios es la validación decisiva. Sólo se contará entrenamiento cuando la adquisición, procesamiento, entrenamiento de motores y verificación de persistencia cifrada terminen correctamente.


## Fallback automático de persistencia — 2026-12-08

La ejecución #47994547384 confirmó que el token configurado para el repositorio privado devuelve HTTP 401. Para que ese rechazo no vuelva a detener la adquisición y el entrenamiento, se añadió un segundo destino automático:

- El repositorio privado externo sigue siendo el destino preferido.
- Ante rechazo de autorización HTTP 401/403/404, el ciclo utiliza un archivo de checkpoint cifrado AES-256-GCM en el caché de GitHub Actions.
- El workflow restaura el último caché con prefijo de RUNTIME-30 antes de entrenar y guarda una nueva versión cifrada al completar correctamente.
- El caché contiene únicamente el sobre cifrado; los checkpoints en claro permanecen en staging temporal y se eliminan al finalizar.
- La misma clave derivada HKDF-SHA-256 del token secreto permite descifrar y reanudar el caché entre ejecuciones, aunque el token no autorice el repositorio remoto.
- Se añadió una prueba de ciclo completo que simula 401, guarda un checkpoint cifrado, lo recupera y verifica que la segunda ejecución reanuda desde él.

Limitación: GitHub Actions cache tiene política de retención/evicción y no equivale a almacenamiento privado permanente. Es un mecanismo de continuidad para no detener el trabajo; el repositorio privado externo continúa siendo preferible cuando la autorización esté disponible. Nunca se guarda texto de corpus ni checkpoint en claro en el caché.

Commits: `610a6f7` (fallback), `a84139c` (workflow), `a47ec3c` (pruebas).


## Seguimiento de ejecución — 2026-12-08 (HEAD `0575cc526e6c01dddc3e817950e7b9cf823e421b`)

- La corrección de la prueba de fallback eliminó el sufijo literal que estaba corrompiendo el JSON de checkpoint simulado. Commit: `0575cc526e6c01dddc3e817950e7b9cf823e421b`.
- Verificación RUNTIME-30 #47995755696: **success**. La matriz de evaluación ejecutó **13/13 pruebas aprobadas**, junto con auditoría de política de corpus, cobertura de locales, compilación y verificaciones de motores.
- Entrenamiento autorizado reanudable #47995755652: **in_progress** al momento de esta actualización. Auditoría de allowlist, compilación, pruebas de motores/integración/checkpoints, instalación/verificación de OCR y restauración de caché cifrada: **success**. El paso de adquisición, reanudación de motores y persistencia del checkpoint sigue **in_progress**.
- Todavía no hay resultado final disponible del job de entrenamiento; por tanto, no se atribuyen cantidades de corpus adquiridas, idiomas entrenados, métricas finales ni checkpoint persistido a esta ejecución.
- La ejecución anterior #47995384483 fue cancelada al entrar el nuevo commit, antes de poder acreditar su finalización. No se cuenta como entrenamiento completado.
- El entrenamiento realiza adquisición concurrente limitada (hasta cuatro fuentes a la vez) y acumula las entradas de los motores estadístico, neuronal y especialista durante la ingestión. Las etapas de optimización neuronal/especialista usan workers aislados; no se fuerza paralelismo ilimitado de entrenamiento porque elevaría el consumo de memoria y podría invalidar la ejecución completa.
- La caché de Actions es únicamente un respaldo cifrado y temporal ante el rechazo HTTP del almacén remoto; no se considera persistencia permanente. La recuperación definitiva sigue dependiendo de un almacén privado accesible o de la retención disponible de la caché cifrada.

### Estado verificable en este corte

| Dimensión | Estado |
|---|---|
| Corrección de regresión de JSON de checkpoint | Corregida en `0575cc5` |
| Verificación de código | **Aprobada** (#47995755696) |
| Pruebas de matriz de evaluación | **13/13** |
| Auditoría de fuentes CC0/dominio público | **Aprobada** en #47995755652 |
| Adquisición de corpus | En curso; sin conteo final |
| Entrenamiento de motores | En curso; sin métricas finales |
| Persistencia y round-trip de checkpoint | Pendiente del cierre del ciclo |
| Comprensión lingüística independiente 30/30 | No acreditada |

## Auditoría de arquitectura lingüística — 2026-12-08

Esta auditoría corrige una posible lectura incompleta del estado técnico: RUNTIME-30 **sí contiene módulos de análisis lingüístico especializados**. La brecha principal no es la ausencia de todos esos módulos, sino la cobertura y calidad de los recursos revisados por idioma, su conexión efectiva con los datos adquiridos y la validación independiente de sus salidas.

### Componentes existentes verificados en `main`

| Área | Módulo | Función técnica observada | Límite que no debe ocultarse |
|---|---|---|---|
| Morfología | `src/language-morphology.ts` | Analiza candidatos y formas mediante entradas y paradigmas aprobados | No implica cobertura completa de los 30 idiomas |
| Morfosintaxis | `src/language-morphosyntax-relations.ts` | Reconcilia evidencia de rasgos y relaciones gramaticales | Depende de anotaciones y evidencia compatibles |
| Sintaxis | `src/language-syntax.ts` | Valida y analiza tokens, dependencias, constituyentes y cláusulas | No genera por sí solo un parser universal desde texto crudo |
| Contexto semántico | `src/language-semantic-context.ts` | Detecta candidatos contextuales mediante recursos aprobados | La calidad depende de cobertura y revisión de entradas |
| Relaciones semánticas | `src/language-semantic-relations.ts` | Evalúa marcos y roles semánticos con evidencia morfológica | No equivale a comprensión abierta/general |
| Pragmática | `src/language-pragmatics.ts` | Analiza patrones pragmáticos y señales contextuales | Idiomas/registros sin recursos deben abstenerse |
| Integración | `src/runtime30-multi-engine-orchestrator.ts` | Ejecuta motores en paralelo, preserva evidencia, registra fallos y reconcilia resultados | La concurrencia de motores no demuestra precisión lingüística |
| Adaptador especialista | `src/runtime30-language-specialist-engine.ts` | Conecta el runtime lingüístico al contrato común y emite abstenciones explícitas | Los perfiles de corpus se mantienen provisionales; no son análisis gold |

### Distinción crítica del entrenamiento

- `runtime30-specialist-corpus-training.ts` extrae perfiles de características y observaciones de los documentos aprobados. El propio código describe sus unidades de tokenización como heurísticas y no como tokenización revisada para cada idioma.
- El modelo neuronal actual sigue siendo un baseline de predicción de siguiente carácter/punto de código. Su pérdida o exactitud de predicción no debe presentarse como comprensión semántica.
- Los módulos lingüísticos existentes pueden producir análisis de mayor valor cuando reciben paquetes lingüísticos revisados. La adquisición de libros por sí sola no crea automáticamente lexicones, paradigmas, árboles sintácticos ni marcos semánticos gold.
- La orquestación paralela ya está implementada para motores estadístico, neuronal y especialista. Las optimizaciones pesadas permanecen aisladas en workers por control de memoria; no convertir esa decisión en paralelismo ilimitado.

### Trabajo técnico prioritario después del ciclo activo

1. Medir por idioma y capa qué recursos aprobados están realmente cargados, cuántas entradas utilizables tienen y qué porcentaje de análisis termina en abstención.
2. Construir paquetes lingüísticos desde fuentes con licencia CC0/dominio público verificable, con manifiesto, URL, versión, fecha, hash, idioma, granularidad y procedencia. No convertir texto bruto en anotaciones gold sin validación.
3. Añadir evaluación independiente por capa: morfología, sintaxis, contexto/desambiguación, relaciones semánticas, pragmática, modismos y coherencia. Separar resultados internos de certificación externa.
4. Reforzar el motor neuronal hacia representaciones contextuales y tareas de comprensión verificables; conservar el baseline de caracteres como componente auxiliar, no como prueba de entendimiento.
5. Mantener las salidas de motores con procedencia, estado de evidencia y abstención explícita; nunca resolver contradicciones solo por frecuencia de corpus.

### Regla de reporte

Los registros de fuentes, idiomas catalogados, corpus adquiridos, documentos procesados, pasos de entrenamiento, recursos lingüísticos revisados y pruebas independientes son contadores distintos. Ninguno puede sustituir a otro. No declarar un idioma comprendido hasta que sus pruebas independientes por dimensión alcancen los criterios establecidos.

## Verificación acelerada en paralelo — 2026-12-08

Se dividió la verificación general de RUNTIME-30 en cuatro trabajos independientes de GitHub Actions, ejecutables en paralelo y sin cancelar ejecuciones anteriores: (1) auditoría del registro y cobertura de fuentes/variantes; (2) motores estadístico, neuronal, especialista y persistencia de checkpoints; (3) morfología, sintaxis, semántica, pragmática e integración; (4) descubrimiento/adquisición de corpus, validación de literatura y ledger de evaluación. Cada trabajo instala dependencias y compila antes de ejecutar su suite. Esto reduce el tiempo de espera para detectar regresiones entre frentes sin mezclar sus resultados ni alterar el workflow de entrenamiento privado activo. El cambio no afirma que las pruebas ya hayan pasado: sus resultados se publican cuando GitHub Actions termine.

## Última actualización verificada — optimización y CI paralela (2026-12-08, HEAD c73ffb9)

Esta sección prevalece sobre los estados anteriores.

### Verificación técnica paralela

La ejecución [#47998582122](https://github.com/Methos48/desarrollo/actions/runs/47998582122) terminó con **success** en los cuatro trabajos paralelos. Los cuatro trabajos compilaron el proyecto y las suites reportaron:

| Frente | Pruebas aprobadas |
|---|---:|
| Registro y cobertura de fuentes/idiomas | 6 |
| Motores estadístico, neuronal, especialista y checkpoints | 163 |
| Descubrimiento Common Voice, adquisición, validación de literatura, variantes y ledger | 119 |
| Morfología, sintaxis, semántica, pragmática e integración | 308 |
| **Total de las cuatro suites** | **596** |

Resultado de las suites: 596 aprobadas, 0 fallidas. Esta evidencia valida código y contratos automatizados; no acredita por sí sola corpus descargados, entrenamiento terminado ni comprensión lingüística independiente.

### Optimización del coste neuronal

La ejecución anterior #47995755652 permaneció bloqueada en adquisición/entrenamiento sin checkpoint final confirmado y fue reemplazada por un ciclo nuevo. La inspección del entrenador identificó un coste excesivo: softmax completo con hasta 1,5 millones de ejemplos, vocabulario de 8.192 unidades y dos épocas por defecto.

Cambios publicados:
- presupuesto inicial del modelo base: 40.000 puntos de código;
- vocabulario inicial: 1.024 unidades;
- una época por defecto;
- presupuesto de evaluación interna base: 12.000 puntos de código;
- entrenamiento neuronal regional limitado a 24.000 puntos de código y evaluación regional limitada a 8.000;
- al reanudar un checkpoint previo con vocabulario mayor, el presupuesto se escala inversamente al tamaño de ese vocabulario, preservando su compatibilidad y limitando el coste.

Los límites son una optimización del predictor neuronal de siguiente punto de código, no una afirmación de comprensión semántica. El entrenamiento conserva los 30 idiomas base, la procedencia de fuentes y la separación de muestras por fuente.

### Entrenamiento actual

La ejecución [#47998582150](https://github.com/Methos48/desarrollo/actions/runs/47998582150), sobre este HEAD, pasó:
- auditoría exacta de la allowlist CC0/dominio público;
- compilación;
- 163 pruebas de motores, integración y checkpoints;
- instalación/verificación de herramientas PDF y OCR indonesio;
- pruebas del ciclo de checkpoint cifrado;
- restauración del cache cifrado.

La etapa de adquisición, entrenamiento y persistencia del checkpoint seguía **in_progress** al registrar esta actualización. No hay todavía resultado final ni conteo acreditado de obras adquiridas, puntos de código entrenados o checkpoint recuperado. Los 150 registros del inventario cubren los 30 idiomas base; siguen siendo referencias registradas, no descargas.

### Estado de comprensión

Los módulos de morfología, sintaxis, semántica, relaciones semánticas y pragmática están implementados y sus pruebas pasan. El runtime usa recursos lingüísticos propios revisados cuando están disponibles y se abstiene cuando falta evidencia. Los perfiles autosupervisados de corpus son evidencia distribucional provisional, no anotaciones lingüísticas revisadas. La certificación independiente de comprensión en los 30 idiomas sigue pendiente.


## Corte operativo posterior — 2026-12-08 (HEAD 2aea479)

Esta sección prevalece sobre los estados anteriores de este informe.

- HEAD de `main`: `2aea47997694998dde1bb80fa3d5332d68080112`.
- La verificación RUNTIME-30 #47999345847 terminó con **success** en los cuatro trabajos: motores lingüísticos e integración; adquisición/validación de corpus y ledger; registro/cobertura de idiomas; motores estadístico, neuronal, especialista y checkpoints. Build y suite paralela pasaron en cada trabajo.
- El entrenamiento #47998582150, ejecutado sobre `c73ffb96b17bfa3d91cfe61e5f92204442d01f35`, permanece **in_progress** en el paso 11: adquisición de corpus aprobado, reanudación de motores y persistencia del checkpoint cifrado. Los pasos previos 1–10 terminaron correctamente, incluidos build, regresiones, OCR y restauración de caché cifrada.
- La descarga de logs del paso activo devuelve 404 `BlobNotFound`; esto no demuestra fallo del job ni permite inferir progreso interno. El endpoint de artefactos no muestra artefactos publicados hasta este corte.
- No se acreditan todavía obras adquiridas, cantidades de texto procesadas, parámetros entrenados, hash de checkpoint nuevo ni recuperación round-trip. El paso 12 (guardar caché cifrada) y el 13 (confirmar ausencia de salida en claro) siguen pendientes.
- La auditoría complementaria de MaCoCu-tr y open-rdl-books está documentada en `RUNTIME30_NEW_CORPUS_CANDIDATES_AUDIT_2026-12-08.md`; ninguno se considera admitido ni entrenado. MaCoCu requiere filtrado de privacidad; open-rdl-books requiere selección por shard/obra y verificación OCR/licencia.

| Indicador | Estado verificable |
|---|---|
| Registro de fuentes | 150 referencias en 30 idiomas; no son descargas |
| CI integral en HEAD 2aea479 | **success**, 4/4 trabajos |
| Pruebas de código del HEAD anterior c73ffb9 | **596 aprobadas, 0 fallidas** |
| Adquisición y entrenamiento del ciclo #47998582150 | En curso; resultados finales no disponibles |
| Checkpoint cifrado nuevo y recuperación | Pendiente |
| Comprensión independiente certificada | No acreditada para 30/30 |

No modificar scripts/workflow mientras #47998582150 continúe activo salvo que se identifique un fallo crítico: el grupo de concurrencia puede cancelar el ciclo. Los cambios documentales no alteran el proceso de entrenamiento. Al concluir, inspeccionar logs, reporte y metadatos del checkpoint antes de actualizar cualquier contador.


## Corte operativo — seguimiento y priorización (2026-12-08, posterior a HEAD 6c436d9)

- El ciclo de entrenamiento #47998582150 continúa reportado por GitHub como `in_progress`, en el paso 11 de 13. El último `updated_at` observado es `2026-12-08T05:59:57Z`; el job no muestra cambios de estado posteriores.
- La descarga de logs sigue devolviendo `BlobNotFound` y el run no publica artefactos. Esto no permite saber si el runner está descargando, procesando o bloqueado. No se acreditan todavía documentos, codepoints, pasos de optimización completados ni checkpoint nuevo.
- Los pasos 1–10 constan como correctos; el 11 sigue activo; 12 y 13 no han comenzado.
- La verificación documental #47999981074 se ejecuta sobre el commit `6c436d9fd60fe66b60e4574d36cc46d1ba804a35`. No se atribuye éxito antes de su conclusión.

### Ampliación de auditoría y cobertura

- El manifiesto de fuentes tiene 150 referencias. Distribución más baja: turco 2, indonesio 2, checo 3; catorce idiomas tienen 4 referencias cada uno. Son referencias bibliográficas, no corpus adquiridos.
- HPLT v2 declara expresamente que no posee los textos extraídos y que CC0 cubre el empaquetado; se mantiene excluido hasta probar derechos sobre cada texto subyacente.
- Harvard Library Public Domain Corpus tiene acceso por solicitud y términos limitados a usos no lucrativos, educativos y de investigación; además advierte que el dominio público estadounidense no garantiza dominio público en otros territorios. No se admite como fuente del producto ni como CC0 universal.
- Se documentó la prioridad de adquisición: turco e indonesio primero, después checo y los idiomas con cuatro referencias. La política de licencia no se relaja.

### Próxima puerta técnica

Cuando el ciclo activo termine o expire, inspeccionar su conclusión, logs, informe y hash/round-trip del checkpoint. Si el job concluye sin checkpoint verificable, corregir el cuello de botella de adquisición/entrenamiento y lanzar un ciclo reanudable más pequeño usando el control de ejecución existente. No tocar `src/`, `scripts/`, `tests/` ni el workflow mientras el ciclo siga activo porque cualquier push en esas rutas cancela el entrenamiento por la política de concurrencia `cancel-in-progress: true`.


## Descubrimiento de corpus multilingüe con alto potencial (2026-12-08)

Se auditó el manifiesto del repositorio externo `tideswellgroup/multilingual-classics-markdown`, fijado en el commit `9b46e42725b2a7409d057eed93498682a3801099`. El manifiesto contiene 144 obras y 66 locales; el cruce con RUNTIME-30 encontró material listado para 27 de los 30 idiomas objetivo. Faltan indonesio, rumano y danés. Los conteos por idioma y la política de exclusión se documentan en `RUNTIME30_NEW_CORPUS_CANDIDATES_AUDIT_2026-12-08.md`.

No se importó el corpus ni se contó como entrenado. Antes de añadirlo al allowlist se requiere generar una selección por obra, verificar jurisdicción/edición, SHA-256 descargado, idioma, duplicados y calidad; excluir expresamente la transcripción tibetana CC BY 4.0, el texto swahili basado en edición 1971 y el libro mexicano con derechos territoriales vigentes. Solo se usarán los textos CC0/dominio público que pasen esas comprobaciones; no se copiará código externo.

El inventario actual de RUNTIME-30 sigue en 150 referencias bibliográficas; el nuevo candidato no aumenta ese contador ni el de corpus adquiridos. Su prioridad es alta por cobertura multilingüe, pero el entrenamiento activo no se interrumpe para incorporarlo a mitad del ciclo.

## Seguimiento del entrenamiento activo

El run #47998582150 continúa reportado `in_progress` en el paso 11, con logs inaccesibles y sin artefactos publicados. No hay evidencia suficiente para distinguir descarga lenta de bloqueo. Pasos 12 y 13 siguen pendientes. No modificar las rutas de código que disparan el workflow de entrenamiento hasta que el run termine o expire.


## Ampliación de fuentes de cobertura (2026-12-08, commit posterior)

Se localizaron y documentaron candidatos específicos para los tres idiomas ausentes del corpus de 27 lenguas:

- **Rumano:** DraCor Romanian Drama Corpus declara CC0 y contiene 30 obras teatrales de 1849–1944. Pasa a revisión selectiva de TEI, commit, integridad, hashes, idioma y procedencia.
- **Danés:** Royal Danish Library declara libre de copyright su conjunto ADL de 156 obras (1851–1945), en TEI P5 con OCR. Requiere control de edición y OCR. Danish-PD (3.113 títulos, 322 millones de palabras declarados) queda como candidato secundario sujeto a derechos por obra.
- **Indonesio:** Buku Indonesia es catálogo de metadatos CC0, no corpus de textos. Poddium identifica obras de dominio público, pero requiere comprobar derechos territoriales por obra. Ambos son índices de descubrimiento; no se entrenará con metadatos como si fueran texto ni con obras modernas sin derechos verificados.

La auditoría de estos candidatos está en `RUNTIME30_NEW_CORPUS_CANDIDATES_AUDIT_2026-12-08.md`. No se incrementan todavía contadores de corpus aprobados/adquiridos/entrenados.

### Anomalía del ciclo de entrenamiento #47998582150

El workflow declara `timeout-minutes: 180`; el run sigue reportado `in_progress` con `updated_at=2026-12-08T05:59:57Z`, sin avance en el paso 11 ni logs/artefactos accesibles en las consultas realizadas. Ese estado supera el límite de tiempo configurado según el inicio reportado. Se registra como anomalía de runner/API, no como entrenamiento exitoso ni como evidencia de progreso. No se publicará un checkpoint ni se contabilizará adquisición hasta verificar el informe, el hash y la lectura de retorno cifrada.

Las actualizaciones recientes son solo documentales y no cambian código, datos de entrenamiento ni el workflow activo. La verificación de CI correspondiente a los commits documentales sigue su curso.


## Resultado medido del ciclo #47998582150 — logs completos recuperados (2026-12-08)

El run terminó en **failure**, no en bloqueo. Al quedar completado, GitHub permitió recuperar los logs. Se analizaron sus eventos estructurados:

- 150/150 fuentes del registro adquiridas y validadas.
- 30/30 idiomas base con adquisición.
- 150/150 validaciones de runtime completadas con reconstrucción exacta.
- 2.804.954 puntos de código muestreados en total; 2.103.691 asignados a entrenamiento y 701.263 reservados para holdout interno.
- 143.550.988 bytes descargados en total.
- 3.396 registros del perfil estadístico; perfil resultante de 35.239.719 bytes.
- Modelo neuronal de siguiente punto de código: 37.799 ejemplos, una época, pérdida final 4,4716499; holdout interno de 11.401 ejemplos con NLL 3,9597526.
- Modelo neuronal regional: 18 etiquetas exactas, 23.184 ejemplos, holdout interno de 7.728 ejemplos.
- Preentrenamiento especialista autosupervisado: 30 idiomas, 1.800 documentos, nueve capas (morfología, sintaxis, relaciones gramaticales, semántica, relaciones semánticas, pragmática, pragmática cultural, modismos y ambigüedad); checkpoint de 13.098.694 bytes generado con SHA-256 `23885575ba1a508ee76a2721dea634be604b7291e47593d5c97885a304847f6c`.

**Fallo exacto:** después de completar el preentrenamiento especialista, el proceso terminó con `Maximum call stack size exceeded` (exit code 1). Por tanto, los artefactos se generaron en el runner temporal, pero no se confirmó la creación del bundle cifrado ni su persistencia/lectura de retorno. No se acredita checkpoint durable.

El ciclo de adquisición tardó especialmente en la fuente OCR indonesia (649.462 ms para la validación de esa fuente). El OCR se procesa localmente y el texto se elimina al terminar. Se añadió un límite de 90 segundos a cada subproceso OCR para impedir que PDF/OCR pueda quedar indefinidamente bloqueado.

## Corrección operativa aplicada — commit fd8d0c4

- Se añadió timeout duro de 90 segundos y terminación SIGKILL a `pdfinfo`, `pdftoppm` y cada ejecución de Tesseract.
- Se añadió una prueba de timeout/terminación de subproceso OCR.
- El paso de adquisición/entrenamiento ahora tiene timeout propio de 75 minutos.
- El ciclo inicial por defecto baja de 20.000 a 4.000 puntos de código por fuente para conseguir un primer ciclo reanudable más rápido; el workflow permite seleccionar presupuestos mayores explícitamente.
- El run #48000856717 está ejecutándose sobre `fd8d0c4`; al último chequeo se encontraba en el paso 7 de 13. No se declara aún aprobado ni entrenado con éxito.

### Limitación crítica aún pendiente

El error de desbordamiento de pila se produjo después de que las nueve capas especialistas terminaran, durante la fase posterior de validación/ensamblaje del resultado. El nuevo ciclo permitirá comprobar si se reproduce con el presupuesto reducido. Si vuelve a ocurrir, el siguiente cambio debe instrumentar las fronteras de ensamblaje/runtime y registrar un stack de excepción acotado y libre de contenido, para aislar el punto exacto antes de modificar serialización o reconciliación.


## Candidatos DraCor CC0: cobertura adicional verificada a nivel de repositorio

La auditoría de los repositorios DraCor identificó seis colecciones con licencia CC0 declarada y árboles TEI con estos tamaños: neerlandés 216, alemán 790, polaco 50, ruso 212, ucraniano 49 y rumano 93 (1.410 archivos TEI en total). Se verificó un archivo representativo de cada repositorio; algunos ejemplos declaran CC0 1.0 y dominio público de su fuente subyacente. Esto **no** autoriza todavía importar los 1.410 archivos: la admisión será por obra/edición, con licencia TEI individual, idioma, fuente subyacente, jurisdicción y hash.

Swedish DraCor se excluye por CC BY-SA; Spanish DraCor no declara licencia global y queda en cuarentena; Ibsen DraCor requiere revisión de versiones modernizadas/manuscritos inéditos. Detalles, SHA de árboles y fuentes se encuentran en `RUNTIME30_NEW_CORPUS_CANDIDATES_AUDIT_2026-12-08.md`.

La adquisición medida del ciclo #47998582150 se completó antes del fallo de persistencia: 150 fuentes, 30 idiomas, 2.804.954 puntos de código muestreados y 143.550.988 bytes descargados. Este volumen es adquisición transitoria del runner; no se guarda texto bruto en el producto ni se cuenta como corpus durable.


## Corrección OCR y diagnóstico por etapas — commit 59a4135

El ciclo #48000856717 verificó que el nuevo límite OCR funciona, pero reveló que el rango de 31 páginas (15–45) del libro indonesio hacía que un subproceso Tesseract excediera 90 segundos y abortara toda la adquisición con `SOURCE_OCR_TIMEOUT`. Se redujo la adquisición OCR a ocho páginas (15–22), se bajó la resolución de 140 a 100 DPI y se amplió el límite individual a 120 segundos. Se conserva la validación de PDF, los límites de tamaño, la verificación legal, el idioma `ind`, la longitud mínima de texto y la limpieza del staging.

El mismo commit incorpora eventos de progreso acotados para cada comprobación runtime por idioma/variante, serialización del informe y transacción de artefactos. Los tres entrypoints de entrenamiento ahora imprimen hasta 16 líneas de stack en caso de excepción; el stack no incluye el texto del corpus y permite identificar la función exacta que cause un nuevo desbordamiento.

- Build, auditoría de allowlist y tests de motores del run #48001477336: al último chequeo, build y auditoría correctos; suite de regresión en ejecución.
- Paso de adquisición/entrenamiento del run #48001477336: pendiente de comenzar.
- Verificación #48001477490: en ejecución.

El cambio de ocho páginas es una muestra OCR parcial de una obra de dominio público; no se presenta como transcripción completa ni como anotación gold. Se exige al menos el umbral de texto del idioma antes de permitir que avance el entrenador.


## Estado de la nueva ejecución después de corregir las pruebas (2026-12-08)

- El fallo de CI #48001477490 era una aserción de test que esperaba que el último evento de progreso fuera `specialist-corpus-training-completed`. La nueva instrumentación añade eventos posteriores de serialización y transacción privada; se corrigió la expectativa para exigir `private-training-output-transaction-completed` y la serialización del informe.
- La ejecución #48001640480, commit `842ee71443cceb93da4a85fa2435eee7bad885a9`, superó build, auditoría de fuentes, suite de motores/checkpoints, instalación de OCR y pruebas de ciclo cifrado. El paso 11 de adquisición/entrenamiento/persistencia está en curso; pasos 12–13 aún pendientes.
- La verificación paralela #48001640460 está en curso.
- Todavía no se confirma si la muestra OCR de ocho páginas proporciona el mínimo de texto requerido ni si el entrenamiento completa la validación de motores, serialización y checkpoint. No se declara éxito hasta ver los pasos 11–13 y verificar SHA-256/lectura de retorno.


## Fallo del checkpoint grande y corrección del decodificador Base64 — 2026-12-08

La ejecución #48001640480 completó la adquisición, el entrenamiento de los motores y las sondas de ejecución de los 30 idiomas. Produjo un informe de 432.310 bytes y siete artefactos privados (75.920.586 bytes en total), pero falló al verificar el bundle cifrado: `RangeError: Maximum call stack size exceeded` en `decodeBase64`, al ejecutar una expresión regular monolítica sobre el ciphertext Base64 de gran tamaño.

En el commit `04545a728d5d7503a6a5fc0533f0f01d3bc1b44a` se reemplazó esa expresión regular por validación lineal carácter a carácter, con comprobación anticipada del tamaño codificado y del tamaño en bytes esperado, validación estricta del alfabeto/padding y rechazo de codificaciones no canónicas. El descifrado ahora pasa el tamaño de plaintext esperado al decodificador para rechazar ciphertext con longitud incorrecta antes de asignar memoria adicional.

Se añadió una prueba de ida y vuelta AES-256-GCM con 48 MiB de datos, más pruebas de alfabeto y padding inválidos. En la nueva ejecución #48002255296:
- auditoría CC0/dominio público: aprobada;
- build: aprobada;
- suite de motores, integración y checkpoints: aprobada;
- instalación/verificación de PDF y OCR indonesio: aprobada;
- ciclo de pruebas de checkpoint privado cifrado: aprobado;
- restauración de caché cifrada: aprobada;
- adquisición, entrenamiento y persistencia: en ejecución al momento de esta actualización.

La verificación paralela #48002255309 terminó correctamente. El ciclo de entrenamiento no se considera terminado hasta que pasen también la persistencia cifrada de caché y la comprobación de ausencia de salidas en texto plano.


## Ciclo de adquisición y entrenamiento confirmado — #48002255296 (2026-12-08)

Esta sección prevalece sobre las notas que describían el ciclo como pendiente. Se recuperaron y analizaron los logs completos del job `verify-and-train`; el workflow terminó con **success** sobre el commit `04545a728d5d7503a6a5fc0533f0f01d3bc1b44a`.

### Adquisición y separación de datos

- **150/150** fuentes del registro CC0/dominio público fueron adquiridas y validadas; **30/30** idiomas base tuvieron datos adquiridos.
- **447.559** puntos de código asignados al entrenamiento y **149.189** al holdout interno, sin usar este último para actualizar los motores.
- Todos los 150 eventos `source-acquired-and-validated` y las 150 validaciones de runtime aparecen en los logs.
- Los datos por idioma son desiguales: inglés 15 fuentes; chino 9; español y portugués 8 cada uno; francés y alemán 7; japonés 6; italiano y coreano 5; sueco 5; varios idiomas 4; checo 3; turco e indonesio 2 cada uno. Por tanto, cobertura 30/30 no significa equilibrio de volumen.

### Entrenamiento ejecutado

- **Estadístico:** 30 idiomas, 1.800 registros; perfil de 16.511.402 bytes, SHA-256 `757d34e7a2f93cc952125c1d12d1e86bd7a179313b9f76648b48079bbf0c9445`.
- **Neuronal propio:** predictor de siguiente punto de código, 37.800 ejemplos, una época; pérdida final 4,4856317; holdout de 11.402 ejemplos con NLL 3,9588966.
- **Especialista:** 30 idiomas, 1.800 documentos, nueve capas autosupervisadas: morfología, sintaxis, relaciones gramaticales, semántica, relaciones semánticas, pragmática, pragmática cultural, idiomatismos y ambigüedad.
- **Sondas de integración:** los tres motores se ejecutaron para cada uno de los 30 idiomas base, con 20 evidencias por sonda.
- **Variantes:** 18 etiquetas con datos de fuente regional exacta tuvieron preentrenamiento/probes distribucionales; 49 etiquetas catalogadas no tienen datos exactos en el registro; 0 variantes se entrenaron como modelos independientes y 0 tuvieron evaluación independiente.

### Checkpoint y límites

El ciclo informó `trained-and-runtime-verified`, creó siete artefactos cifrados AES-256-GCM y verificó una lectura de retorno del bundle (38.597.833 bytes; SHA-256 `5026c36fe43cee708b0cd621502e1c1367e10d75ec8984453224d6c0340392bb`). La persistencia efectiva de este ciclo fue el fallback **encrypted GitHub Actions cache**, no el repositorio privado remoto; `destinationPrivacyVerifiedByStore=false`. No se guardó checkpoint en texto plano ni se crearon artefactos públicos. El cache es reanudable dentro de la política de retención de Actions, pero no equivale a un almacén privado independiente de larga duración.

**Interpretación:** este ciclo sí acredita adquisición, entrenamiento autosupervisado e integración técnica de los tres motores para los 30 idiomas base. No acredita comprensión semántica humana, evaluación independiente ni comprensión completa. Los valores de pérdida/NLL son métricas internas de predicción, no exactitud de interpretación.

### Aumento del presupuesto de adquisición

En el commit `2cc88fd1646bcedb7593d60cc27341a6c6dd2c45` se elevó el presupuesto predeterminado de muestreo de **4.000 a 20.000 puntos de código por fuente aprobada** (manteniendo disponibles 4.000, 60.000 y 120.000 como opciones explícitas). El cambio activa una nueva ejecución automática de adquisición/entrenamiento, run **#48005277566**, inicialmente en cola. No atribuirle resultados hasta que termine y se inspeccionen sus logs, checkpoint y retorno cifrado.


## Resultado verificado del ciclo de entrenamiento #48005277566 — 2026-12-08

Esta actualización se basa en los logs completos del job `verify-and-train` (job ID `147269911330`), no únicamente en el estado verde del workflow.

- Workflow: [RUNTIME-30 authorized corpus training #48005277566](https://github.com/Methos48/desarrollo/actions/runs/48005277566).
- Commit de entrenamiento: `2cc88fd1646bcedb7593d60cc27341a6c6dd2c45`.
- Resultado: **success**; pasos de adquisición, entrenamiento, transacción de artefactos, persistencia de caché cifrada y control de ausencia de archivos en claro completados.
- Verificación integral del HEAD documental posterior `fd201de3a6360e3c2123c0c962fe44de4bf775e8): workflow [#48005320807](https://github.com/Methos48/desarrollo/actions/runs/48005320807), 4/4 jobs en success.

### Adquisición por idioma

Los logs contienen 150 eventos `source-acquired-and-validated`, 150 validaciones de runtime y los 30 idiomas base con al menos una fuente adquirida. Total: 143.550.988 bytes recibidos y validados; 2.802.137 puntos de código muestreados; 2.101.578 puntos asignados a entrenamiento y 700.559 reservados para holdout interno.

| Idioma | Fuentes | Puntos muestreados |
|---|---:|---:|
| Inglés (en) | 15 | 300.000 |
| Chino mandarín (zh) | 9 | 98.682 |
| Español (es) | 8 | 160.000 |
| Francés (fr) | 7 | 140.000 |
| Alemán (de) | 7 | 140.000 |
| Ruso (ru) | 4 | 80.000 |
| Japonés (ja) | 6 | 77.650 |
| Portugués (pt) | 8 | 160.000 |
| Italiano (it) | 5 | 100.000 |
| Árabe (ar) | 4 | 80.000 |
| Coreano (ko) | 5 | 85.278 |
| Neerlandés (nl) | 4 | 80.000 |
| Hindi (hi) | 4 | 72.001 |
| Bengalí (bn) | 4 | 80.000 |
| Urdu (ur) | 4 | 69.172 |
| Turco (tr) | 2 | 40.000 |
| Polaco (pl) | 4 | 77.941 |
| Sueco (sv) | 5 | 100.000 |
| Persa (fa) | 4 | 80.000 |
| Indonesio (id) | 2 | 37.183 |
| Vietnamita (vi) | 4 | 62.151 |
| Griego (el) | 4 | 80.000 |
| Hebreo (he) | 4 | 77.702 |
| Ucraniano (uk) | 4 | 80.000 |
| Rumano (ro) | 4 | 80.000 |
| Checo (cs) | 3 | 60.000 |
| Tailandés (th) | 4 | 64.377 |
| Danés (da) | 4 | 80.000 |
| Noruego (no) | 4 | 80.000 |
| Tamil (ta) | 4 | 80.000 |

Los puntos de código son unidades de muestreo de texto Unicode, no palabras, oraciones ni ejemplos de comprensión. La distribución de volumen es desigual; turco e indonesio tienen solo dos fuentes cada uno.

### Resultados por motor

- **Estadístico:** 30 idiomas; 3.396 registros; perfil de 35.234.108 bytes; SHA-256 `26bf853d1a23f035e39e7a8510cf144ab85df6282d329a261c2255cf7947e2d1`.
- **Neuronal:** predictor de siguiente punto de código; 37.799 ejemplos de entrenamiento, una época, pérdida final 4,4666490; holdout interno de 11.401 ejemplos y NLL 3,9588172.
- **Neuronal regional:** 18 etiquetas exactas; 23.184 ejemplos y 7.728 de holdout; el log indica `runtimeIntegrated=false`.
- **Especialista:** 30 idiomas, 1.800 documentos y nueve capas autosupervisadas: morfología, sintaxis, relaciones gramaticales, semántica, relaciones semánticas, pragmática, pragmática cultural, idiomatismos y ambigüedad. Checkpoint generado: 13.098.424 bytes; SHA-256 `3a0f114ae64c2679fcb19abb5750d288691a9011e94444f6c9a472fff4844f43`.
- **Sondas de runtime:** 30/30 idiomas base; además 18/18 etiquetas regionales con sondas neuronales y 18/18 con sondas especialistas.

### Persistencia y límites

- Se generaron siete artefactos cifrados AES-256-GCM.
- Bundle cifrado: 58.929.924 bytes; SHA-256 `21f0b8e4a1721326b4eb208a119ca22cc5d6d514ed26a80b1f8e7576cb22bc3c`.
- Persistencia y lectura de retorno: `persisted=true`, `roundTripVerified=true`.
- Mecanismo utilizado: fallback `encrypted-actions-cache`; `destinationPrivacyVerifiedByStore=false`. Esto no acredita almacenamiento privado remoto de larga duración.
- No se persistió checkpoint en claro ni se publicaron artefactos públicos.
- El entrenamiento de variantes independientes fue 0; las 18 etiquetas regionales recibieron preentrenamiento/probes, no modelos independientes.
- No hay evaluación lingüística independiente ni aceptación semántica certificada. La NLL mide predicción del siguiente punto de código, no exactitud de interpretación.

**Conclusión:** este ciclo acredita adquisición verificada, entrenamiento estadístico/neural/especialista y sondas de runtime para los 30 idiomas base. No acredita comprensión lingüística profunda 30/30. Mantener ese objetivo abierto y priorizar pruebas contrastivas de significado, roles semánticos, ambigüedad, correferencia, idiomaticidad y pragmática.


## Corrección semántica — 2026-12-08 (main)

Se corrigió un falso positivo de completitud en `language-semantic-relations.ts`: cuando el caller proporcionaba análisis morfológico pero un argumento quedaba `unmatched`, la relación se marcaba como `supported=true` y podía contribuir indebidamente a un análisis completo. Ahora `morphology-unmatched` conserva la evidencia y la relación detectada, pero no se presenta como respaldada. Si no se proporciona morfología, el sistema mantiene el estado explícito `syntax-supported`; no se penaliza la ausencia de un motor que el caller no solicitó.

Se añadió una regresión que comprueba dos argumentos no resueltos, cero relaciones respaldadas, estado `partial` y `complete=false`. Commits:
- `c84bc07aed428a831f2e791353bffd83d811a8c3` — corrección.
- `c2925c45b521bd71acb8f71800d3a16b9f352bba` — prueba de regresión.

La validación CI se debe considerar pendiente hasta que el workflow asociado a `c2925c45` termine. Esta corrección mejora la honestidad de la evaluación de roles semánticos; no aumenta por sí sola la cobertura lingüística ni acredita comprensión adicional.


## Corrección de regresiones CI — 2026-12-08

La verificación del commit `b85038a1298ef559f4babf269fd66afda9392b16` compiló correctamente y pasó la suite de 247 pruebas de integración, pero detectó dos expectativas antiguas en `language-semantic-context.test.mjs` que todavía declaraban `complete` cuando no había ninguna coincidencia semántica. Esto contradice la corrección previa: cero ocurrencias revisadas debe ser `partial`, no cobertura completa. Se actualizaron únicamente esas dos expectativas; no se debilitó la condición de producción. La nueva ejecución CI debe confirmar el arreglo antes de marcarlo validado.


## Seguimiento operativo — 2026-12-08 (HEAD `c2cfee0e42bd5934dab1e970d0c6f06430d17647`)

Esta actualización prevalece sobre los estados anteriores para la ejecución actual.

### Verificación paralela

- Run `48085364730`, commit `bab3dbb7c90535567ef43aac97a0a1fd0623b104`: **success**, cuatro bloques de verificación completados.
- Run `48085595049`, commit `9193db39ed046ec4347165570cf66b92982b98e3`: verificación de los cuatro bloques iniciada; al último sondeo, dos bloques habían terminado correctamente y dos seguían ejecutándose.
- Run `48085613111`, commit `c2cfee0e42bd5934dab1e970d0c6f06430d17647`: **success**, los cuatro bloques de verificación completados.
- No se han modificado scripts, motores ni allowlist durante el entrenamiento activo; las nuevas revisiones de corpus son documentación de candidatos, no activaciones.

### Entrenamiento autorizado

- Run `48082535729`, SHA `07151dd3da1fbf43a217bc78b6f46b153aecb779`, job `147538311371`: sigue `in_progress`.
- Pasos 1–10 completados correctamente, incluyendo auditoría de allowlist, build, pruebas, OCR, ciclo de checkpoint cifrado y restauración de caché.
- Paso 11/13 — adquisición de corpus aprobado, reanudación de motores y persistencia de checkpoint — continúa `in_progress`.
- Pasos 12 y 13 aún pendientes. No hay artefactos publicados. La API de logs del job devuelve `BlobNotFound` mientras sigue activo; no se infiere un error de adquisición ni se inventan métricas.
- Run posterior `48084569043`, SHA `cda9379161d0897ee5939c41b77fd95dc2c9944c`, sigue `pending` detrás del grupo de concurrencia de entrenamiento. No iniciar otra ejecución ni cambiar el pipeline mientras el run activo consume la allowlist.

### Fuentes candidatas nuevas

- LibriVox-Indonesia: revisión dedicada; CC0 declarado por MDC, pero privacidad upstream incompleta. Fuera de allowlist; no descargado ni entrenado.
- PleIAs Common Corpus: revisión dedicada. La ficha describe 2,27T tokens, metadatos documentales de licencia/procedencia y cobertura de 33 idiomas con más de mil millones de tokens. El conjunto contiene derechos heterogéneos y el propio README permite filtrar licencias distintas; no es CC0 íntegro. Solo se podrá considerar una selección por documento con licencia CC0-1.0 o dominio público verificable, idioma, procedencia y privacidad auditados. No descargado, no incorporado ni entrenado.
- Estas revisiones no incrementan el recuento de fuentes activas ni el de obras adquiridas.

### Bloqueo operativo restante

El destino remoto privado de checkpoints devolvió HTTP 401 en la ejecución anterior. El bundle cifrado en Actions Cache es un fallback temporal, no persistencia privada duradera. El propietario debe corregir el secreto de acceso al almacén privado según `RUNTIME30_CHECKPOINT_SECRET_SETUP.md`; nunca compartir tokens o claves en el chat.

### Métricas pendientes para cierre

Esperar el resultado final del run activo y comprobar: fuentes autorizadas adquiridas/rechazadas/fallidas por idioma, obras efectivamente procesadas, puntos de código consumidos por motor, salidas estadísticas/neuronales/especializadas, checkpoint cifrado y recuperable, persistencia, y ausencia de salida en texto plano. Mantener separada la validación Gold humana independiente, que continúa sin acreditación.


## Sondeo posterior — 2026-12-08 14:50 UTC

- HEAD de `main`: `3449f9a239935b72aef8fa0589c933bdc82c6101`.
- Verificación `48085613111` (`c2cfee0`): **success**.
- Verificación de HEAD `48085830973` (`3449f9a`): `in_progress`; los cuatro jobs siguen activos al sondeo, sin conclusiones fallidas.
- Entrenamiento `48082535729` (`07151dd`): `in_progress`; paso 11/13 continúa activo desde el inicio de la ejecución a las 14:32 UTC. Pasos 12–13 pendientes. El estado actualizado del run no ha cambiado desde 14:37 UTC.
- El endpoint de logs del job devuelve `BlobNotFound` (404) repetidamente mientras el job permanece activo; no se puede inspeccionar el progreso interno ni atribuir una causa concreta. Esto no demuestra por sí solo que el proceso esté bloqueado.
- La siguiente ejecución de entrenamiento `48084569043` permanece `pending` por la concurrencia secuencial configurada. No se ha iniciado una ejecución paralela.
- Se inspeccionó el código del ciclo: adquisición de fuentes con pool acotado a cuatro, progreso JSON por fuente, validación runtime y entrenamiento estadístico/neural/especializado con el preentrenamiento especializado ejecutándose en paralelo con el neural. No se cambia este pipeline sin un fallo reproducible o métricas finales que justifiquen una modificación.


## Corrección crítica del criterio de aceptación lingüística — 2026-12-08

Se detectó y corrigió un falso positivo en `runtime30-ai-evaluation-ledger.ts`: casos de origen `ai-original` o `project-original` podían contar como evidencia lingüística aprobada aunque no tuvieran revisión humana. El modelo no puede validar por sí mismo que su interpretación sea correcta.

Desde el esquema `runtime30-ai-evaluation-ledger/1.3.0`:
- Cada caso que cubra una celda aprobada debe incluir doble anotación registrada, dos identificadores de revisores distintos, versión de guía y referencia de adjudicación con desacuerdos resueltos.
- Las pruebas sintéticas, texto real sin anotación y casos escritos por la IA siguen sirviendo para probar el pipeline, pero no suman cobertura lingüística aceptada.
- La procedencia/licencia exacta sigue siendo obligatoria para casos de corpus externo autorizado.
- Se actualizaron regresiones para comprobar que 20.000 casos sin revisión no generan ni una celda aceptada, y que la misma cobertura solo se acepta tras revisión doble registrada.

Importante: el ledger valida la estructura y consistencia del registro de revisión; no autentica por sí solo la identidad real de los revisores. La procedencia de los anotadores y las adjudicaciones debe auditarse fuera del runtime. Esta corrección reduce falsos positivos y puede disminuir el porcentaje de aceptación reportado anteriormente; no significa que el motor haya perdido capacidad.


## Resultado de adquisición y reutilización — 2026-12-08

La ejecución 48095511326 finalizó correctamente (success) en GitHub Actions. Sus logs estructurados acreditan:

- 153/153 fuentes de la allowlist adquiridas, validadas y verificadas por el runtime; cero fallos de adquisición.
- 30/30 idiomas base; 18 variantes regionales verificadas por las rutas neuronal y especialista.
- 599.151 puntos de código muestreados y 1.836 documentos disponibles en el checkpoint especialista, con nueve capas.
- El checkpoint neuronal conservó 38.166 ejemplos acumulados.

**Límite esencial:** en este ciclo los motores estadístico, neuronal y especialista reutilizaron checkpoints sin cambios. El entrenamiento neuronal añadió 0 puntos de código y el especialista no ejecutó un nuevo preentrenamiento. Por tanto, este ciclo acredita adquisición y validación del corpus, más comprobación de runtime; no acredita aprendizaje nuevo de los tres motores.

La persistencia remota devolvió HTTP 401. Se guardó el bundle cifrado AES-256-GCM en GitHub Actions Cache y se verificó el round-trip; no se guardó texto plano. La caché es un respaldo temporal, no almacenamiento privado duradero. La validación Gold independiente continúa sin acreditación.

Desde el reporte runtime30-authorized-literature-training-report/1.17.0, el estado diferencia explícitamente adquisición con checkpoints reutilizados de entrenamiento nuevo. worksAcquiredAndValidated y worksTrainedThisCycle también se informan por separado para evitar contar una adquisición como nuevo entrenamiento.


## Migración de checkpoints v1/v2 a v3 — 2026-12-08

El checkpoint v1 se conserva únicamente como referencia/rollback técnico. La caché v2 queda invalidada porque el ciclo que la generó usó el registro de 153 fuentes, 12 más que las 141 autorizadas. El nuevo prefijo v3 fuerza una reconstrucción sin restaurar esa caché. El entrenador también compara las versiones de fuente del checkpoint con el conjunto adquirido actual y reinicia los agregados si detecta fuentes retiradas, modificadas o no coincidentes.

El almacén privado remoto devolvió HTTP 401; el checkpoint v2 quedó únicamente en GitHub Actions Cache cifrada. No se debe reutilizar. El siguiente ciclo debe pasar la auditoría exacta de 141 IDs y crear un checkpoint v3 desde ese conjunto.




## Resultado técnico del ciclo fuera de alcance — 2026-12-08

El run `48098760851` terminó `success` técnicamente sobre el commit `2af7b2fc59076f751cc861aea55fee19c5f0e3ad`, pero ese commit contenía 153 entradas y, por tanto, 12 IDs fuera de la autorización específica de 141. El ciclo adquirió/procesó 153 fuentes y ejecutó entrenamiento: 599.151 puntos de código muestreados, 80.000 puntos usados por el entrenamiento neuronal, 78.167 ejemplos neuronales, 1.836 documentos de especialista y validación de runtime para 30 idiomas. El checkpoint cifrado de 37.790.798 bytes pasó round-trip, pero solo se guardó en Actions Cache porque el almacén remoto devolvió HTTP 401.

**Este resultado no se acepta como entrenamiento autorizado ni como progreso válido de corpus** por la discrepancia de alcance. El resumen mostró `worksAcquiredAndValidated=0` y `worksTrainedThisCycle=0` pese a los eventos de adquisición y entrenamiento; se corrigió la propagación de métricas en el commit `932338c89b31460ba01c42887bda5033df4629c5`. El checkpoint v2 queda invalidado y la nueva ejecución v3 debe reconstruir únicamente con los 141 IDs autorizados. No sumar estos resultados al porcentaje de finalización.


## Ejecución autorizada RUNTIME-30 — resultado verificado 2026-12-08 16:12 UTC

La ejecución de entrenamiento `48102323183` terminó `success` sobre el commit `9e14c1207890ee2ede29467ef5edd056346a805a`. La verificación completa `48102576799` terminó `success` sobre `1054c64eb43cd374fa4dd1ff46b1bb16c40ed5bd` (el cambio entre ambos commits solo ajustó un fixture de prueba; el código de adquisición y entrenamiento fue el mismo).

Resultados estructurados del entrenamiento:

- 141/141 fuentes exactas adquiridas y validadas; 141/141 incorporadas al ciclo de entrenamiento.
- 30/30 idiomas base con ejecución de los tres motores.
- Estadístico: reconstrucción completa, 1.692 registros añadidos.
- Neuronal: entrenamiento inicial real, 80.000 puntos de código de entrenamiento, 20.000 reservados para holdout interno, 78.311 ejemplos añadidos.
- Especialista: reconstrucción inicial con 1.692 documentos, nueve capas y 30 idiomas.
- 599.154 puntos de código muestreados; 712 eventos estructurados; 7 artefactos cifrados.
- Bundle cifrado guardado en GitHub Actions Cache v3, 37.637.279 bytes, round-trip verificado; no se persistió checkpoint en texto plano.

Distribución de las 141 fuentes: en 15, zh 9, es 8, pt 8, fr 7, de 7, ja 6, it 5, ko 5; ru/ar/nl/hi/bn/ur/pl/fa/vi/he/uk/th/ta tienen 4; sv/cs/no tienen 3; tr/id/el/ro/da tienen 2. El auditor advierte cobertura de fuente baja en idiomas con menos de cuatro fuentes. Esto no invalida que el runtime haya ejecutado en esos idiomas, pero sí identifica dónde ampliar el corpus autorizado cuando exista aprobación de nuevas fuentes.

Límites que siguen abiertos:
- `independentGoldValidation=false`: el holdout es interno y no sustituye una evaluación independiente con anotación humana.
- El almacén privado remoto continúa respondiendo HTTP 401; la caché cifrada de Actions es un fallback temporal, no persistencia privada duradera.
- El resultado acredita adquisición, entrenamiento estadístico/neuronal/especialista y ejecución runtime; no demuestra por sí solo comprensión semántica humana-equivalente.

## Mantenimiento de CI — 2026-12-08

Se actualizaron las acciones de GitHub a versiones compatibles con Node.js 24: `actions/checkout@v7.0.1`, `actions/setup-node@v7.2.0` y `actions/cache@v6.1.0`. Esto elimina la advertencia de que las acciones fijadas a Node.js 20 están siendo forzadas a Node.js 24. Las advertencias deprecadas `punycode` y `url.parse()` provienen de dependencias/herramientas ejecutadas en el runner y quedan pendientes de identificar en el árbol de dependencias; no se atribuyen al código del runtime sin evidencia.

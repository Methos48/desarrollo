# RUNTIME-30 — candidatos regionales Common Voice CC0

**Fecha:** 2026-12-10  
**Rama:** `main`  
**Descubrimiento:** [Common Voice live CC0 discovery run](https://github.com/Methos48/desarrollo/actions/runs/48588852463)  
**Estado:** metadatos oficiales auditados; no descargados, no incorporados a allowlist y no entrenados.

## Resultado del catálogo

El descubridor consultó el catálogo público de Mozilla Data Collective, verificó los registros de detalle y los metadatos Croissant y aceptó solo la versión y el tipo de tarea esperados, la locale exacta y `CC0-1.0`.

| Release | Datasets verificados | Idiomas base con metadatos | Locales regionales exactos |
|---|---:|---:|---:|
| Common Voice Scripted Speech 27.0 | 33 | 30/30 | 6 |
| Common Voice Spontaneous Speech 5.0 | 11 | 11/30 | 2 |

Los resultados son candidatos de metadatos. El propio registro automatizado conserva `acquisitionStatus=not-acquired` y `trainingStatus=not-trained`; no se descargó audio ni texto. La lista completa y los metadatos íntegros se conservaron en los artefactos de las dos matrices del workflow.

### Locales regionales encontrados

Scripted 27.0 encontró `zh-CN`, `zh-TW`, `zh-HK`, `sv-SE`, `nb-NO` y `nn-NO`. Spontaneous 5.0 encontró `zh-CN` y `el-CY`.

Comparados con la fotografía de allowlist de 156 fuentes y el catálogo de 67 variantes:

- Ya existía cobertura exacta para `zh-CN`, `sv-SE`, `nb-NO` y `nn-NO`.
- Los tres candidatos de nueva cobertura son **`zh-TW`, `zh-HK` y `el-CY`**.
- `zh-CN` es una locale del idioma base chino que ya tiene fuente exacta; no representa una cuarta variante nueva.

Si los tres nuevos candidatos superan las auditorías posteriores y se autorizan individualmente, la cobertura potencial cambiaría de 19/67 a 22/67 (32,8 %). Hasta completar esas puertas, el contador oficial sigue en **19/67 (28,4 %)**.

## Candidatos nuevos que requieren adaptación y revisión

| Locale | Release / variedad declarada | Dataset ID | Tamaño publicado | SHA-256 publicado |
|---|---|---|---:|---|
| `zh-TW` | Scripted 27.0 — Chinese (Taiwan), Taiwan Mandarin `cmn-TW` | `cmu5wkw5i00c6o107jnm3t51u` | 3.173.160.333 bytes | `96615945c476f795e03b666d1793b5e7fa8f080bfe92cb73c54fcf6254e2b094` |
| `zh-HK` | Scripted 27.0 — Chinese (Hong Kong); variedad oral aún requiere confirmación | `cmu5wp2bp00dgnq07ylmgbnrz` | 3.679.906.628 bytes | `4e2deec11bd06e9401675dc1bc1d082f591296571f47a6af3f750f626848dc0e` |
| `el-CY` | Spontaneous 5.0 — Cypriot Greek | `cmu5n1iaw00tjmi07dcx96c1m` | 221.762.469 bytes | `b04d30caaa1a354b10a8ee5c7a3f5814dad05e6de062160f998beabadc05b217` |

Estos hashes y tamaños proceden de los metadatos públicos de MDC; **no son hashes de bytes descargados y verificados por RUNTIME-30**. Las fichas publican licencia CC0-1.0. Las fichas de `zh-TW` y `zh-HK` declaran el uso previsto para ASR, CALL y revitalización lingüística; `el-CY` declara 1.217 transcripciones validadas de 1.221 transcritas y 10,37 horas de voz. No se atribuye a estos números calidad de anotación humana independiente para la evaluación de comprensión narrativa.

## Restricciones y diseño seguro de incorporación

Mozilla indica que las frases y grabaciones de Common Voice se publican bajo CC0, pero los datasets incluyen condiciones específicas: no intentar determinar la identidad de los hablantes y no volver a alojar ni redistribuir los paquetes. Esas condiciones se mantienen aunque se acepte CC0.

RUNTIME-30 no tiene un motor ASR. Por eso estos paquetes **no deben enviarse al entrenador literario como si fueran obras de texto ni los archivos MP3 se deben procesar como entradas de texto**. La única ruta que puede estudiarse para mejorar el conocimiento lingüístico escrito es un adaptador independiente, limitado a los ficheros de transcripción/tabla de frases validadas de cada archivo oficial:

1. Descargar solo por el canal oficial MDC, verificar versión, ID, licencia, fichero, tamaño y SHA-256 contra la ficha exacta.
2. Inspeccionar el inventario del archivo antes de extraer. Identificar de forma inequívoca los ficheros de transcripción validados; no asumir nombres, columnas ni ubicación.
3. Extraer exclusivamente texto validado y los campos mínimos `sentence_id`, locale exacta, procedencia de la frase y estado de validación. Excluir MP3, rutas de audio, speaker IDs, acentos asociados a personas, edad, género, demografía y cualquier dato que pueda facilitar identificación.
4. Mantener el archivo completo y los textos temporales en almacenamiento privado efímero, con permisos restrictivos. Borrar el archivo descargado y los temporales al completar extracción y auditoría. No publicar, volver a alojar ni redistribuir el dataset.
5. Comprobar texto no vacío, locale, script Unicode esperado, duplicados, frases repetidas y procedencia. Rechazar frases sin estado validado y cualquier fila con campos no previstos.
6. Registrar una nueva autorización por dataset y por artefacto textual, incluyendo licencia, derechos, ID, versión, hash y adaptador de extracción. No editar automáticamente los 156 IDs actuales.
7. Separar por fuente/sentencia el holdout y evitar que las mismas frases aparezcan en entrenamiento y evaluación. Las 30 obras de holdout literario permanecen aparte.
8. Evaluar el cambio en el idioma y locale exactos antes de aumentar la cobertura oficial o contar aprendizaje nuevo.

**Bloqueo específico `zh-HK`:** la ficha de MDC identifica Chinese (Hong Kong). Sus ejemplos públicos muestran vocabulario coloquial cantonés (por ejemplo, `唔係`), por lo que no se debe asignar ese material al modelo base `zh` (mandarín). Mantenerlo separado hasta que el catálogo soporte una etiqueta de cantonés/Yue y exista una decisión de alcance lingüístico. La etiqueta geográfica no equivale a mandarín.

**Bloqueo de alcance:** los modelos actuales predicen caracteres y señales distribucionales de texto; no realizan reconocimiento de voz. El uso del audio requeriría una arquitectura ASR independiente, un objetivo nuevo y una evaluación acústica propia, fuera de este cambio.

## Procedencia

- [MDC — Common Voice Scripted Speech 27.0 Chinese (Taiwan)](https://mozilladatacollective.com/datasets/cmu5wkw5i00c6o107jnm3t51u)
- [MDC — Common Voice Scripted Speech 27.0 Chinese (Hong Kong)](https://mozilladatacollective.com/datasets/cmu5wp2bp00dgnq07ylmgbnrz)
- [MDC — Common Voice Spontaneous Speech 5.0 Cypriot Greek](https://mozilladatacollective.com/datasets/cmu5n1iaw00tjmi07dcx96c1m)
- [Common Voice — Your data and the dataset / CC0 sentences](https://common-voice.github.io/common-voice-docs/en/datasets/data-rights/)
- [Common Voice — dataset access and no-speaker-identification rule](https://common-voice.github.io/common-voice-docs/en/datasets/)
- [Common Voice v27 / spontaneous v5 release announcement](https://discourse.mozilla.org/t/common-voice-scripted-speech-v27-0-and-spontaneous-speech-v5-0-released/149490)

# Revisión de candidato — Common Voice Turkish Scripted Speech 27.0

Fecha: 2026-12-12  
Proyecto: RUNTIME-30  
Locale: `tr`  
Estado: **candidato identificado; no descargado, no adquirido, no autorizado para entrenamiento**

## Identidad y evidencia oficial

- Dataset: Common Voice Scripted Speech 27.0 — Turkish.
- Dataset ID: `cmu5wkah500c2o10719lem8m8`.
- Locale: `tr`; escritura turca latina.
- Release: `cv-corpus-27.0-2026-09-11`; publicado el 2026-09-17.
- Licencia de paquete y frases declarada: CC0-1.0.
- Archivo de paquete de la ficha: `common-voice-scripted-speech-27-0-turkis-b14760fe.tar.gz`, 2.79 GB.
- Frases en la ficha: 413.922; validadas: 410.411; no validadas: 3.511.
- Miembro de texto esperado en Scripted Speech 27.0: `validated_sentences.tsv`.

La ficha oficial declara 126.794 clips, 1.840 hablantes y 135,77 horas de grabación (130,22 horas validadas). Todo audio, identificadores de clips, rutas, IDs de hablante y campos demográficos quedan fuera del alcance de RUNTIME-30. No se debe intentar identificar hablantes ni volver a alojar o redistribuir el paquete.

## Riesgo de procedencia que requiere resolver

La ficha indica que la columna `source` debe conservarse para las frases y que el corpus de frases se originó en varias familias:

- Wikipedia: 348.494 (85,0 %).
- Sentence collector: 47.746 (11,6 %).
- SETimes: 5.077 (1,2 %).
- Otras fuentes: 8.834 (2,2 %).

Aunque Mozilla declara CC0-1.0 para el dataset y sus frases, el pipeline del proyecto exige conservar la procedencia por fila y confirmar que cada origen incluido está cubierto por el permiso/licencia aplicable. No se debe asumir que la licencia de la colección resuelve automáticamente todos los derechos del material subyacente. La revisión debe aislar las filas de origen no verificado y excluirlas; nunca degradar o borrar el campo `source` antes de completar esa revisión.

## Ruta técnica existente

El extractor `scripts/extract-runtime30-common-voice-text.mjs` ya reconoce el miembro exacto `validated_sentences.tsv` para Scripted Speech 27.0. El extractor conserva solo texto y metadatos mínimos; descarta campos que puedan identificar hablantes y produce un candidato privado que explícitamente no crea entrada en la allowlist ni autoriza entrenamiento.

Para pasar a adquisición se necesitan, como mínimo:

1. Descarga legítima del paquete desde Mozilla Data Collective con el acceso aceptado por el titular; no sortear autenticación ni términos.
2. Verificación de la identidad exacta del archivo, bytes y SHA-256 frente a los datos de descarga obtenidos del canal oficial.
3. Extracción exclusiva de `validated_sentences.tsv` a un almacenamiento privado; el archivo original, MP3 y demás campos no se conservan ni se suben a Git.
4. Revisión de `source` por fila, idioma, script, duplicados, frases retiradas, contenido personal/sensible y solapamiento con la fuente Turkish Common Voice sentence collector ya adquirida.
5. Separación por fuente para que todo el conjunto de texto turco se asigne íntegramente a train o a holdout, nunca a ambos.
6. Autorización individual exacta en el registro y snapshot de fuentes del proyecto, pruebas de la política canónica y entrenamiento nuevo.
7. Holdout independiente y mejora métrica antes/después sin regresión en turco ni en los otros 29 idiomas.

Hasta entonces, el dataset no se cuenta en la adquisición, la diversidad de fuentes, los cambios de parámetros ni el progreso de RUNTIME-30.

## Referencias oficiales

- Ficha MDC: https://mozilladatacollective.com/datasets/cmu5wkah500c2o10719lem8m8
- Reglas de acceso y no identificación de hablantes: https://common-voice.github.io/common-voice-docs/en/datasets/
- Derechos del texto y CC0: https://common-voice.github.io/common-voice-docs/en/datasets/data-rights/
- Extractor ya existente: `1/scripts/extract-runtime30-common-voice-text.mjs`

# RUNTIME-30 — oportunidad de corpus Mozilla Common Voice 2026

Fecha de revisión: 2026-12-11  
Alcance: adquisición potencial para los 30 idiomas base; no significa que los datos hayan sido descargados, validados o entrenados.

## Hallazgo verificable

Mozilla anunció el 18 de septiembre de 2026 la disponibilidad de:

- **Common Voice Scripted Speech 27.0**: 295 idiomas, 32.349.999 clips y aproximadamente 42.593 horas de audio.
- **Common Voice Spontaneous Speech 5.0**: 80 idiomas y 89.754 clips; 302 horas cuentan con transcripciones validadas.

El catálogo de Mozilla Data Collective publica entradas de Scripted 27.0 con licencia **CC0-1.0** para idiomas que incluyen turco, ucraniano, urdu, árabe, tailandés, vietnamita y tamil. El catálogo también publica turco y tailandés en Spontaneous 5.0, y español en Spontaneous 5.0. Los tamaños publicados en el catálogo observado incluyen:

| Versión/idioma | Tamaño publicado |
|---|---:|
| Scripted 27.0 — turco | 2,79 GB |
| Scripted 27.0 — ucraniano | 2,67 GB |
| Scripted 27.0 — urdu | 5,79 GB |
| Scripted 27.0 — árabe | 3,30 GB |
| Scripted 27.0 — tailandés | 8,38 GB |
| Scripted 27.0 — vietnamita | 462,06 MB |
| Scripted 27.0 — tamil | 8,58 GB |
| Spontaneous 5.0 — turco | 5,85 MB |
| Spontaneous 5.0 — tailandés | 1,58 MB |
| Spontaneous 5.0 — español | 32,55 MB |

Los tamaños del catálogo son tamaños de dataset, no cantidades de texto útil. No deben convertirse en puntos de entrenamiento ni compararse directamente con el presupuesto de puntos de código.

## Condiciones de acceso y límites

Desde Common Voice 23.0, Mozilla indica que los datasets se descargan exclusivamente desde Mozilla Data Collective (MDC). El catálogo público y el metadato Croissant pueden consultarse sin autenticación, pero la creación de una descarga requiere una clave API y que la cuenta ya haya completado su perfil, aceptado los términos del dataset y satisfecho cualquier condición adicional de acceso. La aceptación de términos se hace en la interfaz web, no por la API.

La documentación de MDC especifica que:
- las llamadas autenticadas usan `Authorization: Bearer <API_KEY>`;
- la descarga de datasets y la descarga de muestras son operaciones autenticadas;
- el catálogo público expone identificador/slug, locale, licencia, tarea, formato, tamaño, checksum y condiciones de precio;
- el límite documentado de descargas es de siete datasets por día para cuentas gratuitas, veinte para Pro y sin límite para Enterprise.

No se debe asumir que cada dataset es gratuito porque su licencia sea CC0. **Licencia de contenido y precio/acceso de descarga son campos distintos** y se verifican por identificador exacto.

## Cómo convertir la oportunidad en una fuente RUNTIME-30 autorizada

Antes de editar la allowlist o habilitar entrenamiento, cada archivo candidato debe superar todos estos pasos:

1. Consultar el catálogo y capturar el identificador inmutable, locale exacto, versión, organización, checksum, tamaño, licencia CC0-1.0, formato, precio y URL del recurso.
2. Revisar la ficha Croissant y el archivo descargado. El catálogo observado anuncia formato MP3, por lo que no se puede presuponer que el archivo distribuya las transcripciones TSV/CSV esperadas por el motor de texto. Inspeccionar el manifiesto del archivo y localizar la tabla de transcripciones y sus particiones antes de implementar el lector.
3. Aceptar los términos requeridos en MDC mediante la cuenta autorizada. No almacenar claves API, tokens, URLs firmadas ni credenciales en Git, documentación pública, logs o checkpoints.
4. Descargar por el endpoint oficial con reanudación por rangos; verificar checksum y tamaño del archivo original antes de extraer o leer registros.
5. Ingerir solo transcripciones de la lengua exacta, nunca el inglés paralelo, audio, identidad del hablante ni metadatos personales. Mantener el límite de registros por idioma, privacidad, normalización Unicode, deduplicación entre fuentes, validación de texto y separación de holdout. Eliminar nombres/ids de hablantes y cualquier columna personal.
6. Guardar provenance y hash del original, hash de texto normalizado, versión, fecha, licencia, términos/condiciones de uso y el proceso de transformación en el ledger privado de adquisición.
7. Añadir las fuentes al registro maestro, registro de autorización y pruebas de auditoría de forma coordinada. La compilación, las pruebas de ingestión y el preflight deben pasar antes de habilitar el ciclo de entrenamiento.

La licencia CC0 del dataset no sustituye los filtros de datos personales, la validación de texto ni el requisito de comprobar las condiciones del registro de MDC. No se deben usar transcripciones espontáneas como holdout si aparecen en el corpus de entrenamiento o en otra versión de la fuente.

## Decisión actual

**Candidato aprobado para investigación; aún no autorizado para ingestión automática ni entrenamiento.** La evidencia pública prueba que las versiones existen y que el catálogo publica CC0-1.0 para los locales mencionados. Todavía faltan: acceso aceptado en MDC, ficha exacta por locale, checksum/archivo descargable, inspección del manifiesto y prueba de que el paquete contiene transcripciones de texto legibles y no solo audio.

No se alteró la allowlist de 162 fuentes, no se cambiaron filtros, y no se contabilizaron clips, gigabytes ni horas como aprendizaje. Esta es una oportunidad real de adquisición pendiente de verificación de artefacto, no un incremento ya conseguido.

## Referencias oficiales

- Common Voice — anuncio de Scripted Speech 27.0 y Spontaneous Speech 5.0 (18-09-2026): https://discourse.mozilla.org/t/common-voice-scripted-speech-v27-0-and-spontaneous-speech-v5-0-released/149490
- Catálogo Common Voice / Mozilla Data Collective: https://commonvoice.mozilla.org/bas/datasets
- Documentación de datasets Common Voice y disponibilidad exclusiva en MDC desde la versión 23.0: https://common-voice.github.io/common-voice-docs/en/datasets/
- API de Mozilla Data Collective, endpoints de catálogo, metadatos, autenticación, descarga y límites: https://mozilladatacollective.com/api-reference/docs

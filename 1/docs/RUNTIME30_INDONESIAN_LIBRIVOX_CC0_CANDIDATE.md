# RUNTIME-30 — candidato CC0 para indonesio (LibriVox-Indonesia)

**Estado: candidato documentado; NO integrado en la allowlist ni consumido por entrenamiento.**

## Identificación

- Dataset: LibriVox-Indonesia read audiobooks, seven languages of Indonesia.
- Steward/publicador: University of Hawaii at Manoa, mediante Mozilla Data Collective.
- Dataset ID: `cmwcnachv003007o1frm0lclz`.
- Licencia declarada para el paquete: `CC0-1.0`.
- Release: 2026-11-11.
- Archivo publicado: `librivox-indonesia-read-audiobooks-seven-04fcf196.tar.gz`.
- Tamaño publicado: 277.82 MB.
- SHA-256 del paquete declarado por el catálogo: `0ce3954f4ae098660c01aba65de3fc4290a273ee84376293b828954319a450b2`.
- Contenido declarado: 7.061 clips, 8,68 horas, MP3 originales y `manifest.tsv` con archivo, duración y transcripción.
- Idiomas declarados: indonesio, javanés, balinés, sundanés, acehnés, minangkabau y bugis.

## Evidencia y límites

- Ficha del dataset y licencia: https://mozilladatacollective.com/datasets/cmwcnachv003007o1frm0lclz
- La ficha indica que las grabaciones LibriVox proceden de libros de dominio público y que el paquete se redistribuye bajo CC0 1.0.
- La ficha publica el SHA-256 del paquete y señala que incluye un datasheet, licencia y sumas SHA-256 por archivo.
- La ficha menciona atribución a los creadores originales como crédito requerido/recomendado por el publicador; conservar esos créditos en el registro de procedencia aunque la licencia indicada sea CC0.
- La colección incluye varios idiomas regionales de Indonesia: no tratar todos los registros como indonesio. El adaptador debe filtrar por idioma explícito y rechazar etiquetas desconocidas.
- Es un recurso de voz/transcripción para ASR. Sus frases pueden ayudar a cobertura ortográfica y textual del indonesio, pero no sustituyen corpus literario ni validación semántica/sintáctica independiente.
- La ficha identifica el subconjunto como `train split`; no reutilizarlo como evaluación independiente.

## Puerta de integración pendiente

Antes de autorizar su adquisición en RUNTIME-30:

1. Obtener el paquete desde la ficha oficial y comprobar el SHA-256 completo.
2. Extraer en directorio temporal con límites de tamaño, número de archivos y rutas seguras; eliminarlo al terminar.
3. Verificar `LICENSE`, `DATASHEET.md`, manifiesto y SHA-256 de cada archivo.
4. Verificar en muestras de transcripciones las etiquetas de idioma y el idioma real; mantener solo `id` para el objetivo indonesio.
5. Implementar adaptador de manifiesto TSV con allowlist exacta del dataset ID, versión y hash.
6. Añadir tests de integridad, traversal, límites, idioma y limpieza temporal.
7. Mantener el corpus separado de holdouts y de evaluación humana independiente.

No añadirlo al registro autorizado ni afirmar que está entrenado hasta completar estas comprobaciones y los tests del adaptador.

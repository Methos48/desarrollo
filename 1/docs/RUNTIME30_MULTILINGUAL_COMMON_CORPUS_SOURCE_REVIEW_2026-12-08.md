# RUNTIME-30 — revisión de Common Corpus multilingüe

Fecha: 2026-12-08  
Repositorio: `Methos48/desarrollo`, rama `main`, carpeta `1/`.

## Decisión

**Candidato de alta prioridad para adquisición selectiva; no está incorporado a la allowlist ni se ha adquirido/entrenado.**

Common Corpus de Pleias es relevante para acelerar la cobertura textual de varios idiomas: su ficha describe 2,27 billones de tokens, 33 idiomas con más de mil millones de tokens y metadatos por documento que incluyen identificador, colección, licencia, fecha, título, creador, idioma, recuentos y texto. Sin embargo, el corpus completo NO cumple automáticamente la política de RUNTIME-30: incluye documentos con licencias diversas, no solo CC0 o dominio público. La propia ficha permite filtrar subconjuntos por tipo de apertura/licencia. Por ello solo puede evaluarse un subconjunto documento por documento cuya licencia y procedencia demuestren CC0-1.0 o dominio público verificable.

## Fuentes primarias

- Dataset y ficha: https://huggingface.co/datasets/PleIAs/common_corpus
- Paper técnico asociado: https://arxiv.org/abs/2410.22587
- Ficha indica que Common Corpus integra colecciones de libros, prensa, ciencia, gobierno/legal, web y datos semánticos; los metadatos incluyen licencia y URL original en la mayoría de los documentos.
- La ficha declara que se ha intentado eliminar PII principalmente mediante Presidio y filtros adicionales, pero esto no sustituye el filtro independiente y multilingüe exigido por RUNTIME-30.

## Evaluación por política del proyecto

- **Cobertura potencial:** alta para idiomas de recursos abundantes y medios, con expansión declarada a chino, japonés, árabe, coreano e hindi. La ficha no prueba por sí sola una cuota suficiente para cada uno de los 30 idiomas de RUNTIME-30.
- **Licencias:** mixtas. Rechazar cualquier documento CC BY, CC BY-SA, MIT, licencia abierta con atribución u otra licencia distinta de CC0-1.0/dominio público verificable. No inferir que el conjunto completo es CC0 por estar alojado en Hugging Face.
- **Procedencia:** conservar el identificador, URL original, colección, editor/autor, fecha, licencia y evidencia por documento. Rechazar filas sin evidencia suficiente.
- **Privacidad:** la eliminación de PII descrita por el publicador es una medida de curación, no una garantía. Aplicar auditoría adicional sensible al idioma y excluir documentos con PII o datos sensibles.
- **Integridad:** fijar revisión/commit exacto del dataset, nombres y SHA-256 de shards, manifiesto de documentos seleccionados y SHA-256 de cada salida procesada.
- **Acceso:** respetar la licencia y los términos de distribución de Hugging Face y de las fuentes originales; no copiar ni redistribuir el conjunto completo. Obtener solo shards/filas necesarios.

## Ruta técnica propuesta

1. Fijar commit exacto del dataset y estudiar esquema real de shards y particiones sin descargar el corpus completo.
2. Generar un manifiesto de candidatos con campos originales preservados.
3. Filtrar estrictamente por licencia CC0-1.0 o dominio público verificable; un valor ausente, ambiguo o agregado implica rechazo.
4. Normalizar BCP-47/ISO 639 y validar idioma con detector independiente; registrar por separado lengua base y variante.
5. Auditar PII/secretos con detectores multilingües y muestreo humano; rechazar documento completo si la privacidad no puede establecerse.
6. Deduplicar por hash y similitud; particionar por obra/fuente para impedir fuga entre entrenamiento y holdout.
7. Ejecutar piloto pequeño y reproducible; guardar únicamente metadatos, hashes, métricas y checkpoints cifrados, no texto privado ni dumps de corpus en logs/artefactos públicos.
8. Antes de activar, ampliar el auditor de allowlist con un tipo de fuente específico y pruebas que exijan evidencia de licencia y procedencia por documento. Nunca permitir una excepción general al corpus.

## Estado verificable

| Etapa | Estado |
|---|---|
| Ficha externa revisada | Sí |
| Potencial multilingüe identificado | Sí |
| Licencia global uniforme CC0 | No |
| Subconjunto CC0/PD por documento extraído y verificado | No |
| Privacidad auditada por RUNTIME-30 | No |
| Manifiesto y hashes del piloto | No |
| Fuente activa en allowlist | No |
| Adquisición o entrenamiento con este corpus | No |

No contabilizar este candidato como fuente registrada en allowlist, adquirida, procesada, entrenada ni como validación de comprensión lingüística.

## Referencias

- Pleias, Common Corpus dataset card: https://huggingface.co/datasets/PleIAs/common_corpus
- Mozilla Common Voice no se mezcla con esta fuente; sus propios términos y condiciones de acceso se documentan por separado.

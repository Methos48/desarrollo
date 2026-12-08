# RUNTIME-30 — revisión de LibriVox-Indonesia y adquisición desde Mozilla Data Collective

Fecha de revisión: 2026-12-08  
Repositorio/proyecto: `Methos48/desarrollo`, rama `main`, carpeta `1/`.

## Resumen ejecutivo

Se identificó una distribución reciente del subconjunto LibriVox-Indonesia en Mozilla Data Collective (MDC), publicada el 2026-11-11 por University of Hawaii at Manoa. La ficha de MDC declara CC0-1.0, 7.061 clips, 8,68 horas, 277,82 MB, siete idiomas y un manifiesto TSV con transcripciones y hashes SHA-256 por archivo.

La distribución cubre indonesio (`ind`) y seis idiomas adicionales (acehnés, balinés, bugis, minangkabau, javanés y sundanés). Para RUNTIME-30 solo el material etiquetado inequívocamente como indonesio podría contar para la lengua objetivo; los otros seis idiomas no forman parte de la lista de 30.

## Fuentes primarias y condiciones

- Ficha oficial de distribución MDC: https://mozilladatacollective.com/datasets/cmwcnachv003007o1frm0lclz
- Dataset upstream: https://huggingface.co/datasets/indonesian-nlp/librivox-indonesia
- Términos y FAQ de MDC: https://community.mozilladatacollective.com/faq-what-are-the-main-points-of-the-mdc-terms-of-use/
- Dataset ID: `cmwcnachv003007o1frm0lclz`
- Publicación: 2026-11-11
- Licencia declarada por MDC: CC0-1.0; la ficha pide atribuir a los creadores originales.
- Paquete: `librivox-indonesia-read-audiobooks-seven-04fcf196.tar.gz`
- Tamaño publicado: 277,82 MB
- SHA-256 del paquete publicado: `0ce3954f4ae098660c01aba65de3fc4290a273ee84376293b828954319a450b2`
- Contenido descrito: 7.061 clips, 8,68 horas, MP3 y `manifest.tsv`; se excluyeron clips de más de 30 segundos de la selección usada por el publicador, pero el paquete incluye archivos originales.
- La ficha upstream de Hugging Face declara Public Domain/CC0, pero deja “Personal and Sensitive Information” como “More Information Needed” y también deja incompleta la información sobre curación/anotadores.

MDC establece que cada dataset se rige por su licencia y las restricciones adicionales de su datasheet; la condición más restrictiva prevalece. MDC no garantiza la exactitud, integridad ni legalidad de los datasets. Su FAQ también indica que la recuperación automatizada debe utilizar la API pública de MDC con credenciales creadas en la plataforma; no se permite scraping u otros mecanismos automatizados de acceso. Tampoco se permite rehostear o redistribuir los datasets más allá de lo que autoricen la licencia y las condiciones adicionales.

## Decisión para RUNTIME-30

**Candidato prioritario para auditoría de indonesio; NO incorporado aún a la allowlist activa y NO entrenado.**

La declaración CC0 y la publicación del manifiesto con hashes hacen que sea un candidato más concreto que fuentes sin archivos descargables o sin prueba de integridad. Sin embargo, no se debe tratar la declaración de licencia como sustituto de la auditoría de privacidad: la ficha upstream no completa el apartado de información personal/sensible. La regla del proyecto exige resolver ese punto antes de adquirir o procesar contenido.

## Pasos necesarios antes de habilitar ingestión

1. Crear credenciales de MDC por el propietario del proyecto y descargar únicamente mediante la API pública oficial, respetando las condiciones de la plataforma. Nunca almacenar ni compartir credenciales en el repositorio o en el chat.
2. Obtener el datasheet, el paquete y su manifiesto; verificar el SHA-256 de paquete publicado antes de extraerlo.
3. Comprobar los hashes por archivo del manifiesto y conservar la procedencia exacta, versión, fecha, licencia, atribución solicitada y prueba de acceso.
4. Auditar `manifest.tsv` y el contenido de las transcripciones para excluir datos personales, identificadores, información sensible y segmentos anómalos. La ausencia de marcas de PII en metadatos no equivale a una revisión de contenido.
5. Filtrar exclusivamente filas con etiqueta `ind` exacta y rechazar etiquetas ambiguas/no mapeadas; no mezclar los seis idiomas regionales adicionales con indonesio.
6. Separar por obra/libro antes de construir entrenamiento y holdout, evitando que clips de la misma obra filtren contenido entre particiones.
7. Ejecutar un piloto limitado, registrar recuentos y hashes, no imprimir transcripciones ni persistir texto bruto en logs, artefactos públicos o Git.
8. Solo después de superar las verificaciones anteriores, proponer una entrada nueva en la allowlist y ejecutar la auditoría de registro y el ciclo cifrado.

## Métricas que deben permanecer separadas

- Fuente candidata revisada: sí.
- Licencia CC0 declarada por el distribuidor: sí, pendiente comprobar datasheet/condiciones junto con el paquete.
- Archivo descargado y hash verificado: no.
- Auditoría de privacidad completada: no.
- Filas indonesias validadas: no.
- Fuente añadida a allowlist: no.
- Adquisición/entrenamiento efectivo RUNTIME-30: no.
- Evaluación Gold humana independiente: no.

No contar este candidato como fuente activa, adquirida, entrenada ni como evidencia de comprensión hasta completar cada etapa.

## Fuentes y evidencia

- Mozilla Data Collective, ficha del conjunto y SHA-256 del paquete: https://mozilladatacollective.com/datasets/cmwcnachv003007o1frm0lclz
- Hugging Face, ficha upstream y apartado incompleto de información personal/sensible: https://huggingface.co/datasets/indonesian-nlp/librivox-indonesia
- Mozilla Data Collective, condiciones de acceso, API, licencias y redistribución: https://community.mozilladatacollective.com/faq-what-are-the-main-points-of-the-mdc-terms-of-use/

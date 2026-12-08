# RUNTIME-30 — auditoría rápida de nuevos corpus CC0 / dominio público

Fecha de revisión: 2026-12-08  
Estado: **candidatos investigados; ninguno de los siguientes se incorpora todavía a la allowlist ni se declara entrenado.**

La política de integración sigue siendo estricta: CC0 1.0 o dominio público verificable para los textos subyacentes, fuente/versionado fijados, hash, idioma comprobado, procedencia y pruebas de adquisición. Una licencia de empaquetado no sanea derechos de terceros sobre textos incluidos.

## Candidato turco: MaCoCu-tr 2.0

- Catálogo: https://b2find.eudat.eu/dataset/f9c2bbd9-e6d4-5d6c-a8ce-800ee722f742
- Identificador persistente: http://hdl.handle.net/11356/1802
- Idioma declarado: Turkish.
- Tipo: corpus web monolingüe.
- Derechos declarados en el registro: CC0-No Rights Reserved (PUB).
- Publicación: 2023.
- Formatos declarados: text/plain y ZIP.
- El catálogo describe dos archivos descargables y enlaza el repositorio CLARIN.

**Evaluación:** es el candidato más prometedor encontrado para aumentar el volumen turco. Antes de integrarlo, hay que descargar el paquete desde el repositorio CLARIN, validar el registro de metadatos original, confirmar CC0 en el paquete exacto, inspeccionar los dos archivos, filtrar únicamente idioma turco, eliminar duplicados/boilerplate y comprobar privacidad y contenido. No asumir que todo el corpus web es literatura ni que su calidad semántica está revisada.

## Candidato danés: open-rdl-books

- Dataset: https://huggingface.co/datasets/chcaa/kb-books
- Idioma declarado: danés (`dan`).
- Licencia declarada: Public Domain / CC0-1.0.
- Fuente: documentos de la Biblioteca Real Danesa, 1750–1930.
- Formato: texto OCR por página e imágenes.
- El dataset advierte que OCR puede contener ruido y que faltan metadatos de autor/título en algunos documentos antiguos.

**Evaluación:** buen candidato para adquisición textual danesa, con un control de calidad OCR obligatorio. Debe fijarse un commit/revisión del dataset y verificar la licencia y los hashes del paquete y de cada archivo. Excluir documentos sin idioma verificable y separar páginas de baja calidad.

## Candidato checo: Czech-PD

- Dataset: https://huggingface.co/datasets/PleIAs/Czech-PD
- Descripción: 1.585 títulos, aproximadamente 259 millones de palabras, procedentes de bibliotecas nacionales e Internet Archive.
- Criterio declarado: obras de autores fallecidos hace más de 70 años y publicaciones anteriores a 1884 para limitar la verificación de derechos.

**Evaluación:** no integrarlo como paquete completo todavía. La descripción acredita un criterio de dominio público, pero falta verificar derechos por obra y edición, derechos de las transcripciones/OCR y condiciones del empaquetado. Puede servir como índice para seleccionar obras individualmente tras revisión.

## Recurso indonesio investigado y exclusión parcial

### Cleanesia

- Dataset: https://huggingface.co/datasets/ripkiiiii/cleanesia
- Declara CC0-1.0, 70.587 documentos y unos 36,4 millones de palabras.
- Mezcla Wikipedia, CulturaX/mC4/OSCAR, documentos legales y comunicados de prensa, incluidos registros sintéticos.

**Decisión:** no incorporar el paquete completo. La licencia declarada del agregado no prueba los derechos de todos los textos subyacentes; mezcla fuentes con licencias y condiciones distintas, además de datos sintéticos. Solo podrían seleccionarse subconjuntos cuya procedencia y licencia de cada documento estén verificadas individualmente.

## Revisión complementaria de riesgo y escala (2026-12-08)

### MaCoCu-tr 2.0 — CC0 confirmado en el registro, pero cuarentena de privacidad

La ficha B2FIND/CLARIN declara CC0 1.0 y describe el corpus como turco monolingüe. Sin embargo, el catálogo europeo asociado informa explícitamente que **hay datos personales** y que la anonimización figura como no especificada. Por tanto, la licencia por sí sola no autoriza a ignorar el riesgo de privacidad.

**Decisión operativa:** mantenerlo fuera de la allowlist de entrenamiento hasta implementar y probar un filtro de privacidad a nivel de documento/párrafo, excluir identificadores y datos personales, registrar las decisiones de filtrado y comprobar que los términos del paquete exacto coinciden con CC0. No almacenar ni enviar el corpus sin procesar a checkpoints, logs o artefactos. La puerta debe fallar de forma cerrada si no se puede evaluar un documento.

### open-rdl-books — apto como candidato, no como descarga integral

La ficha del dataset declara danés, CC0/dominio público y textos OCR de la Biblioteca Real Danesa. También describe ruido OCR en impresos antiguos y manuscritos. La ficha informa una escala aproximada de 2,3 millones de filas y 3,43 TB.

**Decisión operativa:** no descargar el dataset completo. Evaluar primero un subconjunto pequeño de shards de texto, fijar commit exacto y hashes, verificar licencia y metadatos de cada obra, y medir idioma, calidad OCR, duplicados y contenido antes de cualquier entrenamiento. Rechazar páginas vacías, ilegibles o con idioma no confirmado.

### Impacto en cobertura

Estos candidatos pueden ayudar a cubrir turco y danés, pero **no cuentan todavía** como fuentes aprobadas, obras adquiridas, datos entrenados ni mejora demostrada del entendimiento. La aceptación requiere el filtro de privacidad (turco), la selección verificable por obra/shard (danés), trazabilidad completa y pruebas de consumo real por los motores.

## Fuentes de evidencia consultadas

- MaCoCu-tr 2.0 / B2FIND-CLARIN: https://b2find.eudat.eu/dataset/f9c2bbd9-e6d4-5d6c-a8ce-800ee722f742
- open-rdl-books / Royal Danish Library dataset: https://huggingface.co/datasets/chcaa/kb-books
- Czech-PD: https://huggingface.co/datasets/PleIAs/Czech-PD
- Cleanesia: https://huggingface.co/datasets/ripkiiiii/cleanesia
- LibriVox-Indonesia / Mozilla Data Collective (candidato ya documentado): https://mozilladatacollective.com/datasets/cmwcnachv003007o1frm0lclz

## Próximas acciones de integración

1. Obtener primero MaCoCu-tr 2.0 y open-rdl-books desde sus repositorios oficiales, fijando versión/commit y hashes.
2. Construir adaptadores de adquisición pequeños y aislados, sin incorporar material al repositorio.
3. Añadir pruebas con fixtures: hash incorrecto, archivo corrupto, idioma equivocado, licencias ausentes, duplicados, OCR vacío y limpieza temporal.
4. Añadir al registro únicamente las fuentes y archivos que superen todas las comprobaciones.
5. Entrenar con los textos admitidos y comprobar consumo efectivo en los motores; mantener holdouts y evaluación independiente fuera del entrenamiento.

**No se contabilizan estos candidatos como fuentes autorizadas activas, adquiridas ni entrenadas hasta superar la puerta de integración.**

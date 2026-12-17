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


## Auditoría adicional HPLT v3.0 — 2026-12-08

**Resultado: no incorporar a la allowlist de entrenamiento con la evidencia pública disponible.** Aunque la ficha de HPLT muestra una etiqueta CC0 para la distribución, sus términos explican que HPLT no posee los textos subyacentes y que la licencia CC0 cubre únicamente el empaquetado. La propia ficha atribuye los documentos a rastreos de Internet Archive y Common Crawl y exige que el usuario compruebe el cumplimiento de la normativa aplicable. Por tanto, la etiqueta CC0 del paquete no acredita que cada texto web tenga derechos compatibles con la política de RUNTIME-30 (CC0 sobre el texto subyacente o dominio público verificable).

### Valor lingüístico potencial (no equivale a autorización)

La versión 3.0 declara anotación de información personal identificable (PII), procedencia del rastreo, identificación de idioma a nivel de documento y segmento, y shards ordenados por puntuación de calidad. Sus fichas muestran volúmenes considerables para idiomas de interés, entre ellos bengalí, urdu, tamil, persa, árabe y vietnamita. Esto podría ayudar a detectar futuros subconjuntos, pero no autoriza su ingestión.

### Riesgos y puertas pendientes

- La ficha incluye ejemplos con datos personales y offsets PII; no asumir que la anotación elimina los datos ni que todos los documentos están libres de PII.
- La identificación probabilística de idioma y los filtros de calidad no sustituyen una verificación por documento.
- La procedencia web y la etiqueta CC0 de empaquetado no prueban el derecho de reutilización de cada texto subyacente.
- La escala publicada es demasiado grande para una descarga integral y no se debe descargar el corpus completo.

**Decisión:** mantener HPLT v3 fuera de la allowlist de entrenamiento. Solo reconsiderar un subconjunto si existe prueba documental independiente de licencia/dominio público para cada obra o texto, procedencia y revisión de PII, idioma confirmado, hash de shard/archivo y política de exclusión reproducible. Si no se puede demostrar el derecho sobre el texto subyacente, se rechaza aunque la ficha del paquete muestre CC0.

Fuentes oficiales revisadas:
- HPLT Monolingual Datasets 3.0: https://hplt-project.org/datasets/v3.0
- HPLT Datasets 2.0 — términos de uso y limitación expresa de la licencia del empaquetado: https://hplt-project.org/datasets/v2.0
- La ficha v3.0 declara 198 idiomas, origen en Internet Archive/Common Crawl, anotación PII y metadatos de procedencia; sus términos v2.0 dicen expresamente que HPLT no posee los textos y que CC0 se aplica al empaquetado. La auditoría no trata esto como una autorización de los textos individuales.

**Impacto:** HPLT no incrementa el contador de fuentes autorizadas, documentos adquiridos ni datos entrenados. Esta exclusión preserva la política de derechos del proyecto y evita introducir contenido web sin licencia subyacente verificada.


## Harvard Library Public Domain Corpus — evaluación de uso condicionado

- Ficha oficial: https://library.harvard.edu/services-tools/harvard-library-public-domain-corpus
- Escala declarada: alrededor de un millón de libros digitalizados, 350 millones de imágenes de página y 220 mil millones de tokens.
- Cobertura declarada: más de 230 idiomas, con predominio de inglés, alemán y francés.
- Acceso: requiere solicitud y aceptación de términos.
- **Restricción decisiva:** la política de uso limita el corpus a fines no lucrativos, educativos y de investigación. También advierte que el dominio público en Estados Unidos no garantiza dominio público en otros territorios y que pueden existir restricciones de privacidad, publicidad, donantes u otros derechos.

**Decisión RUNTIME-30:** no admitirlo al entrenamiento del producto ni descargarlo como si fuera CC0 universal. Solo podría utilizarse en un entorno de investigación no lucrativo que acepte sus términos y tras revisión individual de jurisdicción, obra y restricciones adicionales. Los metadatos bibliográficos sí se declaran CC0, pero eso no convierte automáticamente los textos en CC0. No cuenta en las fuentes autorizadas activas ni en los datos entrenados.

## Priorización de cobertura del registro actual

El inventario vigente tiene 150 referencias, no 150 corpus descargados. Su distribución evidencia una prioridad de adquisición para los idiomas con menos referencias:

| Idioma base | Referencias |
|---|---:|
| Turco (tr) | 2 |
| Indonesio (id) | 2 |
| Checo (cs) | 3 |
| Ruso (ru), árabe (ar), neerlandés (nl), hindi (hi), bengalí (bn), urdu (ur), polaco (pl), persa (fa), griego (el), hebreo (he), ucraniano (uk), rumano (ro), tailandés (th), tamil (ta) | 4 cada uno |
| Italiano (it), coreano (ko), sueco (sv), vietnamita (vi), danés (da), noruego (no) | 5 cada uno |

Esta tabla mide únicamente registros bibliográficos del manifiesto, no descargas, documentos validados, volumen de texto ni entrenamiento. La prioridad operativa es ampliar primero turco e indonesio; luego checo y los idiomas con cuatro referencias. No rebajar la verificación de licencia para aumentar cifras.


## Candidato prioritario: multilingual-classics-markdown (revisión de manifiesto fijado)

Repositorio de datos: https://github.com/tideswellgroup/multilingual-classics-markdown  
Commit auditado: `9b46e42725b2a7409d057eed93498682a3801099`  
Manifiesto: `manifest.json`, Git blob SHA `0b9990527dbcce9a55ca2a84542506c7fc6aece5`.

### Cobertura comprobada contra los 30 idiomas RUNTIME-30

El manifiesto fija 144 obras y 66 locales. Al cruzar el campo de idioma de cada registro con los 30 idiomas objetivo, aparecen obras para **27 de los 30 idiomas**; no aparecen indonesio (`id`), rumano (`ro`) ni danés (`da`).

| Idioma base | Obras listadas |
|---|---:|
| Inglés | 14 |
| Chino mandarín (simplificado/tradicional) | 8 |
| Español | 7 |
| Alemán | 6 |
| Portugués | 6 |
| Francés | 5 |
| Japonés | 5 |
| Coreano | 4 |
| Árabe, bengalí, persa, hindi, italiano, polaco, ruso, sueco, tailandés, tamil, turco, ucraniano, urdu y vietnamita | 3 cada uno |
| Checo y neerlandés | 2 cada uno |
| Griego y noruego | 1 cada uno |

El conteo se obtiene de los 144 registros del manifiesto en el commit indicado; no significa que esas obras ya estén descargadas ni entrenadas en RUNTIME-30.

### Licencia y exclusiones obligatorias

El repositorio declara CC0 1.0 para la colección y cada archivo incluye fuente, URL, edición/año y declaración de dominio público estadounidense. La licencia de contenido aclara que CC0 cubre los aportes del repositorio, pero no derechos editoriales que el repositorio no posea. La documentación identifica dos excepciones: la transcripción tibetana `bo` tiene capa editorial CC BY 4.0 y el texto swahili *Utendi wa Mwana Kupona* proviene de una edición académica de 1971 con posible capa editorial subsistente. **Ambos quedan excluidos** por la política RUNTIME-30.

Además, el registro español `es-MX` *Los de abajo* declara que la obra sigue protegida en México hasta aproximadamente 2053 aunque sea de dominio público en EE. UU.; **también se excluye** para no convertir dominio público estadounidense en permiso universal. Las obras restantes requieren comprobación individual en los territorios de uso previstos, junto con revisión de sus notas de calidad y procedencia.

El propio corpus advierte que la mayoría de los textos no ha sido revisada por lectores humanos que dominen el idioma y que existen defectos conocidos en `QUALITY.md`. Por tanto, no se trata como corpus gold ni como anotación lingüística. Debe hacerse control de idioma, duplicados, integridad, edición, OCR/transcripción y calidad antes de entrenar.

### Decisión operativa

**Prioridad alta para adquisición selectiva**, usando solo archivos bajo `books/`; no copiar ni ejecutar scripts MIT del repositorio externo. Fijar el commit anterior, verificar hash SHA-256 real de cada archivo descargado, parsear el frontmatter, rechazar las tres exclusiones indicadas y cualquier licencia/territorio incierto, y mantener la procedencia por obra. El candidato podría reforzar 27 idiomas y es especialmente útil donde el registro actual es escaso; no cubre id, ro ni da, que necesitan fuentes adicionales.

No añadir todavía sus 144 obras a la allowlist global: primero producir un manifiesto filtrado por obra, con base legal y hash comprobados, y pruebas que garanticen que los archivos excluidos nunca entran al entrenador.


## Fuentes prioritarias adicionales para cerrar los tres huecos (2026-12-08)

### Rumano — DraCor Romanian Drama Corpus

- Fuente: https://github.com/dracor-org/rodracor
- Ficha: https://dracor.org/ro
- Declaración pública: CC0; 30 obras teatrales en rumano, de 1849 a 1944, con créditos editoriales y versiones TEI.
- Decisión: **candidato apto para admisión selectiva**, sujeto a fijar el commit, comprobar cada TEI, hashes, integridad, idioma, duplicados y que el contenido de cada obra no incluya capas ajenas a CC0. No usar los datos anotados como gold sin revisar la procedencia y esquema.
- No confundir corpus publicado con corpus ya adquirido o entrenado.

### Danés — Royal Danish Library / Archive of Danish Literature (ADL)

- Fuente oficial: https://www.kb.dk/en/services/cultural-heritage-research-and-study/cultural-heritage-data-and-datasets/archive-danish-literature
- La biblioteca declara que el dataset está libre de copyright, contiene 156 obras de 1851–1945 y fue compilado en 2025; los textos proceden de ediciones impresas estándar, se procesaron con OCR y se marcaron semánticamente en TEI P5.
- Descarga institucional: LOAR, enlazada desde la ficha oficial.
- Decisión: **candidato apto para revisión selectiva**. Verificar metadatos de cada edición, jurisdicción, integridad TEI, calidad OCR y huellas SHA-256 antes de incorporar. Las anotaciones TEI no se tratarán como gold hasta validación.
- Fuente alternativa de escala: Danish-PD declara 3.113 títulos y 322.141.347 palabras, con filtro de obras publicadas antes de 1884 según criterios de dominio público de la UE. Es un candidato secundario: se exige verificar obra, autor, fuente subyacente y licencia por título; no admitir solo por la etiqueta agregada del dataset.

### Indonesio — catálogo de títulos frente a textos

- Buku Indonesia publica su **catálogo de metadatos** bajo CC0, pero indica que la mayoría de datos proceden de Open Library. Es un catálogo, no un corpus de textos completos; sirve para descubrir títulos y autores, no para entrenar con el contenido de libros.
- Poddium Public Domain Project declara curar literatura indonesia de dominio público y permitir lectura/descarga gratuita, pero el catálogo visible es pequeño (10+ obras) y contiene obras del siglo XX. La disponibilidad gratuita no basta para determinar la situación jurídica de cada obra en todos los territorios.
- Decisión: usar ambos solo como **índices de descubrimiento**. Para cada texto indonesio, obtener la edición de una fuente primaria (por ejemplo, una edición de dominio público verificable), comprobar fecha/autor/derechos territoriales y registrar el hash del archivo. No entrenar con libros modernos protegidos ni con el catálogo CC0 como si fuera texto literario.

### Resumen de prioridad

| Idioma faltante | Candidato principal | Decisión actual |
|---|---|---|
| Rumano | DraCor Romanian Drama Corpus, 30 obras | CC0 declarado; preparar selección y verificación por archivo |
| Danés | Royal Danish Library ADL, 156 obras | Biblioteca declara libre de copyright; verificar edición y OCR |
| Indonesio | Índices Buku Indonesia y Poddium | Solo descubrimiento; los textos necesitan autorización/dominio público individual |

Estas fuentes no aumentan todavía el contador de recursos aprobados ni de corpus adquiridos. El siguiente paso técnico es integrarlas en una rama de adquisición controlada mediante un manifiesto de candidatos, con una puerta de derechos/privacidad/idioma/hash antes de permitir que cualquier archivo llegue al entrenador.


## Ampliación DraCor: candidatos CC0 por idioma (auditoría de repositorios y archivos TEI)

Fecha de consulta: 2026-12-08. Se inspeccionaron los metadatos `corpus.xml`, los árboles Git fijados por sus SHA y un archivo TEI representativo por repositorio. Los siguientes repositorios declaran CC0 en los metadatos del corpus:

| Idioma | Repositorio | Archivos TEI en el árbol consultado | Evidencia adicional de muestra |
|---|---|---:|---|
| Neerlandés | https://github.com/dracor-org/dutchdracor | 216 | TEI muestra CC0 1.0 y fuente histórica de 1539 declarada de dominio público |
| Alemán | https://github.com/dracor-org/gerdracor | 790 | TEI muestra CC0 1.0 y obra/edición de 1842 declarada de dominio público |
| Polaco | https://github.com/dracor-org/poldracor | 50 | TEI muestra CC0 1.0 y fuente de 1851 declarada de dominio público |
| Ruso | https://github.com/dracor-org/rusdracor | 212 | TEI muestra CC0 1.0; muestra usa edición de 1951, requiere revisión de derechos editoriales y territoriales |
| Ucraniano | https://github.com/dracor-org/udracor | 49 | TEI muestra CC0 1.0; muestra usa fuente de 1958, requiere revisión de derechos editoriales y territoriales |
| Rumano | https://github.com/dracor-org/rodracor | 93 | TEI muestra CC0 1.0 y fuente Wikisource de 1863 declarada de dominio público |

Los conteos corresponden a archivos `tei/*.xml` en los árboles consultados, no a obras ya descargadas por RUNTIME-30 ni a archivos aprobados. Las referencias de árbol consultadas son:

- Dutch: `abd7ec8f01e12cdec7b7a5f27a9d109c0e5bf088`
- German: `c0dee5b195221a660b0fcd89f8f5fa822eda993a`
- Polish: `24ea7d846968af62d54043c5eb431da07f64b426`
- Russian: `cb06b3a211cc36ed0806c9ae85a94ede5da99557`
- Ukrainian: `2f67579dbf57dbcc0c9b6c201026dfc3a54323d4`
- Romanian: `973767c79485fc66d27c13cb0b87b798c6481dfc`

**No se debe admitir un repositorio completo por la sola licencia de `corpus.xml`.** Antes de incorporar cada obra, el adaptador debe fijar commit, leer TEI individual, exigir `xml:lang` esperado, licencia CC0 del archivo y declaración de dominio público de la fuente subyacente o prueba equivalente por obra/edición, validar tamaño/estructura, deduplicar y registrar SHA-256 del contenido descargado. Obras con edición moderna, derechos inciertos o falta de evidencia quedan en cuarentena. No copiar código del repositorio externo.

### Exclusiones verificadas

- Swedish DraCor declara CC BY-SA 3.0: excluido por la política CC0/dominio público estricta.
- Spanish DraCor no declara una licencia global en `corpus.xml`; requiere prueba por obra y no se admite por etiqueta de repositorio.
- Ibsen DraCor declara CC0 para la codificación, pero su corpus incluye manuscritos inéditos y versiones modernizadas; no admitir el conjunto sin análisis individual de derechos de cada texto/versión.
- Los corpus DraCor pueden incluir derechos distintos por obra incluso dentro de un repositorio; la metadata de red también advierte esta variación. La selección debe ser archivo por archivo.

**Valor de cobertura:** estos candidatos pueden ampliar notablemente neerlandés, alemán, polaco, ruso, ucraniano y rumano, además de mejorar diversidad de géneros y registros. No modifican todavía el registro de entrenamiento ni los contadores de adquisición.


## Nuevo candidato indonesio: LibriVox-Indonesia (CC0-1.0)

- Publicación: Mozilla Data Collective, 2026-11-11; steward: University of Hawaii at Manoa.
- Dataset ID: `cmwcnachv003007o1frm0lclz`.
- Paquete: `librivox-indonesia-read-audiobooks-seven-04fcf196.tar.gz`, 277.82 MB.
- SHA-256 publicado por el proveedor: `0ce3954f4ae098660c01aba65de3fc4290a273ee84376293b828954319a450b2`.
- Contenido declarado: 7.061 clips y 8,68 horas; Indonesian, Javanese, Balinese, Sundanese, Acehnese, Minangkabau y Buginese.
- Licencia declarada: CC0-1.0. El proveedor indica que son lecturas de libros de dominio público.
- Fuente: https://mozilladatacollective.com/datasets/cmwcnachv003007o1frm0lclz
- Dataset upstream: https://huggingface.co/datasets/indonesian-nlp/librivox-indonesia

**Decisión:** candidato favorable para ampliar el indonesio. Solo se considerará la columna de transcripción del `manifest.tsv`, filtrando filas de indonesio y verificando la obra de dominio público asociada a cada fila. Excluir audio, atributos de hablantes y las otras seis lenguas. El SHA-256 publicado aún debe comprobarse contra el archivo descargado. Permanece fuera de la allowlist y en cuarentena hasta implementar y probar el adaptador de texto, verificar procedencia por fila y completar una auditoría de privacidad: la tarjeta upstream marca su apartado de información personal/sensible como pendiente.


## Nueva fuente indonesia aprobada para adquisición: Hidoep (1940)

- Archivo: https://commons.wikimedia.org/wiki/File:Hidoep.pdf
- Original PDF: https://upload.wikimedia.org/wikipedia/commons/d/d0/Hidoep.pdf
- Autor: Liem Khing Hoo (1905–1945); la ficha de autor de Wikisource confirma el fallecimiento en 1945.
- Obra publicada en 1940; Commons declara dominio público en Indonesia conforme al artículo 58 de la Ley 28/2014.
- Variedad: Peranakan Indonesian histórico; se conserva esta etiqueta y no se presenta como prosa moderna estándar.
- Archivo fijado: 51.338.543 bytes; SHA-1 `3d40396c16e804d4d529720e7444195cc5ed9e74`.
- Adquisición acotada: páginas 10–20, OCR Tesseract `ind`, límite de descarga 60 MiB; texto bruto transitorio y sin guardar.
- Evidencia: ficha Commons del archivo, página de autor https://id.wikisource.org/wiki/Pengarang:Liem_Khing_Hoo y ley indonesia https://www.wipo.int/wipolex/en/legislation/details/15600.

**Estado:** la fuente está añadida a la allowlist con un adaptador específico y hash/tamaño fijados. No se contabiliza como adquirida ni entrenada hasta que el siguiente ciclo confirme la descarga, OCR, idioma, reconstrucción y consumo por los motores.


## Segunda obra peranakan indonesia: Manoesia (1930)

- Archivo: https://commons.wikimedia.org/wiki/File:Manoesia.pdf
- Original PDF: https://upload.wikimedia.org/wikipedia/commons/7/7e/Manoesia.pdf
- Autor: Liem Khing Hoo (1905–1945), confirmado en la ficha biográfica de Wikisource.
- Publicación: Surabaya, Hahn & Co., 1930; catálogo digital de la Universidad de Leiden.
- Commons declara dominio público en Indonesia conforme al artículo 58 de la Ley 28/2014.
- Variedad: Peranakan Indonesian histórico; no confundir con indonesio moderno estándar.
- Archivo: 70 páginas, 13,54 MB; se limita la adquisición a páginas 5–15 con OCR Tesseract `ind`, límite 20 MiB.
- La página de derechos se fija en la revisión Commons `oldid=1019942427`; el hash SHA-256 del archivo se registra tras la adquisición y validación, sin guardar el texto fuente.

**Estado:** añadido a la allowlist y al adaptador de escaneos indonesios; todavía no se contabiliza como adquirido o entrenado hasta completar el próximo ciclo.

## Rectificación contra el registro activo de 141 fuentes — 2026-12-08

La auditoría del archivo activo `1/data/external-corpus/authorized-literature-sources-v1.json` en el HEAD `6910b62efc04a57f592dc5f5a11584d1cea448b7` encontró **141 IDs**, de los cuales solo dos corresponden actualmente a indonesio:

- `common-voice-sentence-collector-id`
- `commons-id-si-djamin-dan-si-djohan-1918`

Los IDs `commons-id-hidoep-1940` y `commons-id-manoesia-1930` **no están en la allowlist activa de 141 fuentes** y no se contaron en la adquisición vigente de 141/141 del run `48103464899`. Las notas históricas de ejecuciones con registros anteriores de 152/153 fuentes describen intentos de adquisición previos; no prueban que ambas obras sigan autorizadas en el registro actual.

Por consiguiente, las frases anteriores de este documento que indican que Hidoep y Manoesia fueron “añadidas a la allowlist” no describen el estado actual de `authorized-literature-sources-v1.json`. Deben interpretarse como candidatos revisados/intentados bajo una configuración histórica y **no como fuentes activas**. No volver a incluirlas en un entrenamiento hasta que cada una vuelva a pasar la auditoría de derechos, jurisdicción, procedencia, privacidad, tamaño, SHA-256, adaptador y pruebas; después deberán aparecer como IDs explícitos en el registro canónico y superar su auditoría automatizada.

Esta rectificación evita contar material de una allowlist antigua como corpus vigente. La prioridad de ampliar indonesio permanece abierta.

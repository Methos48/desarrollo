# Auditoría ejecutable del registro autorizado RUNTIME-30

**Alcance:** carpeta `1/`, rama `main`.  
**Entrada:** `data/external-corpus/authorized-literature-sources-v1.json`.  
**Herramienta:** `scripts/audit-runtime30-authorized-registry.mjs`.

## Qué comprueba

- Las 30 lenguas base están representadas en el registro.
- Los identificadores de fuente no se repiten y los locales declarados corresponden a su lengua base; noruego admite `nb-NO` y `nn-NO`.
- Common Voice exige CC0 por obra y colección, commit, ruta, Git blob SHA-1, tamaño y enlaces de licencia/procedencia/política de frases.
- Los archivos de la colección MCM no heredan automáticamente la licencia CC0 del paquete: cada obra debe estar marcada como dominio público verificado, con jurisdicción y ruta/commit de procedencia.
- Project Gutenberg y escaneos Wikimedia exigen evidencia de derechos por obra, URL de origen y datos de autoría/jurisdicción.
- Se delega la identidad exacta de cada obra al validador canónico `assertApprovedTestValidationSource`: repositorio, commit, ruta, identificador, locale, obra, autor, jurisdicción y documentos de licencia deben coincidir con los pins de la allowlist; no basta con que el registro declare una licencia.
- Se comprueba la identidad exacta de la autorización y todas sus banderas de entrenamiento privado, prohibición de publicación de checkpoints, prohibición de persistencia del texto bruto y prohibición de incorporación al producto.
- Se bloquean tipos de fuente desconocidos, banderas de política incompatibles y campos públicos que contengan texto bruto.
- No altera el registro ni descarga fuentes. Una auditoría correcta valida la estructura y las evidencias declaradas, no sustituye la comprobación jurídica ni demuestra adquisición efectiva.
- También informa como advertencia los idiomas con menos de cuatro fuentes registradas. Tras ampliar las fuentes Project Gutenberg el 8 de diciembre de 2026, el registro pasa a 150 fuentes: turco (2), indonesio (2) y checo (3) siguen por debajo de cuatro; rumano y danés alcanzan cuatro, griego pasa a 4, noruego a 4 y sueco a 5. Las nueve fuentes nuevas tienen verificación individual de título, autor, idioma y estado de dominio público declarado por Project Gutenberg en Estados Unidos. Las dos últimas incorporaciones son `Poezii` (Mihai Eminescu, rumano, ebook 35323) y `Det graa Hus` (Herman Bang, danés, ebook 12987). La incorporación al registro no demuestra aún que hayan sido descargadas o entrenadas. Es una señal para priorizar nuevas adquisiciones, no una medida de calidad ni una afirmación de que el material ya se descargó.

## Ejecución

Desde `1/`:

```bash
npm run audit:runtime30-authorized-registry
```

La orden ejecuta el auditor y sus pruebas negativas/positivas. El estado de adquisición, entrenamiento, inferencia e integración se debe medir por separado.

## Seguridad

El registro solo conserva metadatos, procedencia, licencias y hashes. No añadir texto fuente, extractos, OCR, checkpoints, pesos ni artefactos privados al repositorio público.


## Ciclo técnico excluido por desajuste de autorización — 2026-12-08

El entrenamiento `48098760851` completó técnicamente con 153 fuentes y entrenamiento estadístico/neural/especializado, pero su commit contenía 12 IDs fuera de la autorización específica de 141. No se cuenta como adquisición/entrenamiento autorizado ni se reutiliza su checkpoint cifrado v2. La reconstrucción v3 parte del snapshot exacto de 141 IDs y requiere pasar el auditor antes de adquirir datos.

## Ampliación MaCoCu CC0 — 2026-12-11

El inventario actual de main amplía el snapshot de autorización de 156 a **159 IDs exactos** e incorpora tres corpus paralelos sentence-level publicados por CLARIN.SI con CC0 1.0:

| Idioma | Source ID | Registro | Entradas publicadas |
|---|---|---:|---:|
| Turco | `macocu-tr-en-20` | MaCoCu-tr-en 2.0 | 1.646.739 |
| Griego | `macocu-el-en-10` | MaCoCu-el-en 1.0 | 3.583.974 |
| Ucraniano | `macocu-uk-en-10` | MaCoCu-uk-en 1.0 | 6.406.287 |

Cada ficha fija el PID CLARIN, URL, hash MD5, número esperado de registros y límites de bytes comprimidos/descomprimidos. La autorización no permite otros corpus MaCoCu, ni otros pares de idiomas.

El adaptador dedicado `runtime30-macocu-ingest.mjs` procesa gzip/TSV en streaming; verifica MD5 antes de devolver una muestra; valida exactamente las 28 columnas; usa únicamente `src_text`; y acepta solo la dirección original del idioma objetivo (`tr-orig`, `el-orig`, `uk-orig`). Rechaza valores de privacidad ausentes o positivos, boilerplate positivo/desconocido, hashes de pares ausentes, alineaciones bajo los umbrales fijados y textos que no correspondan al sistema de escritura objetivo. Deduplica por hash de par, limita 20 filas por dominio y limita la muestra transitoria de texto; no escribe el corpus bruto al disco ni al repositorio.

Los umbrales de alineación fijados en cada registro son Bicleaner AI ≥0,85 y Bleualign ≥0,70. Bifixer no se trata como probabilidad: su campo es un ranking positivo (mayor es mejor) y se usa para escoger la mejor fila cuando varios segmentos comparten el mismo `bifixer_hash`. Las etiquetas de calidad de párrafo aceptadas son `good` y `neargood`; se descarta `short` y cualquier valor desconocido.

**Estado al registrar esta ampliación:** los tres IDs están autorizados y el código de ingestión está conectado al pipeline, pero la adquisición completa y el entrenamiento aún deben ser ejecutados y medidos por GitHub Actions. La mera inclusión de los registros no es evidencia de que se hayan descargado, incorporado a parámetros o mejorado métricas.

La advertencia de menos de cuatro fuentes permanece para checo (3), indonesio (3) y turco (3). Griego pasa a seis fuentes; ucraniano a cinco. El recuento de fuentes no es una puntuación de capacidad.

Fuentes y especificaciones:
- Turkish-English MaCoCu-tr-en 2.0: https://hdl.handle.net/11356/1816
- Greek-English MaCoCu-el-en 1.0: https://hdl.handle.net/11356/1856
- Ukrainian-English MaCoCu-uk-en 1.0: https://hdl.handle.net/11356/1858
- Metadatos de los 28 campos: https://huggingface.co/datasets/MaCoCu/parallel_data
- Schema/parser oficial de los campos TSV: https://huggingface.co/datasets/MaCoCu/parallel_data/blob/main/parallel_data.py

## Ampliación de dominio público checo — 2026-12-11

La instrucción del propietario del proyecto de esta fecha permite incorporar nuevas obras cuando los derechos estén verificados por obra y jurisdicción. Se agregan tres títulos checos de Project Gutenberg; no se amplía la autorización a paquetes de corpus con derechos subyacentes inciertos:

| Source ID | Obra / autoría | eBook | Dominio público declarado por PG | Evidencia brasileña (Ley 9.610/1998, arts. 41/42) |
|---|---|---:|---|---|
| `project-gutenberg-cs-citanka-skoly-59765` | `Cítanka pro skoly obecné. Díl I`; Jan Stastný (1913), Jan Lepar (1902), Josef Sokol (1912) | 59765 | EE. UU. | Desde 1984-01-01, por el art. 42 para coautoría indivisible, según el último coautor (1913) |
| `project-gutenberg-cs-cviceni-malickych-16843` | `Cvičení maličkých ve svatém náboženství křesťansko-katolickém`; Peregrin Obdržálek (1891) | 16843 | EE. UU. | Desde 1962-01-01 |
| `project-gutenberg-cs-sto-jisker-ethickych-68828` | `Sto jisker ethických`; Alexandr Batěk (1944) | 68828 | EE. UU. | Desde 2015-01-01 |

Las fichas individuales de Project Gutenberg identifican los títulos, autores, idioma checo, números de eBook y estado de dominio público en EE. UU.; las fechas brasileñas aplican el término de vida más 70 años del artículo 41 para autoría individual y del artículo 42 para coautoría indivisible. La allowlist fija `authorshipType: coauthored-indivisible` y los tres fallecimientos; el importador exige la cláusula legal de ambos artículos y calcula el plazo con el último coautor (1913). En la obra con varios autores se conservan y comparan los tres años de fallecimiento, sin reducir la evidencia a un solo autor.

Esta ampliación lleva el registro de 159 a **162 fuentes autorizadas** y la cobertura registrada checa de 3 a 6 fuentes. Turco e indonesio permanecen en 3 registros cada uno. El registro no acredita todavía descarga, diversidad útil ni entrenamiento: los tres títulos quedan **pendientes de adquisición y evaluación**.

Fichas de derechos y metadatos:
- https://www.gutenberg.org/ebooks/59765
- https://www.gutenberg.org/ebooks/16843
- https://www.gutenberg.org/ebooks/68828
- Ley brasileña: https://www.planalto.gov.br/ccivil_03/leis/l9610.htm


## Corrección de autorización — 2026-12-12

La auditoría posterior identificó que la entrada `librivox-indonesia-metadata-train-id` había sido incorporada accidentalmente al registro activo pese a que `RUNTIME30_INDONESIAN_CORPUS_SOURCE_REVIEW_2026-12-08.md` la mantenía en cuarentena. Los logs del ciclo #562 confirman que se adquirió y entrenó con esa fuente. El parser filtraba el idioma y comprobaba rutas/duplicados/campos vacíos, pero no verificaba PII ni vinculaba cada transcripción con una obra de dominio público; el adquisidor concatenaba todas las transcripciones y perdía los límites por obra.

A partir de esta corrección el registro activo contiene **161 fuentes**, mantiene cobertura de los **30 idiomas** y deja indonesio con dos fuentes activas: Common Voice CC0 y el escaneo de dominio público `Si Djamin dan si Djohan`. La fuente LibriVox sigue en el registro de candidatos como `candidate-quarantined-pending-row-provenance-and-privacy-audit` y la política la rechaza explícitamente con `SOURCE_RIGHTS_PRIVACY_REVIEW_PENDING`.

El cambio de snapshot invalida los checkpoints agregados con la lista de 162 fuentes; el workflow de recuperación debe reconstruir los tres motores desde el conjunto limpio de 161. No se considera aceptado ningún aprendizaje del ciclo #562: fue rechazado por la puerta de no regresión y no promovió checkpoint. Para reautorizar LibriVox se requieren identificación por obra para cada fila, evidencia pública de derechos por obra, auditoría de contenido de privacidad y separación de entrenamiento/holdout por obra, con parser y pruebas nuevas.


## Nueva obra pública indonesia y snapshot 162 — 2026-12-12

Se incorpora `commons-id-azab-dan-sengsara-1936` para ampliar la diversidad del indonesio, que era uno de los idiomas con menor número de fuentes autorizadas. Es una obra de Merari Siregar; la página de archivo de Wikimedia Commons identifica la edición de 1936, declara el escaneo como dominio público en Indonesia bajo el artículo 58 de la Ley indonesia 28/2014, y publica su tamaño y checksum SHA-1. La ficha de autor de Wikisource identifica a Merari Siregar y registra su fallecimiento en 1941.

| Campo | Valor fijado |
|---|---|
| Source ID | `commons-id-azab-dan-sengsara-1936` |
| Obra / autor | *Azab dan Sengsara* — Merari Siregar |
| Publicación declarada | 1936 |
| Fallecimiento del autor | 1941 |
| Jurisdicción / estado | Dominio público en Indonesia; artículo 58 |
| Archivo | `Azab_dan_Sengsara_(2011).pdf` |
| Tamaño esperado | 31.276.632 bytes |
| SHA-1 esperado | `ec856c82176d4ee2e51b4c761e67fa5fc8f942cb` |
| OCR permitido | páginas 15–22, idioma `ind` |
| Límite de descarga | 35 MiB |

La política de fuente acepta solo el ID exacto, URL de archivo, obra, autor, fechas, evidencia de derechos, rango de OCR, tamaño y SHA-1 fijados. El adquiridor debe volver a obtener la evidencia del archivo, la ficha de autor y la ley; validar bytes y checksum antes de OCR; y rechazar cualquier diferencia. No se guarda el PDF ni el texto OCR en el repositorio. La marca de dominio público se aplica al escaneo/obra descritos, no a todo el contenido de Wikimedia ni a otras obras del mismo autor.

El registro pasa de 161 a **162 fuentes autorizadas** y el indonesio de dos a **tres**; turco permanece en tres. La incorporación al snapshot autoriza intentar la adquisición, pero no acredita todavía que la descarga, OCR, validación de texto o entrenamiento hayan tenido éxito. El holdout de idioma y obra se vuelve a determinar mediante la partición disjunta; la obra nueva no se usa como evaluación por defecto ni se permite su solapamiento con entrenamiento.

Evidencia consultada:
- Archivo, fecha, autoría, Public Domain Mark, estado de dominio público en Indonesia, tamaño y SHA-1: https://commons.wikimedia.org/wiki/File:Azab_dan_Sengsara_(2011).pdf
- Registro del autor Merari Siregar y año de fallecimiento: https://id.wikisource.org/wiki/Pengarang:Merari_Siregar
- Texto legal y artículo 58: https://www.wipo.int/wipolex/en/legislation/details/15600

**Estado a la fecha de esta actualización:** autorización y pins añadidos a `main`; adquisición, OCR, validación de integridad y contribución efectiva al entrenamiento quedan pendientes de la siguiente ejecución de Actions. No se declara aprendizaje nuevo aceptado por la sola inclusión de este registro.

## Tres relatos turcos con primera publicación individual — 2026-12-12

Se sustituye la entrada agregada `mcm-tr-se-me-hik-yeler` por tres entradas que representan relatos identificados en la misma transcripción Markdown. No se vuelve a contar el libro completo tres veces: cada entrada adquiere **solo el cuerpo de una sección H2 exacta**, y cada sección se trata como una obra completa distinta en la partición de train/holdout.

| Source ID | Relato | Primera publicación individual registrada |
|---|---|---|
| `mcm-tr-story-pembe-incili-kaftan-1917` | *Pembe İncili Kaftan* | *Yeni Mecmua*, vol. 1, núm. 17, 1-11-1917, pp. 333–337 |
| `mcm-tr-story-basini-vermeyen-sehit-1917` | *Başını Vermeyen Şehit* | *Yeni Mecmua*, vol. 1, núm. 20, 22-11-1917, pp. 395–398 |
| `mcm-tr-story-kasagi-1919` | *Kaşağı* | *İfham (Haftalık Edebî İlave)*, 22-09-1919 |

Las tres entradas conservan al autor Ömer Seyfettin (fallecido en 1920), el mismo repositorio y commit MCM fijados, la ruta exacta del libro, la declaración de dominio público por obra y la CC0 de la colección. La procedencia histórica se conserva por relato en `firstPublication`, `firstPublicationDate` y `publicationProofUrl`. La transcripción de MCM describe que el texto deriva de originales otomanos anteriores a 1929 y que la capa latina es conversión ortográfica, no una edición moderna.

### Integridad de segmentación y holdout

- El adquiridor valida primero el archivo MCM exacto, su commit, el manifiesto por obra, el título/autor/locale del frontmatter y las restricciones de derechos del `source_note`.
- Tras quitar el frontmatter, selecciona un único encabezado de nivel 2 normalizado NFC. La ausencia o repetición del encabezado produce error; nunca se sustituye por el libro completo.
- El segmento termina inmediatamente antes del siguiente encabezado H2. El texto de relatos hermanos no se incorpora a la muestra.
- La identidad inmutable de versión añade `#story:<heading>` a la versión Git común. Dos relatos del mismo Markdown, por tanto, no comparten `sourceVersion` ni se confunden en el ledger de entrenamiento.
- El ID anterior del libro completo queda retirado del snapshot autorizado. No se cuenta además de sus tres segmentos.

### Nuevo snapshot

- Registro: `RUNTIME-30-LITERATURE-TRAINING-2026-12-12-164`.
- Snapshot: `RUNTIME30-TRAINING-SOURCE-AUTHORIZATION-2026-12-12-164`.
- Fuentes autorizadas registradas: **164** en 30 idiomas.
- Entradas `cc0-repository-file`: **104**.
- Entradas registradas para turco: **5** (Common Voice, MaCoCu y tres relatos).
- Obras turcas adquiridas: **0 nuevas acreditadas por esta modificación**. La autorización no acredita aún descarga, extracción, calidad, entrenamiento ni evaluación.

La regla de diversidad no cambia: un checkpoint nuevo necesita al menos dos obras completas no-holdout por cada idioma, además de una obra distinta reservada para evaluación independiente. MaCoCu turco sigue rechazado por cero filas elegibles; no se han reducido los filtros. La modificación solo resuelve la falta estructural de unidades turcas independientes en el registro. Su contribución al aprendizaje solo se contará después de la adquisición real, hashes verificados, partición sin fugas, cambios demostrables de parámetros y métricas pre/post por idioma sin regresiones.

## 2026-12-12 — Indonesian historical-literature source expansion

- Current authorization snapshot: `RUNTIME30-TRAINING-SOURCE-AUTHORIZATION-2026-12-12-165`.
- Registry: `RUNTIME-30-LITERATURE-TRAINING-2026-12-12-165`; 165 individually pinned sources across 30 languages.
- Indonesian corpus: 4 source IDs, including three public-domain scanned works and the CC0 Common Voice sentence collector.
- Added `commons-id-sair-rempah-rempah-1918`, *Sair rempah-rempah* by Marco Kartodikromo. The pinned Commons revision records the 1918 publication and the origin-country life-plus-70 public-domain declaration. The author authority record gives 18 March 1932 as the death date; Indonesian Copyright Act No. 28/2014 Article 58 applies life plus 70 years to books and written works, beginning 1 January of the next year. The resulting public-domain start is 1 January 2003.
- The scanned work is tagged as historical Low Malay / early Indonesian-Malay continuum, with pre-standard orthography. It is not labeled contemporary standard Indonesian; text is retained as-is and OCR remains unreviewed.
- PDF source URL and Commons proof pages are pinned; no SHA-1 or exact file byte count is claimed because neither was exposed by the verified file record. Acquired-byte and OCR text hashes must be recorded by the acquisition job.


## Incorporación de dos relatos turcos con primera publicación verificada — 2026-12-12

Se incorporan *Falaka* y *Diyet* como secciones H2 independientes del archivo MCM fijado en commit `9b46e42725b2a7409d057eed93498682a3801099`, sin duplicar la antología completa. Cada relato tiene ID, autor, primera publicación, prueba bibliográfica, derechos individuales y jurisdicción propios; la colección declara CC0-1.0.

| ID | Obra | Primera publicación |
|---|---|---|
| `mcm-tr-story-falaka-1917` | *Falaka* | *Yeni Mecmua*, vol. 1, núm. 2, 19-07-1917, p. 38 |
| `mcm-tr-story-diyet-1918` | *Diyet* | *Yeni Mecmua*, vol. 2, núm. 27, 10-01-1918, pp. 16–19 |

Evidencias: [Marmara Üniversitesi, bibliografía de *Falaka*](https://openaccess.marmara.edu.tr/server/api/core/bitstreams/5df837f6-2f35-448f-a086-db415c31b2f5/content#page=27) y [Türk Dil Kurumu, referencia de *Diyet*](https://www.tdk.gov.tr/wp-content/uploads/2018/08/11_%C3%82dem-CEYHAN-_-De%C4%9Ferler-E%C4%9Fitimi-Y%C3%B6n%C3%BCnden-%C3%96mer-Seyfeddin%E2%80%99in-Birka%C3%A7-Hik%C3%A2yesi-1.pdf#page=10). Ambas obras son de Ömer Seyfettin (fallecido en 1920).

El registro y snapshot pasan de 165 a **167 source IDs**; los archivos MCM de 104 a **106**; el inventario turco de 5 a **7**. La autorización no acredita adquisición ni aprendizaje. MaCoCu turco conserva todos los filtros y no se cuenta cuando no produce filas elegibles.


## Longitud normalizada estricta de los nuevos relatos — 2026-12-12

Las secciones H2 nuevas quedan fijadas a longitudes Unicode después de aplicar exactamente `stripMarkdownFrontmatter` al texto extraído: `Falaka` = **11.546 puntos de código**; `Diyet` = **17.609 puntos de código**. El adquiridor compara la longitud calculada de la sección ya normalizada con el valor autorizado antes de escribir el ledger. Un desajuste detiene la fuente con `SOURCE_SEGMENT_LENGTH_MISMATCH`; un conteo ausente o inválido se rechaza. La longitud se registra como `segmentCodePoints` para poder auditar el segmento realmente utilizado. Esto detecta truncamientos o mezclas, pero no equivale a una métrica de aprendizaje.


## Ampliación de chino moderno con tres obras de dominio público — 2026-12-12

Se añaden tres obras chinas de autores distintos desde Project Gutenberg, separadas de la colección MCM y etiquetadas como `zh-Hant` por su escritura tradicional. Cada entrada tiene ID propio, metadatos de obra y fecha de versión fijados, fuente de texto UTF-8, prueba individual de Project Gutenberg y evidencia territorial adicional para Brasil conforme a la Lei 9.610/1998, artículo 41 (vida del autor más 70 años).

| ID | Obra | Autor (fallecimiento) | eBook | Dominio público en Brasil desde |
|---|---|---|---:|---|
| `project-gutenberg-zh-zhao-hua-xi-shi-25271` | 朝花夕拾 | Xun Lu (1936) | 25271 | 2007-01-01 |
| `project-gutenberg-zh-yu-li-hun-25521` | 玉梨魂 | Zhenya Xu (1937) | 25521 | 2008-01-01 |
| `project-gutenberg-zh-xia-pian-qi-wen-27768` | 瞎騙奇聞 | Jianren Wu (1910) | 27768 | 1981-01-01 |

Fichas oficiales de derechos y metadatos: [朝花夕拾, eBook 25271](https://www.gutenberg.org/ebooks/25271), [玉梨魂, eBook 25521](https://www.gutenberg.org/ebooks/25521) y [瞎騙奇聞, eBook 27768](https://www.gutenberg.org/ebooks/27768). Las fechas de fallecimiento y la declaración estadounidense de dominio público proceden de las fichas individuales; los textos fuente se registran con URL directa y sus hashes se generan durante la adquisición. La prueba legal brasileña está fijada en https://www.planalto.gov.br/ccivil_03/leis/l9610.htm.

El registro y snapshot pasan de **167 a 170 source IDs**; Project Gutenberg pasa de **24 a 27**; las fuentes de chino pasan de **9 a 12**. Los tres nuevos IDs corresponden a autores distintos. La inclusión en la allowlist no acredita adquisición, calidad del texto ni aprendizaje; esos resultados se contabilizarán solo después de superar las comprobaciones de versión, integridad, partición, entrenamiento y holdout.


## 2026-12-14 — Hebrew and Norwegian Project Gutenberg expansion (175 sources)

The canonical allowlist is expanded from 170 to **175 individually authorized source IDs**. Five whole works were added after checking the official Project Gutenberg item records and exact plain-text headers, then applying the Brazilian life-plus-70 term in Lei 9.610/1998, Article 41:

| Language | Source ID | Work / creator metadata | Public domain in Brazil from |
|---|---|---|---|
| Hebrew | `project-gutenberg-he-bet-nekhot-ha-alakhot-43740` | *בית נכות ההלכות* — Chaim M. Horowitz (**Compiler**, not Author; died 1905) | 1976-01-01 |
| Hebrew | `project-gutenberg-he-hazofe-lebeit-israel-45252` | *הצופה לבית ישראל* — Isaac Erter (died 1851) | 1922-01-01 |
| Norwegian | `project-gutenberg-no-vildanden-13041` | *Vildanden* — Henrik Ibsen (died 1906) | 1977-01-01 |
| Norwegian | `project-gutenberg-no-styggen-34183` | *S/S \"Styggen\"* — Burchard Jessen (died 1925) | 1996-01-01 |
| Norwegian | `project-gutenberg-no-markens-grode-43724` | *Markens grøde, Første del* — Knut Hamsun (died 1952) | 2023-01-01 |

The policy and text-header validator now support the explicitly declared `Compiler:` metadata field. It does not silently relabel the compiler as an author: the allowlist binds the creator role, name and death year, and a regression test rejects an `Author:` substitution or unsupported role. The other four sources require the exact `Author:` field.

Official item records and plain-text headers: [43740](https://www.gutenberg.org/ebooks/43740), [45252](https://www.gutenberg.org/ebooks/45252), [13041](https://www.gutenberg.org/ebooks/13041), [34183](https://www.gutenberg.org/ebooks/34183), [43724](https://www.gutenberg.org/ebooks/43724). Brazil term evidence: [Lei 9.610/1998, Article 41](https://www.planalto.gov.br/ccivil_03/leis/l9610.htm).

The allowlist now has 175 sources across all 30 base languages; Hebrew increases from 4 to 6 and Norwegian from 4 to 7. This is authorization only: it is not evidence that these texts have been acquired, trained on, or produced measurable learning. The subsequent training workflow must report hashes, train/holdout partitioning, per-engine parameter deltas and independent per-language pre/post metrics before any gains are accepted.

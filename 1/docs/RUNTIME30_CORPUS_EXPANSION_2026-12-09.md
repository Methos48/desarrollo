# RUNTIME-30 — ampliación y recuperación de adquisición Project Gutenberg

Fecha de actualización: 2026-12-09.  
Rama: `main`.  
Registro canónico: `data/external-corpus/authorized-literature-sources-v1.json`.  
Snapshot de autorización: `data/external-corpus/runtime30-training-source-authorization-v1.json`.

## Obras incorporadas en esta expansión

Las cinco fichas agregadas en esta expansión son registros individuales de Project Gutenberg, con prueba de dominio público en EE. UU. y verificación territorial adicional para Brasil:

| Idioma | Obra | Autor | eBook | Release |
|---|---|---|---:|---|
| Danés | Det graa Hus | Herman Bang (1857–1912) | 12987 | 2004-07-22 |
| Danés | Stuk | Herman Bang (1857–1912) | 12698 | 2004-06-01 |
| Griego | Έργα Ποιήματα - Πεζά Τόμος Πρώτος | Kostas Krystalles (1868–1894) | 34169 | 2010-10-30 |
| Griego | Αι δύο διαθήκαι | Polyvios Demetrakopoulos (1864–1922) | 32796 | 2010-06-13 |
| Noruego | Sult | Knut Hamsun (1859–1952) | 30027 | 2009-09-19 |

Se retiró `Φθινόπωρο` del lote por la discrepancia de codificación observada en su archivo de texto plano. Se sustituyó por `Αι δύο διαθήκαι`: su ficha oficial identifica idioma griego moderno, autor, eBook y estado “Public domain in the USA”; el texto plano oficial expone caracteres griegos legibles y documenta la normalización del sistema tonal a monotónico. La adquisición sigue exigiendo UTF-8 estricto.

## Verificación territorial

El artículo 41 de la Lei 9.610/1998 de Brasil establece 70 años contados desde el 1 de enero siguiente al fallecimiento del autor. Fechas derivadas:

| Autor | Fallecimiento | Inicio de dominio público derivado |
|---|---:|---|
| Herman Bang | 1912 | 1983-01-01 |
| Kostas Krystalles | 1894 | 1965-01-01 |
| Polyvios Demetrakopoulos | 1922 | 1993-01-01 |
| Knut Hamsun | 1952 | 2023-01-01 |

El pipeline vuelve a consultar la fuente legal oficial, verifica el artículo 41, el plazo y la fecha. Conserva SHA-256 del texto, de la evidencia legal y de la descarga original. Ningún recurso se considera adquirido o entrenado por su mera presencia en el registro.

## Estado del registro y cobertura

El snapshot vigente contiene exactamente **152 IDs autorizados**: 31 recolectores Common Voice CC0, 102 archivos de obras de dominio público cuya capa de colección es CC0, 17 obras de Project Gutenberg, un escaneo de dominio público de Indonesia y un split de metadatos CC0 de LibriVox Indonesia. Los derechos de cada obra y su alcance territorial se verifican individualmente; la licencia CC0 de una colección no se usa como sustituto de la verificación de derechos de la obra contenida.

El registro incluye los 30 idiomas. En el ciclo #242 (commit `061363f`, 2026-12-09) se adquirieron y validaron **135/148** fuentes autorizadas. Fallaron 13 fichas Project Gutenberg, todas con `SOURCE_NETWORK_RETRIES_EXHAUSTED`; no se registró una denegación de licencia ni una discrepancia de identidad, idioma o formato:

- Danés: `project-gutenberg-da-hans-raaskov-41956`, `project-gutenberg-da-det-graa-hus-12987`, `project-gutenberg-da-stuk-12698`.
- Griego: `project-gutenberg-el-erga-poiimata-pez-34169`, `project-gutenberg-el-ai-dyo-diathikai-32796`.
- Español: `project-gutenberg-es-don-quijote-2000`.
- Francés: `project-gutenberg-fr-voyage-centre-terre-4791`.
- Italiano: `project-gutenberg-it-divina-commedia-1012`.
- Neerlandés: `project-gutenberg-nl-specialiteiten-10664`.
- Noruego: `project-gutenberg-no-sult-30027`.
- Portugués: `project-gutenberg-pt-papeis-avulsos-57001`.
- Rumano: `project-gutenberg-ro-nuvele-64597` y `project-gutenberg-ro-povesti-62916`.

Al no descargarse ninguna de las tres obras danesas ni las dos rumanas, esos idiomas quedaron con una sola fuente disponible en ese ciclo. La selección de holdout independiente se ejecutó para 28/30 idiomas y marcó explícitamente `da` y `ro` como cobertura incompleta. Los 13 huecos no deben contarse como adquisición ni resolverse inventando textos de sustitución.

## Recuperación de transporte implementada

El ciclo #242 demuestra que el primer fallback no bastó: agotó la ruta del espejo PGLAF y la URL canónica del sitio principal para las 13 fichas Gutenberg fallidas. La política oficial de Project Gutenberg indica que su web principal es para uso humano y que las descargas automatizadas deben utilizar espejos; su lista oficial de espejos identifica a Old Dominion University (`mirror.cs.odu.edu/gutenberg-epub/`) y a Project Gutenberg/PGLAF (`gutenberg.pglaf.org`) como espejos HTTPS. Véanse [la lista oficial de espejos](https://www.gutenberg.org/dirs/MIRRORS.ALL), [la política de acceso automatizado](https://www.gutenberg.org/policy/robot_access.html) y [la guía de mirrors](https://www.gutenberg.org/help/mirroring.html).

El cambio de transporte preparado en este commit utiliza primero el espejo HTTPS de Old Dominion University y, ante agotamiento de red o errores HTTP transitorios/recurso ausente, prueba el espejo HTTPS oficial de PGLAF. Cada intento queda limitado a tres solicitudes de 20 segundos; no se vuelve a descargar automáticamente desde la web principal. Se valida que la URL de origen autorizada, el host, la ruta y el `ebookId` coincidan con la ficha exacta.

El texto descargado de cualquiera de los dos espejos pasa por la misma verificación de título, autor, idioma, eBook ID y aviso de derechos. Un 403, contenido mal formado, discrepancia de metadatos o ausencia del aviso legal no activa otro host. El resultado registra el mirror realmente utilizado y el motivo de fallback. La cobertura de recuperación seguirá siendo provisional hasta que el próximo ciclo complete la adquisición efectiva y verifique sus hashes.

## Último entrenamiento completado y límite de interpretación

El último ciclo de entrenamiento completado y verificable en esta revisión es el #242 (commit `061363f`):

- 135 fuentes adquiridas y validadas de 148 autorizadas.
- 107 fuentes usadas para entrenamiento; 28 fuentes destinadas a holdout independiente. No hubo solapamiento entre entrenamiento y holdout. El holdout solo cubrió 28 idiomas: `da` y `ro` no tenían una segunda fuente adquirida.
- Los tres motores ejecutaron entrenamiento: 1.284 registros estadísticos, 365.683 ejemplos nuevos de entrenamiento neural de siguiente punto de código y 1.284 documentos de preentrenamiento especialista.
- Identificación estadística de idioma: Top-1 96,4286% y Top-3 100% en 28 idiomas evaluados. El noruego fue clasificado como danés en Top-1, aunque quedó en Top-3.
- Evaluación neural de siguiente punto de código: 59.406 ejemplos en 28 idiomas, NLL media 3,65206. Esta métrica no mide semántica.
- 30 modelos base fueron entrenados/ejecutados; 19 variantes de locale tenían datos exactos para sondeo/preentrenamiento de distribución, pero 0 variantes fueron entrenadas separadamente y 0 tuvieron evaluación independiente.

El checkpoint final tuvo siete artefactos, fue cifrado con AES-256-GCM, persistido en el Actions Cache cifrado (38.069.247 bytes) y verificado mediante round-trip. El almacenamiento remoto rechazó la escritura con HTTP 401; por tanto, el destino remoto no quedó verificado como privado (`destinationPrivacyVerifiedByStore=false`). No se guardó checkpoint en claro ni se publicaron artefactos.

La evaluación de caracteres descrita es predicción del siguiente punto de código, no comprensión semántica. El ciclo no certificó comprensión lingüística independiente: `independentGoldValidation=false`, sin idiomas acreditados por revisión humana externa en las 300 celdas (30 idiomas × 10 dimensiones).

## Organización operativa

- Las solicitudes a Project Gutenberg se serializan con una cola FIFO para evitar ráfagas concurrentes.
- La evidencia legal brasileña común se descarga una sola vez por implementación de transporte y se reutiliza por SHA-256 entre los registros, manteniendo la verificación individual de cada obra/fecha.
- Los textos y checkpoints permanecen fuera de Git. Solo se versionan código, pruebas y metadatos.
- La adquisición, el entrenamiento y la evaluación se contabilizan por sus resultados verificables; el registro de una fuente o una prueba sintética no equivale a entrenamiento ni a comprensión.


## Ampliación verificada de cuatro obras (2026-12-09)

Se añadieron cuatro registros individuales a la allowlist, elevando el inventario de 148 a **152 fuentes autorizadas** y las obras Project Gutenberg de 13 a **17**. La ampliación refuerza danés, griego y rumano, que tenían menos obras registradas o holdout incompleto en ciclos anteriores.

| Idioma | Obra | Autor | eBook | Release | Dominio público derivado en Brasil |
|---|---|---|---:|---:|---:|
| Danés | Pelle Erobreren 1: Barndom | Martin Andersen Nexø (falleció 1954) | 76563 | 2025-07-25 | 2025-01-01 |
| Danés | Samlede Værker, Første Bind | Jeppe Aakjær (falleció 1930) | 24486 | 2008-02-02 | 2001-01-01 |
| Griego | Ποίος ήτον ο φονεύς του αδελφού μου | G. M. Vizyenos (falleció 1896) | 34133 | 2010-10-25 | 1967-01-01 |
| Rumano | Poezii | Mihai Eminescu (falleció 1889) | 35323 | 2011-02-18 | 1960-01-01 |

Cada ficha de Project Gutenberg identifica título, autor, idioma, número de eBook y estado de dominio público en EE. UU.; los cuatro textos planos revisados mantienen la cabecera legal y los metadatos esperados. La evidencia territorial brasileña deriva del artículo 41 de la Lei 9.610/1998: 70 años contados desde el 1 de enero del año siguiente al fallecimiento. Los años y fechas se registran individualmente en el mapa de fuentes y en el registro, y una prueba comprueba que cada fecha equivale a `authorDeathYear + 71`.

Fuentes primarias de las obras:
- https://www.gutenberg.org/ebooks/76563
- https://www.gutenberg.org/ebooks/24486
- https://www.gutenberg.org/ebooks/34133
- https://www.gutenberg.org/ebooks/35323
- https://www.planalto.gov.br/ccivil_03/leis/l9610.htm (artículo 41).

**Estado operativo:** los cuatro IDs están autorizados en el snapshot; su mera inclusión no cuenta como adquisición o entrenamiento. Solo se contabilizarán después de que un ciclo de Actions descargue cada texto, valide la cabecera y derechos, calcule SHA-256 y lo utilice en los motores. El ciclo previo de 135/148 sigue siendo un resultado histórico y no se reescribe.


## Ampliación sueca de cuatro obras (2026-12-09)

Se añadieron cuatro textos suecos con fichas individuales de Project Gutenberg, encabezados de texto plano que identifican título, autor e idioma y evidencia territorial por autor. La allowlist pasa de 152 a **156 fuentes autorizadas** y de 17 a **21 obras Project Gutenberg**. El inventario sueco sube de 3 a **7 fuentes**.

| Obra | Autor | eBook | Release | Fecha de dominio público derivada en Brasil |
|---|---|---:|---:|---:|
| Mor i Sutre | Hjalmar Bergman (falleció 1931) | 17015 | 2005-11-06 | 2002-01-01 |
| Elsa | Gustaf Björlin (falleció 1922) | 52966 | 2016-09-02 | 1993-01-01 |
| Nyårsafton | Charlotta Falkman (falleció 1882) | 50112 | 2015-10-01 | 1953-01-01 |
| Förvillelser | Hjalmar Söderberg (falleció 1941) | 21862 | 2007-06-19 | 2012-01-01 |

La evidencia brasileña se calcula por artículo 41 de la Lei 9.610/1998 (70 años desde el 1 de enero siguiente al fallecimiento) y se fija individualmente en cada ficha. Los archivos fuente son los textos planos originales, no las páginas de presentación. Las cuatro fichas siguen usando el adaptador Gutenberg existente: ID de eBook exacto, espejo oficial, UTF-8 estricto y verificación de título, autor, idioma, ID y aviso de licencia.

Fuentes:
- https://www.gutenberg.org/ebooks/17015
- https://www.gutenberg.org/ebooks/52966
- https://www.gutenberg.org/ebooks/50112
- https://www.gutenberg.org/ebooks/21862
- https://www.planalto.gov.br/ccivil_03/leis/l9610.htm (artículo 41).

**Estado:** autorizadas por registro y derechos; todavía no contabilizadas como adquiridas o entrenadas. Sus SHA-256 de texto/origen y el uso efectivo por los motores dependerán del siguiente ciclo de Actions.

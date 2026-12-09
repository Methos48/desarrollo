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

El snapshot vigente contiene exactamente **148 IDs autorizados**: 31 recolectores Common Voice CC0, 102 archivos de obras de dominio público cuya capa de colección es CC0, 13 obras de Project Gutenberg, un escaneo de dominio público de Indonesia y un split de metadatos CC0 de LibriVox Indonesia. Los derechos de cada obra y su alcance territorial se verifican individualmente; la licencia CC0 de una colección no se usa como sustituto de la verificación de derechos de la obra contenida.

El registro incluye los 30 idiomas. En el ciclo de entrenamiento completo más reciente se adquirieron y validaron fuentes para los 30, aunque seis fichas de Project Gutenberg no pudieron descargarse en ese intento:

- Danés: `project-gutenberg-da-det-graa-hus-12987` y `project-gutenberg-da-stuk-12698`.
- Griego: `project-gutenberg-el-erga-poiimata-pez-34169` y `project-gutenberg-el-ai-dyo-diathikai-32796`.
- Noruego: `project-gutenberg-no-sult-30027`.
- Rumano: `project-gutenberg-ro-povesti-62916`.

Los seis registros fallaron por `SOURCE_NETWORK_RETRIES_EXHAUSTED`; no por licencia, identidad, idioma o calidad del texto. En ese ciclo se adquirieron 142/148 obras. El hecho de que cada idioma tenga otras fuentes válidas no elimina estos seis huecos.

## Recuperación de transporte implementada

El commit `d1772a587357e970b820d82a4e39f2c338f144f0` añade una segunda ruta de descarga: si falla por red o por una respuesta HTTP transitoria/de recurso ausente el espejo oficial `gutenberg.pglaf.org`, el pipeline prueba únicamente la URL HTTPS original de Project Gutenberg guardada para esa obra. La ruta alternativa exige que el host, la ruta y el `ebookId` coincidan exactamente con una de las dos formas oficiales autorizadas.

El texto descargado por cualquiera de las dos rutas pasa por la misma verificación de título, autor, idioma, eBook ID y aviso de derechos. No se usa la ruta alternativa para ocultar contenido mal formado, una discrepancia de metadatos, ausencia del aviso de derechos ni errores HTTP no recuperables (por ejemplo, 403). El origen utilizado queda asociado al resultado de adquisición. Las pruebas nuevas simulan agotamiento de red del espejo y verifican que la ruta oficial original se acepta solo después de validar de nuevo la obra.

## Último entrenamiento completado y límite de interpretación

El último ciclo de entrenamiento completado antes de la recuperación anterior registró:

- 142 obras adquiridas y validadas de 148 autorizadas.
- 112 fuentes destinadas a entrenamiento y 30 fuentes reservadas como holdout independiente (una por idioma); no hubo solapamiento entre ambos conjuntos.
- 1.344 registros estadísticos, 380.790 ejemplos de entrenamiento neural de siguiente punto de código y 1.344 documentos usados por el preentrenamiento especialista de nueve capas.
- Evaluación de siguiente punto de código sobre 59.547 ejemplos de holdout en los 30 idiomas; pérdida media NLL: 3,6544.

La evaluación neural descrita es predicción del siguiente punto de código, no comprensión semántica. El ciclo indicó ejecución de los motores estadístico, neural y especialista, pero **no** certificó comprensión lingüística independiente. La validación Gold independiente seguía en `false`; no había idiomas acreditados por revisión humana externa en las 300 celdas (30 idiomas × 10 dimensiones).

## Organización operativa

- Las solicitudes a Project Gutenberg se serializan con una cola FIFO para evitar ráfagas concurrentes.
- La evidencia legal brasileña común se descarga una sola vez por implementación de transporte y se reutiliza por SHA-256 entre los registros, manteniendo la verificación individual de cada obra/fecha.
- Los textos y checkpoints permanecen fuera de Git. Solo se versionan código, pruebas y metadatos.
- La adquisición, el entrenamiento y la evaluación se contabilizan por sus resultados verificables; el registro de una fuente o una prueba sintética no equivale a entrenamiento ni a comprensión.

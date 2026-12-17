# RUNTIME-30 — recuperación de espejos Project Gutenberg

Fecha: 2026-12-09  
Rama: `main`  
Ámbito: adquisición de las 13 fichas Project Gutenberg autorizadas.  
Ciclo de diagnóstico: #242, commit `061363f`.

## Diagnóstico observado

El ciclo #242 completó su ejecución, pero solo adquirió y validó 135 de las 148 fuentes autorizadas. Las 13 fuentes Project Gutenberg fallidas registraron `SOURCE_NETWORK_RETRIES_EXHAUSTED`. Los eventos del ciclo muestran que los tres motores pudieron entrenarse con las fuentes disponibles; sin embargo, danés y rumano quedaron cada uno con una sola fuente adquirida y no pudieron proporcionar un holdout independiente. La cobertura de holdout fue 28/30 idiomas.

Los fallos fueron de transporte. No se clasifican como contenido adquirido, evidencia de calidad ni error de licencia.

## Política de los endpoints

Project Gutenberg indica que el sitio principal está destinado a usuarios humanos y que la automatización puede provocar bloqueos. Para descargas automatizadas recomienda utilizar mirrors. La lista oficial vigente al 2026-12-09 contiene, entre otros:

- Old Dominion University: `https://mirror.cs.odu.edu/gutenberg/` (colección principal) y `https://mirror.cs.odu.edu/gutenberg-epub/` (colección generada), ambas HTTPS y listadas como conexión de alta velocidad.
- Project Gutenberg/PGLAF: `https://gutenberg.pglaf.org/` (HTTPS; mirror de alta velocidad que incluye `cache/generated`).

Fuentes oficiales:
- https://www.gutenberg.org/dirs/MIRRORS.ALL
- https://www.gutenberg.org/policy/robot_access.html
- https://www.gutenberg.org/help/mirroring.html

No se utilizará el sitio principal como endpoint de descarga automática.

## Cambio de runtime

El acquirer utiliza primero la colección generada HTTPS de ODU, con la estructura documentada por Project Gutenberg (un directorio `epub/{ebookId}/` por libro):

`https://mirror.cs.odu.edu/gutenberg-epub/epub/{ebookId}/pg{ebookId}.txt`

Cuando el endpoint falla con agotamiento de red o un HTTP transitorio/recurso ausente, utiliza el mirror PGLAF:

`https://gutenberg.pglaf.org/cache/epub/{ebookId}/pg{ebookId}.txt`

Cada host tiene un máximo de tres solicitudes Node fetch, cada una con timeout de 20 segundos. Si el runner presenta un fallo de red/TLS en Node fetch, se ejecuta un último respaldo `curl` HTTPS para el mismo host, libro e ID, con timeout/reintento y tamaño limitados. Los redirects se restringen a HTTPS y el host/ID final debe coincidir. Se conserva la validación exacta del título, autor, idioma, eBook ID y aviso de licencia del texto descargado. Errores 403 y errores de contenido, licencia o identidad no activan fallback. El resultado registra la URL y el endpoint utilizado, además del código que activó el fallback.

## Pruebas añadidas

- Cada una de las 13 fichas debe generar exactamente las URL ODU (colección generada) y PGLAF calculadas desde su ID autorizado.
- Si Node fetch agota reintentos de red/TLS, el fallback curl acepta solo el mismo host, el mismo eBook ID y HTTPS; no usa la web principal ni permite redirects a hosts distintos.
- Fallo de red agotado en ODU debe ir a PGLAF y volver a validar el contenido.
- HTTP 404 en ODU puede usar el mismo libro en PGLAF.
- Si ambos mirrors fallan, la adquisición queda fallida; no se utiliza la web principal.
- HTTP 403, cabecera equivocada, identidad distinta o aviso legal ausente siguen siendo errores fatales sin fallback.
- Los límites de reintento y timeout se validan y no permiten configuración ilimitada.

## Criterio de cierre de la incidencia

La corrección de código y sus pruebas no equivalen a adquirir las 13 obras. La incidencia solo se cierra cuando un ciclo real informa los IDs recuperados, los SHA-256 originales/textuales correspondientes y la cobertura de adquisición resultante. Después se vuelve a comprobar la separación entrenamiento/holdout por idioma; cualquier idioma sin dos fuentes independientes permanece sin métrica de holdout.

# RUNTIME-30: recuperación de Project Gutenberg mediante mirrors rsync

**Fecha:** 2026-12-09  
**Área:** `1/` (RUNTIME-30)  
**Alcance:** adquisición transitoria de las obras Project Gutenberg ya incluidas en la allowlist autorizada. No agrega obras ni amplía permisos.

## Motivo

La ejecución privada #301 terminó sus pasos, pero adquirió 135 de las 148 fuentes registradas. Los 13 registros Project Gutenberg agotaron las solicitudes a los mirrors HTTPS ODU y PGLAF. El informe registró 30 idiomas con texto real, pero el conjunto incompleto no produjo nuevas versiones de motor: `engineTrainingExecuted` fue `{ statistical: false, neural: false, specialist: false }`.

## Recuperación implementada

El adaptador intenta ahora, antes de HTTPS, los dos mirrors rsync que constan en el listado oficial de mirrors de Project Gutenberg:

- `rsync.ibiblio.org::gutenberg`
- `rsync.mirrorservice.org::gutenberg`
- `gutenberg.pglaf.org::gutenberg` (servidor oficial Project Gutenberg/PGLAF).

Solo consulta el directorio asociado al ID exacto del ebook, según la jerarquía documentada por Project Gutenberg. Extrae nombres de texto que contengan el ID exacto, aplica límites de tiempo y tamaño, y conserva la verificación estricta del encabezado: título, autor, idioma, número de ebook y aviso de derechos. Si el transporte falla, continúa con los dos mirrors HTTPS existentes. Un encabezado incorrecto o una identidad distinta no se acepta ni se oculta mediante otro fallback.

Los materiales descargados siguen siendo transitorios. No se escriben corpus ni texto claro al repositorio. Las licencias y el registro autorizado no se modifican.

## Reentrenamiento

El commit de recuperación activa `RUNTIME30-FULL-RETRAIN` en el workflow. Ese indicador invalida los checkpoints anteriores y solicita reconstruir los motores estadístico, neuronal y especialista de nueve capas desde las versiones de fuente que efectivamente se adquieran. El resultado del workflow debe indicar las fuentes adquiridas, excluidas para holdout, entrenadas y cualquier fallo residual.

El preentrenamiento de predicción del siguiente carácter y la extracción estadística de rasgos no equivalen a comprensión semántica. La validación humana Gold permanece separada y no se marca como completada por un entrenamiento exitoso.

## Fuentes oficiales de referencia

- Project Gutenberg, lista de mirrors registrados: https://www.gutenberg.org/MIRRORS.ALL
- Project Gutenberg, estructura y mirrors rsync: https://www.gutenberg.org/help/mirroring.html

## Estado de persistencia

La ejecución #301 confirmó el round-trip de un checkpoint cifrado en GitHub Actions Cache, pero el destino privado remoto respondió HTTP 401 (`remote-push-http-401`). El checkpoint de esa ejecución quedó cifrado en cache, pero no se declara persistencia verificada en el repositorio privado remoto. La URL o credencial del almacenamiento privado requiere corregirse en los secretos del repositorio; el código del repositorio no puede modificar secretos de GitHub.


## Refuerzo de recuperación: rsync oficial PGLAF (2026-12-09)

La lista oficial de mirrors y la guía de replicación de Project Gutenberg documentan de forma expresa el módulo principal `gutenberg.pglaf.org::gutenberg`, además de ibiblio y los mirrors alternativos. El runtime incorporó PGLAF como tercer intento rsync, después de ibiblio y UK Mirror Service y antes de los endpoints HTTPS ya existentes.

La ruta conserva el mismo directorio exacto calculado a partir del ID del eBook (dígitos jerárquicos más el directorio del ID). Solo se aceptan archivos de texto cuyo nombre corresponda exactamente al ID fijado; se mantienen los límites de 12 MiB, timeout, UTF-8 y validación del título, autor, idioma, número de eBook y aviso de derechos. La adquisición sigue siendo transitoria y no cambia la allowlist.

**Pruebas añadidas:** simulación de indisponibilidad de ibiblio y Mirror Service seguida de adquisición por PGLAF; comprobación del módulo y directorio esperado para las 13 fichas aprobadas; verificación completa del encabezado antes de aceptar el texto.

**Estado:** el cambio de código y las pruebas quedan integrados en este commit. La recuperación real de las 13 obras solo se contabilizará después de un nuevo ciclo de Actions con sus SHA-256 de origen y texto, conteo de obras adquiridas y cobertura de holdout independiente por idioma.

Fuentes oficiales consultadas el 2026-12-09:
- https://www.gutenberg.org/help/mirroring.html (módulos rsync `gutenberg` y `gutenberg-epub`, sección “Using rsync”).
- https://www.gutenberg.org/MIRRORS.ALL (PGLAF listado como mirror de alta velocidad con rsync oficial).


## Extensión posterior del registro: cuatro nuevas obras

Tras la corrección del transporte se amplió la allowlist a 152 fuentes y 17 fichas Project Gutenberg. Las cuatro adiciones son dos danesas, una griega y una rumana; la documentación de sus datos y fechas territoriales está en RUNTIME30_CORPUS_EXPANSION_2026-12-09.md. Esta ampliación no altera la validación por eBook ID ni permite descargar páginas de catálogo como texto de entrenamiento.

La recuperación real y el estado de entrenamiento de las 17 fichas deben leerse del siguiente ciclo de Actions. Las 13 fallas previas continúan siendo resultados históricos del ciclo #242 y no se contabilizan como descargas correctas.

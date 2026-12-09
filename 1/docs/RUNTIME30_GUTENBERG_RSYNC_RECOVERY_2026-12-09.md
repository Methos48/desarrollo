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

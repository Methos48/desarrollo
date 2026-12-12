# RUNTIME-30 — Recuperación de adquisición Project Gutenberg

**Fecha:** 2026-12-10  
**Repositorio:** `Methos48/desarrollo`, rama `main`, área `1/`.

## Incidente observado

La ejecución Actions `48512869862` falló durante la adquisición del corpus, antes del entrenamiento. La fuente danesa `project-gutenberg-da-hans-raaskov-41956` fue descargada desde el transporte rsync, pero el encabezado no coincidió con la identidad exacta del registro autorizado. El fallo produjo `SOURCE_METADATA_MISMATCH` y abortó el lote concurrente (los demás trabajos recibieron `ABORT_ERR`).

La obra y su registro están correctamente identificados en la allowlist: *Hans Råskov*, Knud Hjortø, danés, eBook 41956. El texto oficial HTTPS de Project Gutenberg confirma esos metadatos y el aviso de licencia. La incidencia está en el fallback del transporte: una respuesta rsync con metadatos obsoletos o incorrectos se trataba como fallo terminal en lugar de rechazarse y probar el espejo HTTPS oficial.

## Corrección

- Se conserva la validación estricta de título, autor, idioma, número de eBook y aviso de licencia.
- Si el archivo rsync falla específicamente la coincidencia de metadatos, se descartan sus bytes y se continúa con los espejos HTTPS oficiales ya fijados.
- Nunca se entrena con el contenido rsync rechazado.
- Se emite el evento `gutenberg-rsync-content-rejected` para trazabilidad.
- Se incorpora una prueba que simula un payload rsync con metadatos erróneos y comprueba que el contenido HTTPS exacto es el único que se devuelve.

## Límites de la afirmación

Esta corrección no cambia la allowlist ni amplía derechos. No demuestra por sí misma adquisición de las 156 fuentes ni entrenamiento. La validación y el reentrenamiento completo deben confirmarse mediante GitHub Actions y el resumen privado de entrenamiento.

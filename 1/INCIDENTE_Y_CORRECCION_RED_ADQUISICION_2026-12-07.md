# Corrección y auditoría de resiliencia de adquisición RUNTIME-30 — 2026-12-08

## Incidente observado
La ejecución histórica `47750676478` registró muestras verificadas en 27 de los 30 idiomas objetivo y terminó con `SOURCE_NETWORK_RETRIES_EXHAUSTED` al descargar la fuente autorizada `commons-id-si-djamin-dan-si-djohan-1918`. El error reportado por Node fue `TypeError`. No se relajaron las validaciones de licencia, procedencia, host, redirecciones, tamaño ni hashes.

## Auditoría del código vigente en main
La revisión del código real en `1/scripts/acquire-train-approved-literature-runtime30.mjs` encontró una discrepancia con la descripción anterior de este incidente:
- El código vigente define `maxAttempts = 4`, es decir, cuatro solicitudes como máximo, no ocho.
- Para errores de red, los tiempos de espera entre solicitudes son 500, 1.000 y 2.000 ms.
- Para respuestas HTTP transitorias (408/425/429/5xx), se respeta `Retry-After` con límite de 30 segundos; si no es válido, se usa backoff de 250, 500 y 1.000 ms.
- Los errores HTTP permanentes siguen fallando inmediatamente.
- La cancelación sigue interrumpiendo la espera y las solicitudes pendientes.
- La descarga alternativa de Wikimedia sigue restringida al host autorizado y conserva validación de URL final, límites de tamaño y limpieza de temporales.

Por tanto, la afirmación anterior de que se ampliaron los intentos de cinco a ocho, junto con la secuencia 1/2/4/8/10/10/10 segundos, no describe el código que actualmente está en `main` y queda expresamente corregida por este registro.

## Cambio reciente y validación técnica
El commit `26639d1a75c5710a7fc94f5ea8a66c05bc140e71` ajustó el primer retardo de reintento de errores de red de 1.000 a 500 ms. El workflow **RUNTIME-30 verification** `47982897631` terminó en `success` para ese commit; compilación y pruebas técnicas del workflow pasaron. La ejecución separada de adquisición/entrenamiento `47982897619` estaba en curso al momento de esta actualización, por lo que todavía no se atribuyen nuevos conteos de adquisición ni resultados de entrenamiento a ese ciclo.

## Refuerzo adicional del fallback Wikimedia — 2026-12-08

El fallback de `curl` para el PDF indonesio estaba limitado a una sola ejecución, aun después de agotar los cuatro intentos de Node fetch. Se añadió una política propia de hasta tres reintentos transitorios de curl, con espera de un segundo y ventana máxima de reintentos de 90 segundos. No se habilitó `--retry-all-errors`: los errores HTTP permanentes no se convierten en reintentables por esta vía. Se mantienen `--fail`, HTTPS-only para protocolo y redirecciones, máximo de cinco redirecciones, timeout por solicitud, límite de bytes, validación posterior del host final y eliminación del directorio temporal privado.

La construcción de argumentos quedó extraída en `createWikimediaCurlArguments` y cubierta por regresión para los límites de reintento, HTTPS, host, tamaño y argumentos inválidos. Commits: `dea1d83` y `2991b32` (implementación), `c381c36` (pruebas). El éxito de adquisición solo se atribuirá cuando el workflow de entrenamiento registre el resultado y el SHA-256 de los bytes adquiridos.

## Alcance y cautelas
La política actual mejora la tolerancia a fallos transitorios dentro de cuatro intentos; no garantiza que un servidor remoto vuelva a estar disponible. Si una fuente falla de forma persistente, no se debe inventar cobertura 30/30 ni entrenar como si esa fuente hubiera sido adquirida. No se modifican los controles de derechos ni integridad para conseguir que el proceso termine.

## Estado verificable
- **Build y verificación técnica del commit 26639d1:** workflow `47982897631`, éxito.
- **Adquisición y entrenamiento posteriores a ese commit:** workflow `47982897619`, en curso al registrar esta actualización; resultado final pendiente.
- **Comprensión lingüística independiente:** no acreditada por esta corrección de red ni por un build verde.
- **Corpus, OCR y perfiles derivados:** permanecen privados y temporales según el flujo configurado; la persistencia duradera solo se acredita con una escritura y restauración comprobables.


## Corrección del fallback Project Gutenberg — 2026-12-09

La revisión del último cambio de transporte detectó que el fallback de los espejos Gutenberg había incorporado `--retry-all-errors`. Esa opción ampliaba los reintentos a errores permanentes y contradecía la política documentada de reintentar solo fallos transitorios. Se elimina.

La configuración corregida conserva `--retry 3`, `--retry-delay 1` y `--retry-max-time 90`, y utiliza `--retry-connrefused` para añadir explícitamente los rechazos de conexión. No utiliza `--retry-all-errors`. Siguen vigentes `--fail`, HTTPS solo para protocolo y redirecciones, máximo de cinco redirecciones, timeout de 30 segundos por transferencia, límite de bytes, validación de host/ID del recurso en la URL final y limpieza de temporales privados.

La prueba de regresión ahora comprueba tanto la presencia de `--retry-connrefused` como la ausencia de `--retry-all-errors`. La corrección afecta únicamente a la resiliencia de transporte: no acredita nuevas fuentes adquiridas, muestras con SHA-256, entrenamiento ni comprensión. Esos resultados se atribuirán solo después de que el workflow de adquisición/entrenamiento finalice y emita su resumen verificable.

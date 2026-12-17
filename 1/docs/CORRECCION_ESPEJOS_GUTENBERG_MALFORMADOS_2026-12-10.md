# Corrección de recuperación ante espejos Gutenberg malformados

**Fecha:** 2026-12-10  
**Ámbito:** `Methos48/desarrollo`, rama `main`, RUNTIME-30.

## Incidente observado

La ejecución GitHub Actions [48515361157](https://github.com/Methos48/desarrollo/actions/runs/48515361157) completó correctamente la auditoría de corpus, el build, las suites de motores e integración, la instalación de herramientas auxiliares y la prueba del ciclo de checkpoint cifrado. Falló en adquisición cuando la fuente `project-gutenberg-el-erga-poiimata-pez-34169` recibió desde un espejo HTTPS un archivo sin el marcador de inicio Gutenberg. El error fue `SOURCE_FORMAT_INVALID`; el lote canceló las descargas concurrentes y no llegó a entrenar ni persistir los tres motores.

La edición canónica de Gutenberg #34169 presenta los metadatos esperados: título griego, autor Kostas Krystalles, idioma Greek y ebook ID 34169, seguidos del marcador de inicio. Esto acota el problema al payload devuelto por el espejo, no a una discrepancia en el registro autorizado.

## Cambio aplicado

El adaptador ahora trata `SOURCE_FORMAT_INVALID` y `SOURCE_METADATA_MISMATCH` como rechazo del candidato de transporte HTTPS, prueba el siguiente espejo oficial fijado y vuelve a validar la obra exacta antes de aceptarla. La secuencia sigue restringida a ODU, Waterloo y PGLAF; no se añade ningún host ni fuente a la allowlist.

Si todos los espejos entregan contenido inválido, se conserva y devuelve el error de validación. No se permite entrar al entrenamiento con texto que no tenga cabecera válida o que identifique otra obra.

## Controles que siguen siendo obligatorios

- Título, autor, idioma y ebook ID exactos.
- Aviso de licencia y redistribución de Project Gutenberg.
- Evidencia de dominio público territorial aplicable a Brasil y prueba legal correspondiente.
- HTTPS en los hosts fijados y verificación de integridad/procedencia.
- Fallos de licencia, acceso no autorizado e integridad siguen siendo fatales; no se interpretan como errores recuperables del espejo.

## Regresión añadida

- Simula el fallo observado: ODU devuelve un payload truncado sin marcador y Waterloo proporciona el texto de la obra exacta; solo el texto validado puede devolverse.
- Comprueba que, si los tres espejos fijados devuelven payloads malformados, la adquisición termina con `SOURCE_FORMAT_INVALID`.
- Mantiene una prueba independiente que verifica que un aviso de licencia inválido o un HTTP 403 no dispara el fallback.

## Estado de entrenamiento

Este parche fuerza un nuevo ciclo completo de entrenamiento estadístico, neural y especialista. El código y las pruebas cubren la ruta de recuperación; la finalización real depende de que la siguiente ejecución supere la adquisición del corpus, registre contadores positivos para los motores, pase la evaluación pre/post sin regresión y persista correctamente el checkpoint cifrado. No se declaran cifras de aprendizaje antes de ese resultado.

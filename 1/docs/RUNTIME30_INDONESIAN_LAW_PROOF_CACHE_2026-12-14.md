# RUNTIME-30 — caché seguro de la prueba legal indonesia

Fecha: 2026-12-14. Rama: `main`.

Las tres fuentes indonesias autorizadas citan la misma URL WIPO Lex de la Ley 28/2014, Artículo 58. Cuando WIPO Lex responde con un fallo de transporte, las tres necesitan el mismo PDF oficial del repositorio BPK y la misma extracción/verificación de texto.

Se añade un caché estrictamente en memoria durante el proceso de adquisición, ligado al cliente HTTP, al extractor PDF, a la señal de cancelación y a la URL exacta. Las llamadas simultáneas comparten la misma promesa; los fallos se expulsan del caché para permitir un reintento posterior. No se guarda la prueba legal en GitHub, checkpoints, archivos permanentes ni artefactos.

**Los controles por obra no se comparten:** cada escaneo continúa verificando su propia ficha de derechos, autor y fecha de fallecimiento, jurisdicción, identidad del PDF, tamaño/SHA-1 fijados, texto OCR y límites de privacidad. La prueba común solo acredita el contenido del Artículo 58 para libros/obras escritas y su plazo; no acredita por sí misma que ninguna obra concreta esté en dominio público.

La prueba automatizada ejecuta concurrentemente los tres registros y verifica que solo se hagan una petición WIPO, una descarga BPK y una extracción PDF, con dos eventos explícitos de reutilización. También se mantienen las pruebas de rechazo de una respuesta legal incompleta o contradictoria.

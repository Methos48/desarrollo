# RabiChaya — auditoría candidata bengalí (14-12-2026)

## Alcance

Se añade una auditoría no mutante para evaluar RabiChaya antes de considerar cualquier ampliación del corpus RUNTIME-30. El dataset publica 348 registros de 46 obras en bengalí, aproximadamente 3,95 millones de caracteres, y declara CC0-1.0. El OCR es no corregido y el propio responsable documenta límites de confianza y de edición. Véase la ficha fijada en el commit `b38ce1a508bd1ba3cd5b52b9dd1d7a376248e8ad`.

## Pin de contenido

- Repositorio: `protibimbo/RabiChaya`
- Revisión inmutable: `b38ce1a508bd1ba3cd5b52b9dd1d7a376248e8ad`
- Archivo: `data/train-00000-of-00001.parquet`
- SHA-256: `edbc5c8742db043bc760d77952c31a938b72fd8b45aaa1aa5b3ccf453984855e`
- Tamaño del Xet pointer: 2,64 MB
- Obras: Rabindranath Tagore (1861–1941); publicación inicial entre 1883 y 1934.

## Exclusión de derechos conservadora

El propio dataset advierte que cinco novelas con primera publicación en 1929 o posterior pueden haber recuperado protección estadounidense mediante URAA. El auditor las excluye expresamente: Jogajog, Shesher Kabita, Dui Bon, Malancha y Char Adhyay. Las 41 obras restantes son anteriores a 1929. El plazo general indio de vida más 60 años expiró el 1-1-2002; el plazo brasileño de vida más 70 años expiró el 1-1-2012.

**No se autoriza entrenamiento con este commit.** La ficha identifica escaneos de reimpresiones de mediados del siglo XX. Aunque la obra subyacente haya pasado al dominio público y la ficha del conjunto declare CC0, la situación de derechos de la edición concreta y su reproducción OCR requiere revisión adicional. Este auditor solo recoge la evidencia y señala esa limitación; no sustituye una autorización de obra/edición.

## Controles ejecutados por el auditor

- descarga HTTPS limitada a hosts de Hugging Face/Xet permitidos, redirects limitados, tamaño máximo, hash SHA-256 exacto y firma mágica Parquet;
- revisión fijada del README, declaración CC0, autoría, conteo de obras y registros, dos identificadores Internet Archive y las cinco exclusiones;
- inspección de los 348 registros y 46 identidades de obra, sin imprimir texto;
- verificación por obra de título, año, autor, idioma, escritura, origen escaneado, derechos declarados e índices de capítulo/historia;
- validación de offsets de página que deben cubrir exactamente el texto, páginas de confianza inferior a 70 descartadas, y retención solo de páginas con confianza suficiente;
- resumen de edición/editoriales y retención OCR por obra, sin guardar texto.

Los offsets del dataset se interpretan como índices de caracteres Python; el adaptador convierte explícitamente el texto a puntos Unicode antes de recortar. Se conserva NFC y ZWJ.

## Estado

Esta entrega es una auditoría de candidato, no una incorporación al registro autorizado. No cambia la allowlist de 187 IDs, no ejecuta entrenamiento, no modifica parámetros y no crea checkpoints. Solo una revisión posterior de derechos de las ediciones y una ejecución que demuestre fuentes separadas por obra, cambios reales y mejoras independientes antes/después podría autorizar el uso futuro.

## Referencias

- [Ficha y esquema RabiChaya](https://huggingface.co/datasets/protibimbo/RabiChaya/blob/b38ce1a508bd1ba3cd5b52b9dd1d7a376248e8ad/README.md)
- [Archivo Parquet fijado](https://huggingface.co/datasets/protibimbo/RabiChaya/blob/b38ce1a508bd1ba3cd5b52b9dd1d7a376248e8ad/data/train-00000-of-00001.parquet)
- [India Copyright Act 1957, Section 22](https://ipindia.gov.in/acts/copyright-act-1957/section-22)
- [Brazil Law 9,610/1998, Article 41](https://www.planalto.gov.br/ccivil_03/leis/l9610.htm)

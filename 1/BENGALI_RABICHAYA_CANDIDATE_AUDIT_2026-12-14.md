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


## Resultado de la auditoría real — Actions #49214890829

La auditoría del Parquet fijado terminó con éxito (tests 6/6 y auditoría de datos completada). El resultado de máquina fue `candidate-audit-passed-not-authorized-not-trained`.

| Medida | Resultado |
|---|---:|
| Archivo real | 2.637.379 bytes |
| Filas inspeccionadas | 348 |
| Obras distintas | 46 |
| Obras candidatas anteriores a 1929 | 41 |
| Obras excluidas por riesgo US-restoration | 5 |
| Tipo de las 41 candidatas | 8 novelas + 33 relatos |
| Registros pertenecientes a las 41 candidatas | 275 |
| Puntos Unicode de alta confianza de las 41 candidatas | 3.100.760 |
| Páginas examinadas en los 46 trabajos | 1.904 |
| Páginas de alta confianza en las 41 candidatas | 1.509 |
| Páginas de baja confianza descartadas | 33 |

La salida comunica `highConfidenceRetention=0.785467`, pero su numerador son los puntos de alta confianza del subconjunto de 41 obras y su denominador son los caracteres de los 46 trabajos, incluidos los cinco excluidos. **No se utiliza ese porcentaje como una tasa de retención comparable, una métrica de calidad del modelo ni aprendizaje.**

### Procedencia y freno jurídico

- Campo de derechos de las filas: `public-domain-in-india`.
- Publisher registrado: `Visva-Bharati, Calcutta`.
- Años de edición en el Parquet: **ninguno** (`editionYears=[]`).
- PDFs de origen: `.rawdata/Tagore/Upanyas-Samagra.pdf` y `.rawdata/Tagore/Galpoguccha.pdf`.
- Ítems Internet Archive: `in.ernet.dli.2015.455797` y `in.ernet.dli.2015.300327`.
- SHA-256 del Parquet: `edbc5c8742db043bc760d77952c31a938b72fd8b45aaa1aa5b3ccf453984855e`.
- SHA-256 de la ficha fijada: `75166fd734e13a42214de00d914665622aff282148b97aece4e3c1aabac7d66d`.

La auditoría verifica el texto de las obras bajo la declaración de dominio público de India y aplica el filtro conservador de las cinco publicaciones desde 1929; no consigue probar el año ni los derechos propios de las reimpresiones de mediados del siglo XX. Esa ausencia de metadatos es material y mantiene el freno. El archivo de resultados informa `trainingAuthorized=false`, `registryEntryCreated=false` y `parametersChanged=false`. Los bytes se leyeron temporalmente, y el proceso informa `rawTextPersisted=false`, `rawTextPrinted=false`, `rawTextUploaded=false` y `rawTextCommitted=false`.

Por tanto, el resultado **no cambia** la allowlist de 187, no añade bengalí como idioma aprendido y no se considera corpus adquirido para entrenamiento. Hace falta verificar los derechos de la edición concreta o conseguir una fuente de primera edición/dominio público con procedencia y términos suficientes.

## Referencias

- [Ficha y esquema RabiChaya](https://huggingface.co/datasets/protibimbo/RabiChaya/blob/b38ce1a508bd1ba3cd5b52b9dd1d7a376248e8ad/README.md)
- [Archivo Parquet fijado](https://huggingface.co/datasets/protibimbo/RabiChaya/blob/b38ce1a508bd1ba3cd5b52b9dd1d7a376248e8ad/data/train-00000-of-00001.parquet)
- [India Copyright Act 1957, Section 22](https://ipindia.gov.in/acts/copyright-act-1957/section-22)
- [Brazil Law 9,610/1998, Article 41](https://www.planalto.gov.br/ccivil_03/leis/l9610.htm)

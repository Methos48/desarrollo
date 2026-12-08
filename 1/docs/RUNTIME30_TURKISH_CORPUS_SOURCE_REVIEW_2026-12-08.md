# RUNTIME-30 — revisión de fuentes turcas CC0 y plan de adquisición

Fecha de revisión: 2026-12-08
Repositorio/proyecto: `Methos48/desarrollo`, rama `main`, carpeta `1/`.

## Objetivo

Ampliar la cobertura turca sin relajar la política del proyecto: solo incorporar a la allowlist activa recursos cuya licencia, procedencia, acceso, integridad, idioma y restricciones hayan sido verificados. Una ficha o una licencia del empaquetado no prueban por sí solas que cada texto subyacente sea reutilizable.

## Fuentes examinadas

### HPLT Monolingual Dataset 3.0 — tur_Latn

- Página oficial del proyecto: https://hplt-project.org/datasets/v3.0
- Distribución oficial y mapas de shards: https://data.hplt-project.org/three/
- Dataset card: https://huggingface.co/datasets/HPLT/HPLT3.0
- Mapa turco: https://data.hplt-project.org/three/sorted/tur_Latn.map
- Licencia declarada para el dataset/paquete: CC0 1.0.
- Escala reportada para turco: aproximadamente 228.90 GB comprimidos, 159.47 millones de documentos y 149.98 mil millones de tokens.
- Formato: shards JSONL comprimidos con Zstandard (`.jsonl.zst`), ordenados por estimación de calidad documental.
- Campos documentados: `text`, `lang`, `prob`, `pii`, `url`, `ts`, `filter`, entre otros.
- Origen: rastreos web de Internet Archive y Common Crawl.
- La documentación declara que HPLT no posee los textos fuente; licencia CC0 al empaquetado. Mantiene procedimiento de notice-and-takedown y asigna al usuario la responsabilidad de cumplir la legislación aplicable.

**Decisión: candidato investigado, NO autorizado para el registro de entrenamiento actual.** La licencia CC0 del empaquetado no resuelve automáticamente los derechos de cada texto web subyacente. Además, el campo `pii` requiere una política de exclusión efectiva a nivel documento/segmento. No descargar masivamente ni entrenar desde HPLT hasta completar revisión jurídica/de procedencia, confirmar semántica exacta de `pii`, diseñar exclusión de PII y validar checksums oficiales por shard.

Posible implementación futura, solo tras aprobación:
1. Descubrimiento limitado del mapa `tur_Latn.map`, fijado a versión y SHA-256.
2. Selección explícita de shards de mayor calidad, sin descarga completa de 228.90 GB.
3. Descarga streaming Zstandard con límites duros de bytes, tiempo, documentos y puntos de código.
4. Validación JSONL estricta; exigir etiqueta de idioma turco y rechazar documentos con cualquier marca PII o metadatos incompletos.
5. Guardar únicamente estadísticas agregadas, hash, procedencia y evidencia de licencia; nunca volcar texto fuente en logs, artefactos públicos o Git.
6. Revisar derechos y política de takedown antes de añadir una entrada activa a la allowlist.

### MaCoCu-tr 1.0

- Registro ELG: https://live.european-language-grid.eu/catalogue/corpus/20179
- Licencia declarada: CC0 1.0.
- El registro indica que no incluye datos personales y ofrece corpus descargable mediante formulario de distribución.
- Escala declarada: 129,813,702 segmentos, 4,346,270,326 palabras y 15,963,922 textos.
- Acceso: formulario de distribución; no es una descarga directa anónima desde el adaptador actual.

**Decisión: candidato prometedor, no adquirido.** No incluirlo en el entrenamiento hasta obtener acceso autorizado, verificar el paquete recibido, comprobar la licencia dentro del paquete y calcular SHA-256 del archivo y del manifiesto. No asumir que la versión 2.0 tiene las mismas condiciones: su registro indica presencia de datos personales.

### Conjuntos turcos excluidos por licencia o acceso

- tascib/turkish-llm-dataset: CC BY-SA 4.0 y mezcla de fuentes con licencias propias; excluido por política CC0/PD estricta.
- Ethosoft/Turkish_corpus: MIT para la compilación, pero mezcla múltiples upstreams y exige revisar licencias originales; no se admite solo por la licencia MIT de la colección.
- METU Spoken Turkish Corpus demo: uso no comercial y acuerdo de usuario; no es CC0.
- MaCoCu-tr 2.0: aunque declara CC0, su registro indica datos personales; no usar sin filtro documentado y autorización explícita.

## Estado RUNTIME-30 del idioma turco

Registro activo actual: dos fuentes turcas:
- Common Voice sentence collector, CC0-1.0, commit y blob SHA fijados.
- Seçme Hikâyeler, dominio público en Estados Unidos y colección CC0-1.0, commit y ruta fijados.

No se añade ninguna fuente candidata de esta revisión al registro activo. La cifra de dos fuentes se mantiene honesta hasta que haya adquisición efectiva y validación del material nuevo.

## Próximo trabajo técnico

- Priorizar MaCoCu-tr 1.0 si se obtiene acceso autorizado: tamaño de muestra potencialmente más manejable que HPLT.
- Preparar un adaptador HPLT 3.0 solo tras resolver derechos subyacentes y exclusión PII; el formato Zstandard y el tamaño total requieren un flujo de streaming y límites por shard.
- Tras la incorporación aprobada, ejecutar el ciclo cifrado y verificar contadores reales, cobertura turca, puntos de código, métricas por motor y checkpoint remoto.
- Mantener separadas las métricas de fuente candidata, fuente autorizada, fuente adquirida, fuente entrenada y evaluación Gold independiente.

## Fuentes y evidencia

- HPLT v3.0: https://hplt-project.org/datasets/v3.0
- HPLT v3.0 dataset card y esquema de campos: https://huggingface.co/datasets/HPLT/HPLT3.0
- HPLT v3.0 términos, licencia de empaquetado y takedown: https://huggingface.co/datasets/HPLT/HPLT3.0
- MaCoCu-tr 1.0: https://live.european-language-grid.eu/catalogue/corpus/20179
- MaCoCu-tr 2.0: https://live.european-language-grid.eu/catalogue/corpus/23209

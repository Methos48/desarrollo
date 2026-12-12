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


### Kitaplar-TR — traducciones automáticas de obras de Project Gutenberg

- Dataset card: https://huggingface.co/datasets/crudfab/kitaplar-tr
- La ficha declara 28,261 libros ingleses de Project Gutenberg traducidos automáticamente al turco, con 3.27 mil millones de tokens Llama 3.2 y 10.97 mil millones de caracteres.
- El autor declara dedicar a CC0 1.0 los derechos que pueda ostentar sobre las traducciones, en la medida permitida por la ley.
- El filtro de derechos de las obras originales se basó en datos de catálogo y año de fallecimiento de colaboradores (1955 o anterior); la propia ficha advierte que no garantiza dominio público en todas las jurisdicciones.
- Las traducciones no fueron evaluadas ni corregidas por personas. La validación automática de calidad y una puntuación FLORES+ de sistema no certifican fidelidad ni comprensión lingüística de cada libro.

**Decisión: candidato secundario, NO incorporado al entrenamiento activo.** Puede servir en el futuro como material suplementario para pruebas de fluidez y cobertura turca, pero no como sustituto de textos turcos originales ni como evidencia Gold. Antes de admitirlo se debe fijar el commit exacto del dataset, recuperar manifiesto libro-a-libro, verificar la condición de dominio público de cada obra en la jurisdicción aplicable, comprobar exclusiones de datos personales y descargar una muestra con SHA-256. Las traducciones automáticas deben etiquetarse explícitamente como sintéticas/traducidas para evitar contaminar métricas de adquisición de texto nativo.
 

### Kitaplar-TR — corpus suplementario de traducción automática (revisión ampliada)

- Ficha del dataset: https://huggingface.co/datasets/crudfab/kitaplar-tr
- La ficha declara 28.261 libros en turco traducidos automáticamente desde obras de Project Gutenberg, 3.27 mil millones de tokens Llama 3.2 y 10.97 mil millones de caracteres.
- La persona publicadora dedica a CC0 1.0 los derechos que pueda ostentar sobre las traducciones, hasta donde la ley lo permite. La selección de obras usa un filtro de catálogo por años de fallecimiento, pero la ficha advierte que no garantiza dominio público mundial.
- No hubo revisión ni edición humana de las traducciones. La ficha describe fragmentos eliminados o marcados como `[…]`, y recomienda mantener separadas las ediciones y obras cercanas al construir particiones de evaluación.

**Decisión: candidato de entrenamiento suplementario, no incorporado aún.** Su licencia declarada y el filtro de obras lo hacen más prometedor que los corpus web de derechos heterogéneos, pero requiere fijar revisión/commit del dataset, inspeccionar manifiestos y metadatos por obra, aplicar el filtro de gaps, verificar las fuentes originales y calcular hashes del material descargado. Si se incorpora, etiquetar cada muestra como `machine-translated`; no mezclarla con texto nativo turco, no usarla para Gold humano ni presentarla como prueba independiente de comprensión. Una traducción automática puede reforzar patrones de idioma, pero también transferir errores de traducción y calcos del inglés.

**Prioridad de ingestión propuesta:** obtener una muestra pequeña reproducible de la revisión fijada, comprobar que las obras fuente cumplen la política territorial adoptada, separar entrenamiento/holdout por obra y evaluar en un conjunto turco nativo independiente antes de habilitar una ingestión mayor.

### Turkish Wikisource — colección de literatura turca

- Dataset derivado y manifiesto: https://huggingface.co/datasets/PiotrSty/trwikisource-literature-turkish
- El snapshot indicado es el dump de Turkish Wikisource del 2026-10-01, con 6,743 registros retenidos.
- La ficha declara que la capa de Wikisource está bajo CC BY-SA 4.0.

**Decisión: excluido.** Aunque algunas obras subyacentes puedan ser de dominio público, la transcripción/capa editorial de la fuente está declarada CC BY-SA 4.0. La política del proyecto no admite CC BY-SA en la allowlist de entrenamiento.

### LATOC — Latin-transliterated Ottoman Turkish Corpus

- Registro Zenodo: https://zenodo.org/records/19444044
- Catálogo de datos de la Universidad de Helsinki: https://datakatalogi.helsinki.fi/items/e5b07535-a1f9-4e49-84bb-0319e4e5359d
- Describe 143 libros otomanos transliterados y estructurados; la ficha indica restricciones de copyright y que el repositorio no incluye los textos en bruto.

**Decisión: no adquirido.** La ausencia de los textos y las restricciones declaradas impiden tratarlo como corpus de entrenamiento CC0/PD disponible. Puede servir como pista bibliográfica, no como fuente activa.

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

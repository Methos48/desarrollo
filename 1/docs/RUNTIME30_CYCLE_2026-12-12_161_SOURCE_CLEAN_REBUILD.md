# RUNTIME-30 — reconstrucción limpia con 161 fuentes (2026-12-12)

## Estado de autorización

La rama `main` usa ahora el registro `RUNTIME-30-LITERATURE-TRAINING-2026-12-12-161` y el snapshot `RUNTIME30-TRAINING-SOURCE-AUTHORIZATION-2026-12-12-161`.

- Fuentes activas: **161**, cada una individualmente autorizada como CC0 1.0 o dominio público verificable.
- Cobertura de idiomas base en el registro: **30/30**.
- Indonesio: dos fuentes activas (Common Voice CC0 y el escaneo de dominio público *Si Djamin dan si Djohan*).
- Turco: tres fuentes activas (Common Voice, *Seçme Hikâyeler* y la entrada MaCoCu estrictamente filtrada). En el ciclo #562, MaCoCu turco fue puesto en cuarentena por 0 registros elegibles de 180.216 candidatos examinados; no se relajó ningún filtro.
- El catálogo de variantes conserva 97 etiquetas. Tras excluir LibriVox, las fuentes exactas activas cubren 47 etiquetas y 18 variantes regionales; `id-ID` sigue en el catálogo, pero no se declara adquirida ni entrenada.

## Incidente LibriVox Indonesia

La entrada `librivox-indonesia-metadata-train-id` apareció indebidamente en el registro de 162 fuentes y fue adquirida y entrenada en el ciclo #562. La revisión posterior confirmó que el parser validaba idioma, ruta y campos vacíos, pero no privacidad a nivel de contenido ni la correspondencia de cada transcripción con una obra individual de dominio público. El adquisidor unía las transcripciones y perdía los límites por libro, de modo que no podía garantizarse una separación completa entre entrenamiento y holdout.

La fuente se retiró del registro y del snapshot; la política la rechaza por identidad y por familia con `SOURCE_RIGHTS_PRIVACY_REVIEW_PENDING`. No debe reintroducirse hasta que exista trazabilidad por obra, derechos verificables de cada libro, auditoría PII, conservación de límites de libro y partición de libros completos disjuntos entre entrenamiento y evaluación.

El ciclo #562 no superó la puerta de aceptación pre/post y no promovió checkpoint. Sus métricas no constituyen aprendizaje aceptado. El cambio de snapshot invalida el bundle de 162 fuentes: la siguiente ejecución debe reconstruir los tres motores desde el conjunto limpio de 161; no debe reutilizar parámetros derivados de la fuente retirada.

## Selección neuronal y aceptación

El commit `472e125438946243033b68d5e33662f88b031920` añadió un filtro de selección de épocas: cada candidata debe cubrir los 30 idiomas y no puede empeorar NLL ni Top-1 por idioma frente a la primera época. Esto es una salvaguarda de selección interna, no una prueba de comprensión ni un sustituto del holdout independiente.

La promoción sigue requiriendo deltas numéricos reales en los parámetros, comparación independiente pre/post por idioma, cero regresiones, al menos una mejora exigida por idioma, procedencia disjunta y persistencia privada cifrada verificada. Los diagnósticos especialistas sin gold validation continúan siendo inconclusos, no aprendizaje aceptado.

## Candidato adicional para indonesio — no autorizado

Se anotó `leiden-manoesia-id-1930` en `source-candidate-review.json`. Los metadatos de Commons/Leiden describen *Manoesia* (1930), por Liem Khing Hoo, como una obra de 70 páginas y 13.54 MB, e indican que el PDF incluye un OCR Paper Capture. El archivo figura como dominio público en Indonesia bajo el artículo 58. La biografía de Wikisource señala 1945 como año de fallecimiento, mientras que los metadatos bibliográficos incrustados de Leiden indican circa 1942; ambas fechas están fuera del plazo de vida más 70 años en 2026, pero la discrepancia requiere reconciliación.

El binario no pudo recuperarse en esta ejecución. Por tanto no se verificaron SHA-1/SHA-256, bytes exactos, páginas, texto OCR, idioma real, PII ni calidad. La obra queda bloqueada; no forma parte de las 161 fuentes y no se atribuye a ella adquisición o entrenamiento. Solo podrá autorizarse tras descargar y fijar el archivo, inspeccionar las páginas, comprobar derechos en Indonesia y Brasil, revisar OCR/privacidad y asignar la obra entera a una sola partición.

## CI y ciclos

- #1047 ejecutó una revisión sobre un commit anterior que aún incluía `id-ID` en una expectativa de cobertura; su fallo es una expectativa obsoleta, no un fallo de motores.
- La corrección de esa expectativa está en `0f63bde175595e8883ec6b5b5cd4f470c0d16c6f`.
- La verificación #1048 está asociada a ese commit; registrar su conclusión solo después de que los cuatro grupos terminen.
- La siguiente ejecución de entrenamiento debe empezar desde el nuevo snapshot de 161 fuentes y reconstruir estadístico, neuronal y especialista; su resultado se contará únicamente si pasa todos los controles anteriores.

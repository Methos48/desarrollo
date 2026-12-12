# RUNTIME-30 — auditoría candidata del corpus turco AYM Norm

Fecha: 2026-12-12  
Estado: **candidato; auditoría automatizada pendiente; no autorizado para entrenamiento**

## Fuente fijada

- Repositorio: mrfg/turkish-court-decisions, duplicado del corpus original hamzabagirsakci/turkish-court-decisions.
- Revisión inmutable: e9062174adcdee8386b94cebd01df7264268e86b.
- Subconjunto: aym_norm (decisiones de control normativo del Tribunal Constitucional de Turquía).
- Archivo: data/aym_norm/train-00000-of-00001.parquet.
- SHA-256 esperado: cde7a617713837f932bc53a959de8749f762c4412a32c7d094aa943a65abe305.
- La ficha publicada declara CC0-1.0 y reporta 5.563 decisiones / aproximadamente 127 millones de caracteres para este subconjunto.

## Auditoría ejecutada por CI

El workflow separado descarga únicamente el README y el archivo Parquet fijados por revisión, restringe todas las redirecciones a HTTPS y hosts autorizados, verifica SHA-256 y procesa las columnas necesarias. La auditoría comprueba identidad del subconjunto, unicidad de registros y hashes, fechas, longitudes Unicode, codificación, duplicados exactos, consistencia de las marcas de anonimización y presencia residual de identificadores nacionales turcos, IBAN, correos y teléfonos. En esta partición el campo por fila `court` puede venir ausente; en ese caso la institución se identifica por la configuración AYM Norm fijada. Cuando `court` sí existe, se exige que corresponda al Tribunal Constitucional turco y se contabiliza su disponibilidad de forma agregada.

La salida de CI contiene únicamente métricas agregadas. No imprime fragmentos del texto, nombres de partes, identificadores de documentos ni datos personales. El archivo se guarda de forma temporal con permisos restrictivos y se elimina al finalizar. No se publica ningún artefacto con texto fuente.

## Límites y decisión

Este conjunto contiene lenguaje jurídico formal, no conversaciones ni una muestra equilibrada del turco cotidiano. No acredita cobertura dialectal, pragmática general ni comprensión semántica. Aunque el autor de la colección declara CC0-1.0, la revisión del archivo no es por sí sola una autorización de entrenamiento.

**La ejecución de auditoría no añade el origen al registro autorizado, no lo descarga a un corpus persistente, no crea checkpoints ni entrena motores.** Para autorizarlo después se requerirá una revisión separada de los agregados de privacidad/calidad y actualizar de forma atómica el registro y su snapshot de autorización, preservando el holdout por origen completo.

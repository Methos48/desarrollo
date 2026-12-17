# Revisión de recurso turco candidato — MaCoCu-tr 1.0

Fecha de revisión: 2026-12-09  
Estado: **candidato CC0 revisado; todavía no adquirido ni autorizado para el pipeline RUNTIME-30**.  
Idioma declarado: turco (BCP 47 base `tr`, ISO 639-3 `tur`).

## Identidad y licencia declarada

- Recurso: Turkish web corpus MaCoCu-tr 1.0.
- Versión/fecha: 1.0, emitido el 2022-04-29.
- Registro persistente: https://www.clarin.si/repository/xmlui/handle/11356/1514
- Identificador: `hdl:11356/1514`.
- Prueba de licencia: CLARIN.SI declara expresamente “CC0-No Rights Reserved” y enlace a CC0 1.0 Universal en el registro del mismo recurso.
- Ficha independiente del European Language Grid: 129.813.702 oraciones, 4.346.270.326 palabras y 15.963.922 textos; declara que la versión 1.0 no incluye datos personales ni sensibles y especifica CC0 1.0.
- Proyecto/procedencia: MaCoCu, con rastreo web centrado en dominios `.tr` y `.cy` durante 2021 y expansión a otros dominios; los documentos conservan metadatos de URL, fecha de rastreo, dominio, tipo de archivo, distribución de idiomas y puntuación de fluidez.

## Activos publicados

1. `MaCoCu-tr.tsv.gz` — 16,5 GB comprimidos; SHA-256 **pendiente de adquisición**; MD5 publicado: `df71875ef50ee6786075b25a9626c9c6`.
2. `MaCoCu-tr.xml.gz` — 14,92 GB comprimidos; SHA-256 **pendiente de adquisición**; MD5 publicado: `3cfe7ae4fd7163e5b06a27234b54ebbc`.
3. `MaCoCu-monolingual.rng` — esquema RelaxNG; MD5 publicado: `3f399538502762ce72ce477550c39abd`.

URL directa del TSV publicado por CLARIN.SI:
`https://www.clarin.si/repository/xmlui/bitstream/handle/11356/1514/MaCoCu-tr.tsv.gz?isAllowed=y&sequence=1`

El registro describe el TSV como recurso a nivel de oración, con URL de la oración, ID de párrafo/oración, SimHash y puntuación de calidad, idioma, fluidez e indicadores para datos personales y sensibles. El formato XML agrega datos de documento y párrafo, incluidos idioma de párrafo y un indicador de información sensible.

## Decisión de ingestión

El recurso **no se agrega todavía** a `authorized-literature-sources-v1.json` ni al snapshot de autorización. Antes de incorporarlo al entrenamiento deben cumplirse todos estos controles:

- Obtener el fichero desde la URL fijada y registrar SHA-256 del archivo real; conservar el MD5 publicado solo como comprobación adicional de integridad.
- Implementar lector streaming acotado (el TSV es demasiado grande para cargarlo completo en memoria).
- Parsear el esquema de forma explícita; rechazar filas con idioma distinto de turco, idioma desconocido, calidad/fluidez insuficiente o cualquier bandera de datos personales/sensibles.
- Aplicar deduplicación por SimHash y límites de muestreo reproducibles; conservar el hash del contenido de texto finalmente usado y la cantidad de filas descartadas por causa.
- Comprobar que la muestra no contiene secretos, datos privados, tokens ni información personal antes de pasar al entrenamiento.
- Registrar URL, versión 1.0, idioma, CC0-1.0, fecha/hora de adquisición, SHA-256 del activo adquirido, SHA-256 de la muestra procesada y política de filtrado.
- Mantener el recurso como **un único sourceId**. Millones de filas o documentos de un mismo corpus no se convertirán artificialmente en múltiples fuentes independientes.

No usar MaCoCu-tr 2.0 como sustituto de esta versión: su ficha de catálogo indica que incluye datos personales. No se usarán fuentes MaCoCu paralelas ni filas inglesas como material turco. No se incorporará ningún modelo, checkpoint ni código de terceros asociado al proyecto MaCoCu.

## Relación con la cobertura actual

El registro canónico de RUNTIME-30 tiene 148 fuentes y el turco tiene dos: un recolector Common Voice CC0 y una obra individual de dominio público. Después de reservar una fuente completa para el holdout, el perfil turco de entrenamiento se queda con una sola fuente. La nueva regla especialista 1.6.0 exige que el mismo rasgo observado se repita en al menos dos sourceId autorizados distintos; por tanto, el motor se abstiene cuando no hay evidencia independiente suficiente. Este umbral no se reducirá para hacer que el turco aparezca como cubierto.

## Resultado de esta revisión

`MaCoCu-tr 1.0` es un candidato relevante por su licencia y metadatos declarados, pero **no hay adquisición, SHA-256, filas procesadas ni entrenamiento atribuidos a RUNTIME-30**. La incorporación queda pendiente de desarrollar y verificar el lector streaming y los controles de privacidad indicados arriba.

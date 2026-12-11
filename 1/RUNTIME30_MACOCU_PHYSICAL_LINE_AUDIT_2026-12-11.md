# RUNTIME-30 — auditoría de líneas físicas de MaCoCu (2026-12-11)

## Incidente y evidencia

El workflow privado de adquisición/entrenamiento `48799594987` falló en el commit
`e108a5b7b63b1260db266737a7dfabeaeb025593`. La verificación técnica independiente
`48799594974` terminó correctamente. El job fallido llegó hasta la adquisición
de las fuentes MaCoCu; compilación, regresiones de motores, controles de privacidad
y ciclo de checkpoint cifrado habían pasado.

Para la fuente turca fijada `macocu-tr-en-20`, el log informó:

| Medida | Valor |
|---|---:|
| Total de líneas de datos fijado en el registro | 1.646.739 |
| Registros TSV lógicos observados (incluye filas en cuarentena) | 1.626.527 |
| Registros válidos | 1.625.378 |
| Filas mal formadas excluidas | 1.149 |
| Saltos de línea dentro de campos entrecomillados | 20.212 |
| Líneas físicas en campos entrecomillados reconocidas por el parser | 20.212 |
| Separadores fuera de campos entrecomillados | 1.626.528 (incluye cabecera) |

La descarga turca superó la comprobación MD5 fijada antes del fallo de conteo.
La diferencia exacta entre el total de registros lógicos observados y el
número fijado por el registro de la fuente era 20.212, igual al número de
saltos de línea encontrados dentro de campos entrecomillados.

**Precisión sobre la semántica del contador:** la ficha CLARIN denomina al valor
1.646.739 como «entries», pero no documenta si el conteo se obtuvo mediante
filas TSV lógicas o líneas físicas. El archivo exacto supera el MD5 publicado y
el conteo físico de datos, calculado como registros lógicos (incluidas las filas
en cuarentena) más saltos dentro de campos entrecomillados y filas vacías,
reconcilia ese valor. Por eso el cambio mantiene visibles los registros lógicos
y hace una reconciliación física separada; no afirma que CLARIN documente el
método físico ni que los saltos incorporen ejemplos nuevos.

La fuente griega `macocu-el-en-10` tuvo un problema distinto: su checksum MD5
observado no coincidió con el checksum autorizado después de un error de lectura
del stream. No se aceptó esa descarga. Requiere reintentar la misma URL fijada y
volver a validar el MD5; esta corrección de conteo no altera ese requisito.

## Corrección aplicada

Se separaron dos magnitudes que no deben confundirse:

1. **Registros lógicos:** registros parseados más registros mal formados puestos
   en cuarentena. Esta cifra gobierna la selección de ejemplos y la calidad.
2. **Líneas físicas de datos:** registros lógicos más los saltos de línea
   contenidos dentro de campos entrecomillados y las filas físicas vacías
   identificadas por el parser. Esta cifra se compara con el total fijado por
   la fuente.

El parser sigue conservando los saltos de línea dentro del texto; no divide un
campo válido en ejemplos adicionales. El parser cuenta CRLF como un salto físico,
aunque contenga dos caracteres, y LF o CR aislados como uno. La aceptación aún
requiere checksum exacto, cabecera de 28 columnas, anchura estricta, límite de
cuarentena, filtros de calidad/idioma/PII/dirección y mínimo de muestra. No se
rellena, recorta ni realinea ninguna fila mal formada.

## Pruebas añadidas

- Un campo entrecomillado con CRLF incrementa dos caracteres de nueva línea pero
  exactamente un salto físico.
- El auditor de líneas reconcilia ejemplos lógicos, filas en cuarentena,
  saltos citados y filas vacías sin aumentar el número de ejemplos.
- El auditor rechaza conteos físicos que no coinciden con el total fijado y
  argumentos inválidos.
- Se conserva la prueba existente del auditor de registros lógicos.

## Alcance

Este cambio corrige el criterio de integridad de líneas para la fuente MaCoCu;
no equivale a corpus adquirido/aceptado ni a aprendizaje nuevo. La fuente turca
solo se puede marcar como aceptada si una nueva ejecución completa la descarga,
MD5, filtros de calidad, selección, entrenamiento, evaluación antes/después y
persistencia cifrada. La fuente griega solo puede aceptarse tras superar su
propio checksum. Ningún cambio de parámetros, mejora lingüística o porcentaje
de aprendizaje se atribuye a esta corrección de parser.

## Procedencia y licencia

La allowlist local fija las identificaciones, URLs, hashes y pruebas CC0 de cada
fuente. La fuente MaCoCu se distribuye bajo CC0-1.0 conforme a la prueba de
derechos archivada junto a su entrada y el registro de CLARIN.SI. La corrección
no cambia licencias ni amplía el alcance de las fuentes aprobadas.

Referencias:
- MaCoCu: https://macocu.eu/
- Prueba CLARIN.SI para la fuente turca: https://www.clarin.si/repository/xmlui/handle/11356/1816
- Workflow de entrenamiento fallido: https://github.com/Methos48/desarrollo/actions/runs/48799594987
- Workflow de verificación técnica: https://github.com/Methos48/desarrollo/actions/runs/48799594974


## Diagnóstico de muestra fallida — 2026-12-11

La ejecución que superó el conteo físico de MaCoCu-tr-en-20 terminó después con
`SOURCE_TEXT_TOO_SHORT`. El selector ya calculaba el número de candidatos,
alineamientos elegibles, segmentos únicos, puntos de código, dominios y
rechazos por causa, pero esos contadores solo se publicaban en el evento de
adquisición exitosa. Por ello el fallo ocultaba precisamente la evidencia
necesaria para localizar el filtro limitante.

Se añadió el evento `macocu-sample-selection-audited` antes del control mínimo.
Incluye únicamente contadores agregados y rechazos por motivo; nunca texto
fuente, filas, hashes ni fragmentos de contenido. Se conserva el umbral de
6.000 puntos de código y todos los controles de calidad, derechos, PII,
dirección, dominio, idioma y duplicados. Esta instrumentación no hace que una
fuente fallida sea aceptada ni constituye aprendizaje nuevo. Su única finalidad
es identificar con precisión qué filtro limita la muestra en la próxima
ejecución.


## Aislamiento de MaCoCu con muestra insuficiente — 2026-12-11

El orquestador ahora trata `SOURCE_TEXT_TOO_SHORT` como fallo local únicamente
cuando procede de una entrada `macocu-parallel-sentence-tsv`. La obra se
registra como fallida y no aporta texto; las demás fuentes aprobadas siguen su
flujo. Los errores equivalentes en otras familias no se rebajan y continúan
siendo fatales. La cobertura de idioma, selección de holdout, parámetros y
evaluación independiente permanecen como puertas obligatorias. No se modifica
ningún umbral de calidad ni se cuenta una descarga rechazada como adquisición.


## Corrección de etiquetas de calidad compuestas — 2026-12-11

La inspección de filas visibles de MaCoCu-tr-en 2.0 mostró que los campos de
calidad de párrafo pueden codificar varios párrafos con etiquetas concatenadas
por `+`, por ejemplo `good+good` o `short+good`. El filtro anterior comparaba
la cadena completa con `good`/`neargood`; por ello rechazaba también
combinaciones donde todos los componentes eran aceptables.

La evaluación ahora divide el valor por `+` y acepta la fila solo cuando **cada**
etiqueta es `good` o `neargood`. Cualquier componente `short`, vacío o
desconocido sigue rechazando la fila. No se modifican los límites de
Bleualign/Bicleaner, PII, dirección de traducción, dominio, deduplicación ni
muestra mínima. Los tres registros MaCoCu del manifiesto describen esta
interpretación por componente.

La prueba de regresión acepta `good+neargood` y `neargood+good`, y rechaza
`good+short`, etiquetas desconocidas y separadores vacíos. El cambio corrige
una lectura de metadatos; solo una nueva adquisición y entrenamiento con
evaluación independiente podrá demostrar si incrementa el aprendizaje.


## Reparación de sincronización de la allowlist — 2026-12-11

La ejecución del commit `73669ee` se detuvo antes de la compilación porque
la auditoría de autorización detectó que las tres entradas MaCoCu del
manifiesto habían actualizado su descripción de calidades compuestas, pero
la política canónica seguía exigiendo la descripción anterior exacta. No se
descargó corpus en esa ejecución.

Se sincronizó la frase de alcance de MaCoCu en
`scripts/external-corpus-policy.mjs` con el manifiesto, conservando todos los
pines individuales (ID, idioma, revisión, URL, hash, entradas, límites y
licencia CC0). Se añadió una prueba que exige que exactamente las tres fuentes
MaCoCu registradas pasen la guardia canónica. No se añadió ni habilitó ninguna
fuente nueva y no cambió ningún criterio de selección de datos.


## Reparación de evidencia de calidad tras el cambio compuesto — 2026-12-11

La primera ejecución del cambio compuesto falló cuatro pruebas porque el objeto
de evidencia seguía haciendo referencia a las variables de calidad originales,
eliminadas al refactorizar la condición. La validación del registro y la
compilación sí pasaron, pero las pruebas MaCoCu fallaron antes de toda adquisición.

Se restauró la captura de los valores normalizados de ambos campos antes de
validarlos y se añadió una aserción que exige que el resultado mantenga los dos
valores compuestos exactos en la evidencia de calidad. La validación sigue
exigiendo que todos los componentes sean good/neargood. Esta reparación elimina
un error de implementación; no constituye una mejora de modelo ni una
aceptación de datos.

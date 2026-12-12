# RUNTIME-30 — ciclo 609: bloqueo de diversidad turca y corrección por relatos independientes

Fecha: 2026-12-12  
Repositorio: `Methos48/desarrollo`  
Rama de trabajo: `work/runtime30-turkish-independent-stories-20261212`  
Ejecución: [RUNTIME-30 authorized corpus training #609](https://github.com/Methos48/desarrollo/actions/runs/48960503688)

## Resultado de #609

El job superó instalación, auditoría del registro, compilación, regresiones de motor/integración/checkpoint, herramientas PDF/OCR y restauración de caché cifrada. La adquisición/entrenamiento terminó con `TRAINING_SOURCE_DIVERSITY_INSUFFICIENT`: el guard calculó `tr=1` obra no-holdout.

- Fuentes adquiridas/validadas: 160/162.
- Obras asignadas a entrenamiento: 130.
- Obras completas reservadas para holdout independiente: 30 (una por idioma base).
- Fugas entre entrenamiento y evaluación: cero.
- MaCoCu turco: 0 filas elegibles después de los filtros autorizados; no aporta texto.
- MaCoCu ucraniano: 6.407 filas anómalas frente al límite fijado de 6.406; se mantuvo rechazado.
- Turco: una sola obra no-holdout quedaba disponible al excluir la obra completa reservada.

El guard detuvo la ejecución antes de entrenar o promover un checkpoint. Por tanto, #609 no acredita cambios de parámetros ni aprendizaje nuevo aceptado. No se redujo la exigencia de dos obras no-holdout y no se cambió ningún filtro MaCoCu.

## Corrección: tres obras turcas con primera publicación individual

El registro previo representaba los cinco relatos de `Seçme Hikâyeler` como una sola entrada. Sin contar el libro completo repetidamente, se reemplazó esa entrada agregada por tres source IDs, cada uno limitado a su sección H2 exacta de la transcripción fijada.

| Source ID | Relato | Primera publicación | Puntos de código verificados en la sección fijada |
|---|---|---|---:|
| `mcm-tr-story-pembe-incili-kaftan-1917` | *Pembe İncili Kaftan* | *Yeni Mecmua*, vol. 1, núm. 17, 1-11-1917, pp. 333–337 | 20.341 |
| `mcm-tr-story-basini-vermeyen-sehit-1917` | *Başını Vermeyen Şehit* | *Yeni Mecmua*, vol. 1, núm. 20, 22-11-1917, pp. 395–398 | 17.477 |
| `mcm-tr-story-kasagi-1919` | *Kaşağı* | *İfham*, 22-09-1919 | 6.423 |

Los tres relatos son atribuidos a Ömer Seyfettin (11-03-1884 a 06-03-1920). Las fechas de primera publicación se fijaron a partir de referencias bibliográficas independientes; no se dedujeron del año de la colección. La transcripción MCM identifica el texto como transliteración latina de originales otomanos pre-1929, con conversión ortográfica y no una nueva edición.

### Evidencia bibliográfica fijada

- *Pembe İncili Kaftan*: https://search.trdizin.gov.tr/tr/yayin/detay/1113216/pembe-incili-kaftan-ekseninde-suleyman-sevket-tanlinin-yayinlarinda-tarihi-kisiliklere-mudahale
- *Başını Vermeyen Şehit*: https://dergipark.org.tr/tr/download/issue-full-file/62728#page=106
- *Kaşağı*: https://acikerisim.erdogan.edu.tr/server/api/core/bitstreams/9c3acdc2-2b2f-4bfe-afe3-529661d1dc3d/content#page=86
- Biografía/fecha de fallecimiento del autor: https://www.iskultur.com.tr/yazarlar/omer-seyfettin

## Controles implementados

- El registro MCM sigue fijado al repositorio `tideswellgroup/multilingual-classics-markdown`, commit `9b46e42725b2a7409d057eed93498682a3801099`, ruta `books/tr/Ömer Seyfettin/Seçme Hikâyeler.md` y licencia de colección CC0-1.0; la obra mantiene la declaración individual de dominio público en Estados Unidos.
- El validador canónico admite solo esos tres IDs, títulos, encabezados, fechas, URL de prueba, autor, jurisdicción y metadatos de muerte fijados. Un ID anterior del libro indiviso o un metadato alterado se rechaza.
- El adquiridor verifica el commit/archivo, manifiesto y frontmatter antes de extraer. Selecciona solo un H2 NFC único; no encuentra o encuentra varias veces el encabezado = fallo cerrado.
- El texto final de un relato termina antes del siguiente H2, de modo que no se mezcla texto de relatos hermanos.
- El identificador inmutable de versión añade `#story:<heading>` a la versión Git compartida. La procedencia del relato, fecha de publicación y URL bibliográfica se conserva en el ledger.
- Se añadieron pruebas de regresión para encabezado exacto, ausencia/duplicación de encabezado, exclusión de secciones hermanas, versión distinta por relato, pines de derechos y rechazo del ID antiguo.

## Nuevo registro autorizado

- Registro: `RUNTIME-30-LITERATURE-TRAINING-2026-12-12-164`.
- Snapshot: `RUNTIME30-TRAINING-SOURCE-AUTHORIZATION-2026-12-12-164`.
- Fuentes registradas: 164 en los 30 idiomas.
- Turco: 5 source IDs registrados (Common Voice, MaCoCu y tres relatos).
- Fuentes de tipo `cc0-repository-file`: 104.

El cambio crea unidades de obra separadas de forma verificable, pero no acredita todavía la adquisición de los tres relatos. Tras la partición por obra, uno de los cinco IDs turcos puede reservarse para holdout; quedarán cuatro candidatos no-holdout en el registro. MaCoCu debe seguir excluido de las obras efectivamente entrenadas mientras produzca cero filas elegibles. La siguiente ejecución debe demostrar que al menos dos obras turcas distintas fueron adquiridas e incorporadas a entrenamiento, además de reservar una obra completa independiente.

## Próxima aceptación obligatoria

El siguiente ciclo debe completar: auditoría CC0/dominio público e integridad SHA, extracción de las secciones exactas, adquisición real, split completo por relato sin fuga, cambios de parámetros/adaptadores cuantificados, métricas before/after por idioma, cero regresiones de los gates y checkpoint cifrado con round-trip verificado. Los resultados de #595 no se transfieren a esta nueva versión del conjunto de fuentes. No se declara aprendizaje nuevo ni porcentaje de comprensión por la incorporación del registro.

## Promoción a main y siguiente ciclo — 2026-12-12

Esta revisión cambia la identidad exacta del corpus autorizado y, por ello, no reutiliza ni promueve checkpoints anteriores de 162 fuentes. El push de promoción solicita una reconstrucción desde cero de los tres motores con el presupuesto configurado de 120.000 puntos de código por idioma, conservando la auditoría exacta del registro, el holdout por obra, la diversidad mínima de dos obras de entrenamiento, la evaluación pre/post por idioma, los controles de no regresión y la persistencia cifrada. La promoción de código y la activación del workflow no se cuentan como aprendizaje; el estado de aceptación depende del resultado del entrenamiento y del holdout.

## Diagnóstico y reparación del fallo de regresión #610 — 2026-12-12

El primer replay de la ampliación de fuentes (workflow #610, run `48962738269`) se detuvo antes de adquisición por dos expectativas de prueba desactualizadas y una omisión real en el ledger:

1. El test histórico del inventario previo esperaba 151 source IDs; tras sustituir una entrada turca por tres relatos, el mismo baseline excluyendo las 11 obras Gutenberg nuevas contiene 153 IDs. Se actualizó la expectativa de conteo sin modificar el selector de holdout.
2. El checkpoint construía `sourceVersionId` con `segmentTitle`, `firstPublicationDate` y `publicationProofUrl`, pero el objeto `sourceLedger` no persistía esos campos. En una reanudación, la migración no podía recomponer la identidad inmutable de las historias y los clasificaba como fuentes nuevas; por eso la prueba detectó entrenamiento estadístico/neuronal repetido al forzar únicamente una reconstrucción especialista.

Corrección: el ledger ahora persiste `repositoryBookTitle`, `segmentTitle`, `firstPublication`, `firstPublicationDate`, `publicationProofUrl`, `authorDeathYear` y `sourceVariety` junto a cada source ID. Las regresiones exigen que los tres relatos conserven la misma procedencia en el informe y, para los que entrenan, en el checkpoint; también verifican que el ciclo de reanudación pueda reconocer fuentes idénticas y reutilizar los motores estadístico/neuronal mientras reconstruye solo el especialista ante un cambio de esquema.

Validación: el job de regresiones de entrenamiento #611 (`48963251703`) superó instalación, auditoría de fuentes, build y toda la suite de motores/integración/checkpoints (paso 7 `success`). La verificación paralela #1098 (`48963251656`) pasó ya registry/language-source coverage e integración; las suites de motores y corpus continuaban ejecutándose al registrar esta nota.

El cambio de ledger no constituye aprendizaje: #610 no llegó a adquirir corpus ni a actualizar parámetros. El siguiente ciclo se fuerza a reconstruir los tres motores con hasta 120.000 puntos de código por idioma, manteniendo los 164 IDs exactos, el holdout completo, la diversidad mínima y las puertas pre/post/no-regresión.


## Dos relatos turcos más autorizados — 2026-12-12

Se añaden solo las secciones H2 *Falaka* (11.484 puntos de código) y *Diyet* (17.543), del mismo archivo MCM fijado. Sus publicaciones originales están documentadas por Marmara Üniversitesi y Türk Dil Kurumu. Cada segmento se extrae sin obras hermanas, se identifica por encabezado y conserva split completo por obra. El snapshot pasa a 167 IDs y siete registros turcos. La inclusión en allowlist no significa que las nuevas secciones hayan sido descargadas o entrenadas; el siguiente ciclo debe validar adquisición, hash, holdout, parámetros y no-regresión.

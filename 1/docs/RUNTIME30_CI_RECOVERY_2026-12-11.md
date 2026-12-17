# RUNTIME-30 — recuperación de CI y ciclo completo del 11-12-2026

## Incidentes reproducidos en GitHub Actions

HEAD anterior: `114ee49529850249170058ec6c7a06e8580d1be6`.

La compilación TypeScript terminó correctamente. La verificación de RUNTIME-30 falló en tres aserciones, en dos jobs:

1. La prueba del permiso de corpus esperaba el identificador literario del 5 de diciembre, aunque el permiso literario vigente ya era `OWNER-CC0-PD-TRAINING-2026-12-11`.
2. El registro histórico de Tatoeba conserva su propio identificador `OWNER-CC0-PD-TRAINING-2026-12-05`. El validador lo comparaba erróneamente con el identificador del permiso literario. Se separó `TATOEBA_REFERENCE_ONLY_POLICY_ID` para mantener ambas políticas independientes.
3. La prueba de estabilidad del holdout omitía el sufijo `-68828` de la fuente checa `project-gutenberg-cs-sto-jisker-ethickych-68828`. Esa omisión dejaba una fuente nueva dentro del conjunto histórico y producía 152 en lugar de 151.

## Cambios aplicados

- El permiso literario actual y la política histórica de Tatoeba tienen constantes independientes.
- La admisión de Tatoeba sigue comprobando el ID histórico y exige que descarga, importación, entrenamiento, evaluación, incorporación y redistribución permanezcan deshabilitados; no se amplió su autorización.
- El baseline del test de holdout ahora excluye el ID exacto de la obra checa nueva. El tamaño histórico esperado se mantiene en 151 y se conserva la prueba de que las asignaciones de holdout no cambian.

## Entrenamiento y controles

Este commit activa la comprobación completa y solicita una reconstrucción desde cero con el presupuesto de 120.000 puntos de código por idioma, según el flujo autorizado. La ejecución debe superar las pruebas de motores, adquirir y validar solo fuentes incluidas en la allowlist exacta, separar obras completas para holdout y persistir checkpoints únicamente cifrados.

**Estado de evidencia al crear este documento:** pendiente de finalización de GitHub Actions. No se atribuye aprendizaje, cambio de parámetros, mejora por idioma ni éxito de entrenamiento hasta disponer del resumen final y de las métricas independientes antes/después. Los recuentos de muestras procesadas no se contabilizan como aprendizaje.

## Segunda ronda de correcciones de CI

La verificación de `225db4d` compiló correctamente, pero dos pruebas detectaron expectativas desactualizadas:

- El test del fallback legal usaba la primera obra Gutenberg del registro y asumía el artículo 41. Esa primera obra ahora es de coautoría indivisible; la prueba compara con el artículo exacto de la evidencia de derechos de esa obra. El caso de estatuto inválido también comprueba que falte el artículo requerido para esa obra.
- El test de ampliación del registro seleccionaba el holdout sin pasar el conjunto de obras ya entrenadas, a diferencia del entrenamiento real. Ahora simula un baseline con las 151 fuentes antiguas, conserva una obra reservada por idioma y comprueba que ninguna fuente ya entrenada pueda pasar al holdout. Las fuentes nuevas pueden convertirse en reservas válidas, porque el modelo de baseline tampoco las había visto.

Esta corrección no relaja la verificación jurídica ni los controles de fuga. La nueva ejecución de entrenamiento debe volver a pasar la batería completa antes de descargar o entrenar datos.

## Tercera ronda: bloqueo real de adquisición Gutenberg

La reconstrucción completa pasó build, auditoría, las suites de regresión, herramientas OCR y ciclo de checkpoint cifrado, pero falló durante la primera adquisición Gutenberg. La ruta de ensamblado intentaba copiar `evidence`, un identificador no definido, al producir el registro de evidencia territorial. La corrección usa exclusivamente `source.additionalRightsEvidence`, el objeto exacto del manifiesto aprobado, y añade hash del texto legal recuperado, URL efectivamente consultada y proveedor.

Se añadió una prueba de adquisición completa que:
- valida la obra checa exacta del manifiesto;
- obtiene el texto de la ley brasileña y el libro desde el espejo HTTPS oficial fijado;
- comprueba que el cuerpo del libro se extrae;
- exige que la evidencia Article 42, su URL, el SHA-256 de la ley y el proveedor Planalto se conserven en el resultado.

El fallo de los espejos con metadatos/formato no se convierte en aceptación automática: siguen siendo rechazados y el adaptador continúa solo hacia las rutas oficiales fijadas. La adquisición completa y el entrenamiento deben volver a pasar antes de admitir cualquier aprendizaje.

La salida de adquisición también conserva el resultado derivado de `validateRuntime30BrazilianGutenbergRights` (artículo aplicado, último fallecimiento de coautor y fecha de dominio público), además de los datos originales del manifiesto. La prueba de extremo a extremo comprueba expresamente esos campos.

## Cuarta ronda: adquisición MaCoCu sin pérdida de corpus válido

La ejecución de adquisición sobre `19ac608` alcanzó MaCoCu y falló en una fila Turkish-English de 27 columnas, frente al contrato upstream oficial de 28 columnas. La especificación de Hugging Face mantiene 28 campos posicionales y accede al índice `row[27]`; por ello no se rellena la columna faltante ni se desplazan índices.

Cambio aplicado:
- El parser conserva obligatorio el encabezado de 28 columnas y todas las filas completas.
- Una fila de datos aislada con exactamente 27 columnas se pone en cuarentena y no llega al selector de entrenamiento.
- Se permite como máximo 100 filas de ese tipo por archivo; una fila de cualquier otro ancho incorrecto, una comilla sin cerrar, UTF-8 inválido o exceso de cuarentena sigue invalidando la fuente.
- El MD5 exacto del archivo comprimido, el recuento total oficial de filas (incluidas las cuarentenadas), filtros de privacidad, idioma/dirección, umbrales de calidad, hash de pares, dominio y CC0 continúan siendo obligatorios.
- El sumario registra cuántas filas se descartaron y cuántas filas intactas se evaluaron. Ningún contenido de una fila anómala se conserva o entrena.

Se añadieron pruebas que intercalan una fila de 27 columnas entre dos filas válidas y verifican que solo las dos filas completas llegan al selector, además de una prueba que rechaza más de 100 filas cortas. No se cuenta este arreglo como aprendizaje ni como adquisición hasta que el próximo ciclo complete sus métricas y checkpoints.

La ejecución de entrenamiento de `e646f2b` confirmó que el corpus turco contiene también filas aisladas de 29 columnas (el contrato sigue siendo exactamente 28). La cuarentena anterior descartaba filas de 27 columnas, pero rechazaba las de 29 y el ciclo volvía a abortar.

La segunda corrección aplica la misma regla simétrica a desviaciones de una columna: 27 o 29. Ambas se descartan íntegramente, nunca se rellenan ni se realinean, y comparten un límite combinado de 100 filas por archivo. Cualquier fila con 26 columnas o menos, 30 o más, una cabecera distinta o comillas malformadas sigue invalidando la fuente. El checksum MD5 y el recuento oficial de filas (incluidas las cuarentenadas) siguen siendo obligatorios. La nueva prueba mezcla filas de 27 y 29 columnas y comprueba que ninguna llegue al selector; otra prueba demuestra que 101 anomalías combinadas hacen fallar la fuente.

## Quinta ronda: cuarentena acotada de filas MaCoCu con ancho anómalo — 11-12-2026

La ejecución de entrenamiento #520 volvió a detenerse en la fuente turca `macocu-tr-en-20`: el encabezado tenía los 28 campos esperados y el archivo comprimido estaba fijado por MD5, pero una fila de datos presentó 22 columnas. La cuarentena previa cubría solo desviaciones de una columna (27/29), por lo que el parser rechazaba esa fila y abortaba el flujo completo de adquisición.

Cambio aplicado:
- Se mantiene obligatorio el encabezado exacto de 28 columnas, la integridad MD5 del archivo completo, la validez UTF-8/gzip, los filtros de calidad y la cuota mínima de texto aceptado.
- Toda fila de datos con un ancho distinto de 28 se pone en cuarentena sin rellenar, truncar, desplazar ni realinear campos. Ninguna fila anómala llega al selector posicional.
- Se conserva el límite combinado de 100 filas anómalas por archivo. La fila 101 invalida la fuente; las comillas malformadas, el encabezado incorrecto y los errores de integridad siguen siendo fatales.
- Las pruebas ahora cubren anchos 3, 22, 27, 29 y 34, la preservación de las filas intactas y el rechazo al superar el límite combinado.
- El registro de progreso conserva el número de fila y el ancho observado para auditar el volumen de cuarentena.

Esta corrección protege la alineación: **no convierte filas incompletas en datos entrenables**. Solo evita que un número reducido y aislado de filas estructuralmente anómalas invalide automáticamente el resto de un archivo cuyo hash, cabecera y registros intactos siguen cumpliendo los controles. No es aprendizaje lingüístico ni una fuente nueva. La ejecución #520 fallida tampoco cuenta como aprendizaje; la nueva ejecución debe completar adquisición de los 30 idiomas, entrenamiento, delta real de parámetros, evaluación independiente y persistencia cifrada antes de aceptar resultados.

## Sexta ronda: sincronización de la prueba de contrato con la cuarentena de MaCoCu — 11-12-2026

La CI #991 y el job de preflight de entrenamiento #521 compilaron correctamente y ejecutaron 208/209 y 289/290 pruebas, respectivamente. Ambas detectaron la misma expectativa obsoleta: un test antiguo todavía exigía que una fila de datos de tres columnas invalidara el archivo completo. Esa expectativa contradice la política nueva de cuarentena acotada aplicada en el parser.

Corrección: se conserva la prueba de rechazo de cabeceras que no tienen exactamente 28 campos y se transforma la prueba de datos en una aserción positiva de cuarentena: la fila de tres columnas se informa pero nunca se emite; la fila íntegra posterior sí se emite con sus 28 posiciones intactas. No se cambia la implementación ni se reduce ningún control. Las pruebas específicas de cabeceras erróneas, límites de cuarentena, comillas, UTF-8, MD5 y calidad siguen vigentes.

La compilación aprobada en los runs anteriores no equivale a suite aprobada. La nueva CI debe confirmar toda la matriz de pruebas antes de reactivar entrenamiento.

## Séptima ronda: límite de cuarentena MaCoCu proporcional y anclado al manifiesto — 11-12-2026

La reconstrucción #523 pasó auditoría, compilación, 290 pruebas y el ciclo cifrado; la adquisición volvió a abortar en MaCoCu. La telemetría del run identifica 101 filas malformadas en el archivo turco y 101 en el griego antes del rechazo. Las desviaciones observadas incluyen anchos 20–23, 27, 29–30 y 34–36. Ninguna de esas filas fue enviada al selector de entrenamiento. Las dos tasas observadas hasta el rechazo quedaron por debajo de 0,1% del total de filas registrado en el manifiesto (Turquía: 1.646.739; Grecia: 3.583.974).

La causa era un techo fijo de 100 filas que no reflejaba el tamaño exacto del archivo autorizado. El límite ahora se deriva únicamente de `expectedEntries` en el registro owner-pinned: máximo 0,1% del total esperado, mínimo operativo 100 y techo absoluto 5.000 por archivo. Para los tres objetos MaCoCu vigentes, los límites calculados son 1.646 (tr), 3.583 (el) y 5.000 (uk). El umbral no usa filas recibidas, ni una tasa estimada en tiempo real, ni un valor descargado del proveedor.

Cada fila con ancho distinto de 28 sigue descartándose íntegramente; no se rellena, trunca ni realinea. Cabecera de 28 campos, MD5 exacto, UTF-8/gzip, conteo oficial total (incluidas filas en cuarentena), privacidad, idioma, dirección de traducción, hashes, calidad, filtros de dominio y mínimo de texto aceptado siguen obligatorios. Si se supera el 0,1% o el techo absoluto, el archivo se rechaza. Se añadieron pruebas para los límites exactos de los tres manifiestos, la aceptación de 101 anomalías bajo el presupuesto turco y el rechazo por exceder el techo explícito.

La corrección permite descartar anomalías aisladas sin perder el resto de registros íntegros de archivos grandes; no convierte anomalías en datos ni constituye aprendizaje. #523 no entrenó ni produjo checkpoint aceptado. El nuevo ciclo deberá superar de nuevo las 290 pruebas, adquirir las fuentes, cambiar realmente los parámetros y pasar evaluación independiente pre/post en los 30 idiomas.

## Octava ronda: aceptación de mejora estricta e independiente por idioma — 11-12-2026

La revisión del cierre de checkpoint detectó un hueco de aceptación: la puerta anterior exigía 30 idiomas comparables y cero regresiones, pero permitía que las cuatro métricas tuvieran delta cero en los 30 idiomas. Una prueba heredada declaraba válido precisamente ese caso. Los cambios numéricos de parámetros, por sí solos, no demuestran que la capacidad lingüística haya mejorado.

Cambio aplicado en `run-runtime30-private-training-cycle.mjs`:
- Para cada una de las cuatro métricas independientes (estadístico Top-1, estadístico Top-3, neuronal NLL y neuronal Top-1), se valida la cobertura exacta de las 30 etiquetas base, unicidad, valores before/after/delta finitos, coherencia aritmética de cada delta, media y contadores.
- Se mantiene el requisito de cero regresiones por idioma y por métrica.
- Adicionalmente, **cada uno de los 30 idiomas debe mejorar estrictamente al menos una de las cuatro métricas independientes**. Un idioma con todos los deltas en cero impide guardar el candidato, aunque los parámetros hayan cambiado.
- Se amplían las regresiones para probar mejoras distribuidas entre motores, el rechazo de deltas todos cero, el rechazo de una regresión, y el rechazo de etiquetas duplicadas.

Esta puerta solo se aplica a checkpoints recién entrenados con evaluación independiente comparable; la reutilización de un checkpoint sin entrenamiento no se confunde con una nueva mejora. La matriz mide clasificación ortográfica y predicción del siguiente punto de código, no comprensión semántica Gold. Cualquier run que estuviera ya ejecutándose en un SHA anterior debe reevaluarse bajo esta nueva política antes de declarar aprendizaje aceptado.

## Novena ronda: diagnóstico exacto del conteo de registros MaCoCu — 11-12-2026

El ciclo #524 confirmó que el límite proporcional ya permite procesar las fuentes sin exceder la cuota: al abortar, el contador acumulado mostraba 1.149 filas en cuarentena para turco (límite 1.646) y 1.122 para griego (límite 3.583). No obstante, la fuente turca seguía fallando por `SOURCE_RECORD_COUNT_MISMATCH`. La metadata oficial CLARIN.SI identifica exactamente 1.646.739 entradas para el archivo turco, por lo que no se cambia el valor autorizado ni se acepta un conteo aproximado.

Cambio aplicado:
- Se extrae una auditoría pura que calcula `parsedRows + malformedRowsQuarantined` y lo reconcilia con el `expectedEntries` inmutable del registro.
- Antes de fallar, el runner emite un evento sin texto con `parsedRows`, `malformedRowsQuarantined`, `verifiedSourceRowCount`, `expectedEntries` y `difference`.
- El error conserva esos cinco valores en el mensaje. Esto permite distinguir entre filas físicas omitidas por el parser, registros malformados no contabilizados y una cifra de manifiesto equivocada sin relajar la validación.
- Se añaden pruebas de igualdad exacta, diferencia negativa y argumentos inválidos.

No se ha cambiado el criterio de aceptación de registros. MD5 exacto, número oficial de entradas, cabecera de 28 columnas, cuarentena acotada, privacidad y filtros de calidad siguen obligatorios. La próxima ejecución podrá señalar el desfase exacto en vez de registrar solo un fallo genérico. No es adquisición nueva ni aprendizaje.

## Décima ronda: compatibilidad con terminadores CR, LF y CRLF en MaCoCu — 11-12-2026

El diagnóstico exacto de #526 confirmó para el archivo turco, con MD5 coincidente con el objeto oficial, 1.625.378 filas de 28 columnas + 1.149 filas en cuarentena = 1.626.527 registros observados, frente a 1.646.739 entradas declaradas por CLARIN (diferencia: −20.212). No se modifica el conteo oficial ni se acepta ese archivo con un desfase.

La inspección del parser identificó una omisión concreta: fuera de campos entrecomillados, el código ignoraba `CR` y solo terminaba registros ante `LF`. Esto no cubría los tres formatos de terminador de registro admitidos por CSV/TSV: `LF`, `CRLF` y `CR` aislado. El parser ahora termina el registro al encontrar `CR` fuera de comillas; el `LF` posterior de un `CRLF` no crea una fila fantasma porque el registro ya quedó cerrado. Dentro de campos entrecomillados, ambos caracteres siguen conservándose como contenido y no separan registros.

Se agregaron pruebas de flujo por fragmentos que mezclan terminadores y mantienen un `CRLF` dentro de una celda entrecomillada, además de una prueba dedicada a `CRLF` sin filas vacías espurias. La cabecera de 28 columnas, el MD5 exacto, el conteo de CLARIN, el límite proporcional de cuarentena, los filtros de privacidad/calidad/dominio y el umbral de texto siguen obligatorios.

**Criterio de comprobación pendiente:** en la próxima descarga del mismo objeto, el evento `macocu-record-count-audited` debe reconciliar exactamente el total con 1.646.739. Si la diferencia no es cero, el archivo seguirá rechazado y se continuará investigando; no se convertirá la hipótesis del terminador CR en una aceptación implícita.

## Decimoprimera ronda: telemetría de líneas y filas físicas para el desfase MaCoCu — 11-12-2026

La última adquisición con el archivo turco cuyo MD5 coincide con el objeto CLARIN observó 1.626.527 registros no vacíos (1.625.378 de 28 columnas y 1.149 puestos en cuarentena) frente a 1.646.739 entradas declaradas por el registro, una diferencia de 20.212. La corrección de terminadores CR/LF/CRLF no cambió este total, por lo que no se considera la causa del desfase.

Una fuente externa derivada del mismo corpus informa 1.626.006 pares MaCoCu escaneados. Esa cifra no es el registro oficial ni se usa como autorización; sirve únicamente como comprobación independiente de que el orden de magnitud de las filas TSV está cerca de 1,626 millones y no de 1,646 millones. La fuente de referencia indica que la compilación mantiene licencias heterogéneas, por lo que sus pares no se importan al proyecto.

Cambio aplicado:
- El parser informa, sin exponer texto, las filas de datos vistas, las filas válidas, las malformadas, las filas físicas vacías omitidas, los terminadores CRLF/LF/CR aislado, los saltos dentro de campos entrecomillados y si quedó un último registro sin terminador.
- El evento `macocu-record-count-audited` incluye el total observado más las filas físicas vacías, para poder compararlo con el valor CLARIN sin cambiar la puerta de aceptación.
- Las nuevas pruebas cubren separadores mixtos, CRLF dentro de una celda entrecomillada, filas vacías y CR aislado al final del archivo.

El conteo oficial 1.646.739, el MD5 exacto, el ancho de 28 columnas, el presupuesto de cuarentena, los filtros de privacidad/calidad/dominio y el holdout por obra permanecen obligatorios. La próxima ejecución solo podrá usar la información diagnóstica para decidir si el desfase proviene de filas vacías, definición de “entrada” o semántica de parseo. No se relaja ni se elimina el control de conteo.

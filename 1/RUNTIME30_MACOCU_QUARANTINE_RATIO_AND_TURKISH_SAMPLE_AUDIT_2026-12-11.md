# RUNTIME-30 — auditoría de cuarentena MaCoCu y muestra turca (2026-12-11)

## Evidencia del ciclo #541

El entrenamiento se detuvo antes de iniciar los motores por `RUNTIME30_SOURCE_FAILURE_REPORT_INVALID`. La causa fue una desconexión entre dos contratos: el adaptador MaCoCu podía aislar una fuente exacta tras un exceso de filas mal formadas y checksum verificado, pero `isApprovedTransientSourceFailure` no reconocía `SOURCE_QUARANTINE_LIMIT_EXCEEDED` como rechazo local de MaCoCu.

### Ucrania — `macocu-uk-en-10`

- El objeto está fijado por autorización CLARIN.SI y `expectedEntries=6.406.287`.
- La ejecución se detuvo en la fila mal formada 5.001 mientras el límite absoluto vigente era 5.000; solo se habían procesado 1.955.737 registros en ese momento.
- No se conoce el total final de filas mal formadas, porque ese ciclo paró en el techo. No se declara que el corpus completo haya superado la proporción permitida.
- El límite proporcional autorizado es 0,1 %: `floor(6.406.287 × 0,001) = 6.406` filas. El techo fijo anterior de 5.000 estaba por debajo del propio límite proporcional.

### Grecia — `macocu-el-en-10`

- MD5 del archivo comprimido verificado y recuento físico de 3.583.974 líneas reconciliado exactamente con el manifiesto.
- 2.700 filas mal formadas aisladas; 3.520.918 registros TSV válidos.
- La selección produjo 960 registros únicos de 573 dominios y 80.000 puntos de código transitorios. El pipeline de runtime limitó después la muestra de esa fuente a 20.000 puntos: 15.000 para entrenamiento y 5.000 para holdout interno de esa obra.
- La adquisición y validación de la fuente griega sí terminó; esto todavía no equivale a aprendizaje neuronal nuevo.

### Turquía — `macocu-tr-en-20`

- MD5 y recuento físico completos verificados: 1.646.739 líneas esperadas; 1.625.378 registros TSV válidos y 1.149 filas mal formadas.
- La muestra de 49.041 filas candidatas no produjo registros elegibles. Rechazos observados: 8.451 por calidad de párrafo, 15.996 por detección de información personal, 13.355 por dirección no aceptada, 10.383 por umbrales de calidad y 856 por dominio inválido.
- El código rechazó la fuente con `SOURCE_TEXT_TOO_SHORT`. No se suavizaron umbrales ni se incorporó texto de esa fuente al entrenamiento.
- El siguiente trabajo turco debe mejorar el muestreo o incorporar una fuente CC0/dominio público adicional con procedencia exacta; no debe rebajar los filtros de PII, alineación, dirección o calidad.

## Correcciones en `main`

- `472790f`: el techo interno del parser MaCoCu pasa de 5.000 a 10.000 para que no trunque el límite proporcional de fuentes ya autorizadas. La regla del 0,1 % no cambia; para Ucrania el límite efectivo es 6.406 y para fuentes de más de 10 millones de filas sigue operando el techo absoluto de 10.000.
- `e9cd1c5`: el informe de adquisición admite `SOURCE_QUARANTINE_LIMIT_EXCEEDED` únicamente para una fuente cuyo tipo exacto autorizado sea `macocu-parallel-sentence-tsv`. El adaptador devuelve ese código solo después de consumir el objeto completo y comparar el MD5 fijado. Errores de formato genéricos, PII, licencia, hash u otros tipos de fuente siguen siendo fatales.
- `d02f304`: se añade una regresión de parser con 5.001 filas mal formadas y límite proporcional 6.406; los registros válidos adyacentes deben mantenerse intactos.
- `6bfa990`: se añaden pruebas de aislamiento de cuarentena: fuente MaCoCu exacta admitida, tipo distinto rechazado, idioma distinto rechazado, duplicados rechazados y una fuente adquirida no puede estar simultáneamente en cuarentena.

## Validación pendiente

El commit `6bfa990` dispara la verificación #1015 y el ciclo de entrenamiento #545 con reconstrucción completa. Este documento no afirma que la nueva ruta ya haya pasado CI ni que el corpus ucraniano se haya aceptado. Para aceptar aprendizaje se requieren deltas reales de parámetros, evaluación independiente pre/post 30/30 sin regresiones, cifrado/restauración de checkpoint y comprobación de ausencia de texto fuente en claro.

## Procedencia técnica

- CLARIN.SI MaCoCu-tr-en 2.0: https://www.clarin.si/repository/xmlui/handle/11356/1816
- CLARIN.SI MaCoCu-el-en 1.0: https://www.clarin.si/repository/xmlui/handle/11356/1856
- CLARIN.SI MaCoCu-uk-en 1.0: https://www.clarin.si/repository/xmlui/handle/11356/1858
- Esquema público de 28 columnas: https://huggingface.co/datasets/MaCoCu/parallel_data
- Cargador posicional oficial: https://huggingface.co/datasets/MaCoCu/parallel_data/blob/main/parallel_data.py
# RUNTIME-30 — ciclo 550: fallo de cuarentena y corrección del validador

Fecha: 2026-12-11  
Repositorio: `Methos48/desarrollo`  
Rama: `main`  
Ejecución: [RUNTIME-30 authorized corpus training #550](https://github.com/Methos48/desarrollo/actions/runs/48836336320)

## Resultado verificado

El ciclo #550 terminó antes de iniciar el entrenamiento. La auditoría de fuentes, compilación, pruebas previas, verificación de OCR/PDF, ciclo de checkpoint cifrado y restauración del caché finalizaron correctamente. La etapa de adquisición validó 159 de 162 fuentes y mantuvo cobertura de las 30 lenguas base. No se ejecutaron SGD ni actualizaciones de parámetros; no se produjo ni se aceptó un checkpoint nuevo. Aprendizaje aceptado: 0/30.

La causa terminal fue `RUNTIME30_SOURCE_FAILURE_REPORT_INVALID` en `train-approved-literature-runtime30.mjs`. El adquisidor ya trataba la muestra insuficiente de la fuente MaCoCu turca como una cuarentena aislada, pero el validador del informe no reconocía ese evento exacto. La validación rechazó así el informe que contenía una cuarentena que el propio adquisidor había generado de forma controlada.

## Evidencia de adquisición

| Fuente | Resultado observado | Decisión |
|---|---:|---|
| `macocu-tr-en-20` | 1.626.527 filas de datos inspeccionadas; 1.625.378 filas TSV válidas; 1.149 filas mal formadas; conteo físico reconciliado con las 1.646.739 entradas oficiales. | Integridad de origen reconciliada, pero 180.216 candidatos muestreados dieron 0 registros elegibles, 0 únicos y 0 puntos tras los filtros. Se rechazó con `SOURCE_TEXT_TOO_SHORT`. |
| `macocu-uk-en-10` | 2.516.245 filas de datos vistas; 2.509.838 válidas; 6.407 mal formadas, una por encima del límite de 6.406. | Rechazada con `SOURCE_QUARANTINE_LIMIT_EXCEEDED`; el límite no se amplió. |
| `macocu-el-en-10` | 48.964 candidatos; 1.012 elegibles; 960 únicos; 80.000 puntos seleccionados en 573 dominios. | Adquirida y validada. |

La causa de rechazo turca se desglosó en 48.865 candidatos por dirección no nativa/traducción automática, 38.095 por calidad, 58.942 por PII/desconocido, 31.141 por calidad de párrafo y 3.173 por dominio inválido. **No se aumentó el presupuesto de muestreo ni se relajó ningún filtro**: el cero de elegibilidad es evidencia de que esta fuente no está aportando texto aceptable, no una razón para bajar los controles.

Las 159 fuentes validadas mantuvieron cobertura de 30/30 lenguas. Los conteos de adquisición no representan ejemplos entrenados ni aprendizaje.

## Corrección aplicada

- Commit del validador: [`0910d4d`](https://github.com/Methos48/desarrollo/commit/0910d4df4b32dd5a5869675cd02cd81957167ef2).
- Commit de regresión: [`cd8d7a1`](https://github.com/Methos48/desarrollo/commit/cd8d7a12f4f35dc545c8909f16eb7b018e7f2793).

El informe ahora admite `SOURCE_TEXT_TOO_SHORT` únicamente cuando coinciden todos estos valores: identificador `macocu-tr-en-20`, tipo `macocu-parallel-sentence-tsv`, idioma base `tr` y el mismo idioma en el evento de fallo. La excepción no se extiende a otras fuentes MaCoCu, ni a `SOURCE_FORMAT_INVALID`, errores de hash, errores de idioma, eventos duplicados o fuentes simultáneamente adquiridas y rechazadas. El tratamiento existente de `SOURCE_QUARANTINE_LIMIT_EXCEEDED` para MaCoCu se conserva sin cambios.

La prueba nueva cubre el caso exacto turco y verifica que esos casos cercanos sigan siendo fatales. No se modificaron la allowlist, los hashes, las licencias, el umbral ucraniano, los filtros de dirección/PII/calidad/dominio ni el límite de muestreo turco.

## Próxima validación

La corrección se somete a las suites de verificación. El commit técnico posterior fija el identificador de la excepción como constante exportada y activa expresamente la siguiente reconstrucción completa de tres motores con presupuesto máximo de 120.000 puntos por lengua, encolada detrás del ciclo ya activo. Ningún resultado se considerará aprendizaje hasta observar deltas numéricos de parámetros y evaluación pre/post independiente en las 30 lenguas: cero regresiones por lengua y al menos una mejora métrica por lengua. Los holdouts no se usan para seleccionar adaptadores ni para entrenar. Los checkpoints se mantienen cifrados y privados; el texto fuente no se publica ni se incorpora a Git.

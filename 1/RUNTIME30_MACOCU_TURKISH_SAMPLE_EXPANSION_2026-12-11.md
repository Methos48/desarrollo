# RUNTIME-30 — muestreo ampliado MaCoCu para turco (2026-12-11)

## Problema medido

En la ejecución #541, `macocu-tr-en-20` completó el stream completo, verificó su MD5 y reconciliación de 1.646.739 líneas; el parser validó 1.625.378 filas intactas y aisló 1.149 filas mal formadas. El selector examinó 49.041 candidatos, pero no encontró ninguna fila que pasara simultáneamente todas las condiciones: PII, dirección original/humana, calidad de párrafo, Bicleaner/Bleualign/Bifixer, texto turco y dominio alineado. El origen fue rechazado como `SOURCE_TEXT_TOO_SHORT`.

Rechazos agregados observados en esa muestra: 8.451 `paragraph-quality`; 15.996 `personal-information-or-unknown`; 13.355 `non-native-or-machine-translation-direction`; 10.383 `quality-threshold`; 856 `source-domain-invalid`. No se modificaron ni se debilitaron estos filtros.

## Cambio

Se añade `resolveRuntime30MaCoCuMaximumCandidateRows` y un presupuesto determinista por idioma:

| Idioma | Candidatos máximos |
|---|---:|
| Turco (`tr`) | 200.000 |
| Griego (`el`) | 50.000 |
| Ucraniano (`uk`) | 50.000 |

Para el fichero turco fijado (1.646.739 filas), esto reduce el stride de 33 a 9 y aumenta la oportunidad de muestreo de aproximadamente 49.000 a 183.000 filas candidatas. La elección continúa siendo determinista mediante hash y desplazamiento fijado por `sourceId` + MD5; el reservoir sigue limitado a 10.000 registros y 20 por dominio. No se examina ni se almacena el texto fuera del flujo transitorio.

El resumen agregado de selección ahora registra `maximumCandidateRows` y `candidateStride`, para que el presupuesto aplicado pueda auditarse en los logs sin guardar contenido.

## Invariantes que no cambian

- MD5 completo del objeto CLARIN antes de aceptar la muestra.
- 28 columnas posicionales; ninguna fila rota se repara, completa, recorta ni realinea.
- PII detectado o desconocido se rechaza.
- Solo se acepta la dirección `first-orig-second-ht`.
- Se mantienen Bicleaner AI ≥ 0,85, Bleualign ≥ 0,70 y la regla Bifixer positiva/finita para resolver duplicados.
- Se mantiene la escritura turca esperada, deduplicación por hash y límite de 20 filas por dominio.
- El presupuesto de muestra final del runtime y la separación entrenamiento/holdout no se amplían por este cambio.

## Pruebas

- `resolveRuntime30MaCoCuMaximumCandidateRows` devuelve 200.000 para turco y 50.000 para griego/ucraniano.
- Los presupuestos quedan acotados por el recuento exacto fijado.
- Idiomas no autorizados y recuentos inferiores al mínimo se rechazan.
- Se valida la presencia de stride y presupuesto en el ledger de selección agregado.

Commit funcional: `d149149407ec1c8daa922e686132c55c5808f722`. Commit de regresiones y activación del ciclo completo: `ecc99c535c074e892956d120f1dab12e898a2c5b`.

El aumento de candidatos es una mejora de oportunidad de adquisición, no aprendizaje confirmado. Solo se contará como fuente adquirida cuando vuelva a pasar todos los filtros y supere la evaluación posterior. Si continúa sin registros elegibles, se conserva el rechazo y se debe buscar otra fuente CC0/dominio público verificada para turco.
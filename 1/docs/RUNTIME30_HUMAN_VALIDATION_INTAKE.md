# RUNTIME-30 — intake de validación humana y escenarios

**Rama:** `main`  
**Área:** `1/`  
**Esquema compatible:** `1.0.0`  
**Cobertura:** 30 idiomas base × 10 dimensiones × 5 escenarios

## Objetivo

Cada caso que pretenda convertirse en evidencia gold debe indicar su idioma, dimensión y escenario exactos. El intake distingue cinco clases: `ordinary`, `negative`, `ambiguous`, `adversarial` y `abstention`. La cobertura informa las 300 celdas idioma-dimensión y las 150 celdas idioma-escenario. Además, el campo scenarioDimensionCoverageMatrix registra el cruce completo de 1.500 celdas (30 idiomas × 10 dimensiones × 5 escenarios), incluso cuando una celda todavía no tiene casos; así, los casos ambiguos de semántica no se confunden con los casos ordinarios de sintaxis.

## Compatibilidad

Los registros anteriores del esquema 1.0.0 que no tengan `scenario` se interpretan como `ordinary`. Los kits nuevos siempre incluyen el escenario explícito. La clave de unión de caso, revisión y adjudicación incluye el escenario; una revisión de un ejemplo ordinario no puede cubrir accidentalmente un caso ambiguo o adversarial.

## Evidencia y no-autocertificación

Cada caso necesita dos revisores independientes, evidencia separada de competencia y variante regional, y un adjudicador distinto. El consenso permanece en estado `review-consensus-awaiting-external-authentication`: este script no verifica identidades, credenciales ni condición de hablante nativo. Por tanto, no otorga certificaciones, no publica gold packages y no convierte ejemplos sintéticos o borradores propios en validación humana real.

## Formato

El campo `scenario` en casos, revisiones y adjudicaciones acepta exactamente:
- `ordinary`: uso ordinario.
- `negative`: contraste negativo o control.
- `ambiguous`: ambigüedad genuina con lecturas alternativas documentadas.
- `adversarial`: perturbación intencional para probar robustez y límites.
- `abstention`: caso que requiere abstenerse ante evidencia insuficiente.

Los revisores deben evaluar el mismo `caseId`, idioma, dimensión y escenario. Las métricas de cobertura no son métricas de precisión lingüística.

## Comprobación

```sh
node --test tests/runtime-30-human-validation-intake.test.mjs
```


## CI

El workflow `.github/workflows/runtime30.yml` ejecuta `tests/runtime-30-human-validation-intake.test.mjs` en el job de adquisición y ledger. La presencia del comando en el workflow no sustituye el resultado: la aceptación requiere que el run correspondiente termine con éxito.


## Matriz cruzada de auditoría

El kit y el informe incluyen `scenarioDimensionCoverageMatrix`. Cada fila identifica exactamente idioma, dimensión y escenario, con conteos de casos, consenso, revisiones pendientes y discrepancias. La matriz tiene 1.500 filas fijas. Su presencia solo demuestra trazabilidad y cobertura del proceso; no demuestra que existan 1.500 conjuntos gold ni que el sistema tenga precisión en esos cruces.

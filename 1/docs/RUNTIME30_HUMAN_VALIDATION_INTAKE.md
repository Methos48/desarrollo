# RUNTIME-30 — intake de validación humana y escenarios

**Rama:** `main`  
**Área:** `1/`  
**Esquema compatible:** `1.0.0`  
**Cobertura:** 30 idiomas base, 97 tags exactos (67 variantes) × 10 dimensiones × 5 escenarios

## Objetivo

Cada caso que pretenda convertirse en evidencia gold debe indicar su idioma, dimensión y escenario exactos. El intake distingue cinco clases: `ordinary`, `negative`, `ambiguous`, `adversarial` y `abstention`. El catálogo conserva 30 idiomas base y 67 variantes explícitas, para 97 tags exactos. La cobertura informa 970 celdas tag-dimensión, 485 celdas tag-escenario y 4.850 celdas en scenarioDimensionCoverageMatrix (97 tags × 10 dimensiones × 5 escenarios). Cada variante se audita separada de su idioma base y de sus variantes hermanas; por ejemplo, pt-BR no completa la cobertura de pt-PT.

## Compatibilidad

Los registros anteriores del esquema 1.0.0 que no tengan `scenario` se interpretan como `ordinary`. Los kits nuevos siempre incluyen el escenario explícito. La clave de unión de caso, revisión y adjudicación incluye el escenario; una revisión de un ejemplo ordinario no puede cubrir accidentalmente un caso ambiguo o adversarial.

## Evidencia y no-autocertificación

Cada caso necesita dos revisores independientes, evidencia separada de competencia y variante regional, y un adjudicador distinto. Para un tag regional, el adjudicador también debe aportar evidencia de experiencia en la variante exacta; una credencial del idioma base no cubre automáticamente pt-BR, pt-PT ni otra variante hermana. Los registros legacy de tags base siguen siendo compatibles. El consenso permanece en estado `review-consensus-awaiting-external-authentication`: este script no verifica identidades, credenciales ni condición de hablante nativo. Por tanto, no otorga certificaciones, no publica gold packages y no convierte ejemplos sintéticos o borradores propios en validación humana real.

## Formato

El campo `scenario` en casos, revisiones y adjudicaciones acepta exactamente:
- `ordinary`: uso ordinario.
- `negative`: contraste negativo o control.
- `ambiguous`: ambigüedad genuina con lecturas alternativas documentadas.
- `adversarial`: perturbación intencional para probar robustez y límites.
- `abstention`: caso que requiere abstenerse ante evidencia insuficiente.

Los revisores deben evaluar el mismo `caseId`, idioma, dimensión y escenario. La adjudicación regional debe aportar `variantExpertiseEvidenceReference` para el tag exacto. Las métricas de cobertura no son métricas de precisión lingüística.

## Comprobación

```sh
node --test tests/runtime-30-human-validation-intake.test.mjs
```


## CI

El workflow `.github/workflows/runtime30.yml` ejecuta `tests/runtime-30-human-validation-intake.test.mjs` en el job de adquisición y ledger. La presencia del comando en el workflow no sustituye el resultado: la aceptación requiere que el run correspondiente termine con éxito.


## Matriz cruzada de auditoría

El kit y el informe incluyen `scenarioDimensionCoverageMatrix`. Cada fila identifica exactamente idioma, dimensión y escenario, con conteos de casos, consenso, revisiones pendientes y discrepancias. La matriz tiene 4.850 filas fijas. Su presencia solo demuestra trazabilidad y cobertura del proceso; no demuestra que existan 1.500 conjuntos gold ni que el sistema tenga precisión en esos cruces.


## Alcance regional exacto

El intake importa el catálogo del runtime en vez de mantener una segunda lista manual de variantes. Acepta solo los 97 tags que declara el catálogo actual (30 bases + 67 variantes), informa `languageCount` y `tagCount` por separado y genera sus matrices con filas vacías para las combinaciones aún no evaluadas. Registrar un tag no implica que haya corpus autorizado, entrenamiento regional ni validación humana de ese tag.


## Rendimiento de las matrices

La generación del kit y del informe agrega los casos en una sola pasada por dimensión, escenario y cruce exacto de tag. Después materializa las 970, 485 y 4.850 filas mediante búsquedas en mapas, sin volver a filtrar todo el conjunto por cada celda. El coste de agregación es lineal respecto al número de casos y la salida mantiene el orden y los denominadores fijos del esquema 1.0.0. Las pruebas cubren todos los estados de revisión y mantienen separados los locales regionales.

# RUNTIME-30 — migración de checkpoint especialista 1.10.0 (2026-12-11)

## Motivo del cambio

La extracción especialista incorporó relaciones de familias de formas por prefijo/sufijo. Un checkpoint 1.9.0 no contiene estas nuevas características, aun cuando sus fuentes y hashes de origen sigan siendo idénticos. Reutilizarlo por coincidencia del ledger habría omitido el aprendizaje de la nueva extracción.

## Política aplicada

- El artefacto actual se identifica como `runtime30-specialist-corpus-pretraining/1.10.0`.
- Los checkpoints 1.9.0 y anteriores aceptados siguen pudiéndose cargar como entradas históricas, pero no se reutilizan como resultado actualizado.
- El comparador de `train-approved-literature-runtime30.mjs` detecta que el esquema anterior es distinto y ejecuta una reconstrucción completa del perfil especialista con la partición de entrenamiento autorizada actual.
- La reconstrucción del especialista no debe contaminar el holdout de obras completas, el cual permanece excluido de entrenamiento y selección.
- Los checkpoints estadístico y neuronal conservan sus propias reglas de compatibilidad; este cambio de esquema por sí solo no declara que deban reentrenarse.

## Prueba de migración

La prueba de ciclo de entrenamiento ahora presenta intencionadamente un bundle con especialista 1.9.0 y ledger sin cambios. Se exige que el bundle de entrada permanezca intacto, que la salida sea 1.10.0 y que el evento informe `full-corpus-rebuild-after-specialist-schema-change`. También se mantiene la prueba de que un checkpoint legado se acepta como entrada en lugar de bloquear toda la recuperación.

## Alcance y límites

Este cambio fuerza la creación del nuevo perfil morfológico provisional en el checkpoint; no prueba exactitud gramatical, no convierte las señales autosupervisadas en Gold y no valida el análisis lingüístico con jueces humanos. La aceptación del modelo depende de las pruebas y evaluaciones independientes posteriores.

Se usan únicamente las fuentes ya contenidas en la allowlist aprobada CC0 1.0/dominio público. No se añade contenido, código ni pesos de modelos externos.

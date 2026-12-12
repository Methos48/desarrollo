# RUNTIME-30 — baseline neuronal de cero épocas antes de SGD

Fecha: 2026-12-12  
Área: `1/` — RUNTIME-30  
Estado: corrección implementada en `main`; aceptación lingüística pendiente de una nueva ejecución completa.

## Incidente observado

El job de entrenamiento asociado a la reconstrucción limpia de 161 fuentes terminó con `PREPOST_QUALITY_GATE_FAILED`. El registro del runner confirmó:

- 159 fuentes adquiridas y validadas en esa ejecución; 129 asignadas a entrenamiento y 30 obras completas reservadas como holdout.
- Cobertura de holdout independiente: 30/30 idiomas; solapamiento entre las fuentes de entrenamiento y evaluación: 0.
- El checkpoint antiguo se invalidó por 10 versiones de fuente obsoletas/no compatibles; no se reutilizaron esos pesos ni se conservaron como baseline.
- El entrenador creó el baseline neuronal solo después de completar la primera época. La selección interna eligió esa misma primera época (`selectedEpoch: 1`).
- La comparación de liberación usó entonces el mismo checkpoint como estado anterior y posterior: NLL y Top-1 tuvieron delta 0 en los 30 idiomas. El gate rechazó correctamente el candidato; no se promovió ni persistió como aprendizaje aceptado.
- El especialista completó su preentrenamiento distribucional en nueve capas y 30 idiomas, pero la evaluación no dispone todavía de una matriz de casos ordinarios, ambiguos y adversariales con referencias comparables; su exactitud se mantiene como no medida/inconclusa.

## Corrección

### Baseline neuronal honesto

`src/runtime30-neural-engine.ts` admite ahora `initializationOnly: true` junto con exactamente cero épocas. Genera un checkpoint efímero con:

- el vocabulario derivado exclusivamente de la partición autorizada de entrenamiento;
- pesos deterministas inicializados por semilla, sin ejecutar SGD;
- 0 épocas y 0 ejemplos aprendidos;
- ledger de cambios de parámetros con cero cambios, validado explícitamente;
- los identificadores de las fuentes de entrenamiento, sin incorporar fuentes de holdout.

El checkpoint no es un modelo entrenado ni un candidato promocionable. La validación de checkpoint solo acepta el estado de cero épocas cuando tiene el marcador `training.initializedOnly`, contadores cero y un ledger de parámetros sin cambios. El flujo normal sigue exigiendo al menos una época y ejemplos positivos.

### Orden de entrenamiento y evaluación

En `scripts/train-approved-literature-runtime30.mjs`:

1. Se construye el estado de inicialización cero con documentos train-only.
2. La primera época de SGD se entrena desde ese estado mediante el modo de replay exacto de todos los parámetros; los ejemplos únicos se contabilizan una sola vez.
3. Las épocas posteriores se seleccionan con el holdout interno de la misma fuente, sin usar el holdout de obra completa para seleccionar.
4. El baseline cero y el candidato final se evalúan en exactamente las mismas obras completas independientes, sobre la intersección de vocabulario de salida. El holdout sigue separado de todas las fuentes de entrenamiento.
5. El ledger de deltas neuronales compara los tensores inicializados con los tensores entrenados, en vez de depender de un snapshot de optimizador no comparable.

El tipo de baseline emitido pasa a ser `same-cycle-untrained-initialization`; se elimina la etiqueta incorrecta `same-cycle-first-epoch` para este caso.

## Controles que permanecen intactos

- No se relajan ni cambian las licencias, la allowlist, las comprobaciones de privacidad ni la cuarentena de LibriVox Indonesia.
- No se introduce ningún holdout en gradientes, vocabulario de entrenamiento, selección de época ni inicialización.
- No se acepta un idioma por el mero hecho de que cambien sus parámetros: el gate independiente por idioma sigue exigiendo mejora estricta en al menos una métrica, sin regresión en ninguna de las cuatro métricas comparables.
- No se altera el estado del motor especialista ni se etiqueta su preentrenamiento como comprensión validada.
- La promoción y persistencia cifrada siguen ocurriendo solo después de superar los gates de calidad y la verificación round-trip.

## Pruebas añadidas/actualizadas

- `tests/runtime30-neural-engine.test.mjs`: valida el estado de cero épocas, el conteo de cero ejemplos antes de SGD, el primer conteo correcto tras el entrenamiento, los cambios numéricos de parámetros y la evaluación antes/después sobre 30 fuentes disjuntas.
- `tests/train-approved-literature-runtime30.test.mjs`: valida que el ciclo de reconstrucción capture el baseline antes de SGD y entregue una comparación neural completa de 30 idiomas.
- `tests/train-encrypted-approved-literature-runtime30.test.mjs`: valida la propagación del identificador de baseline actualizado.
- El build y las suites de CI aún deben confirmar estos cambios en la ejecución posterior a los commits.

## Resultado de aprendizaje

Hasta que el siguiente ciclo complete la evaluación independiente, el número de idiomas con aprendizaje nuevo aceptado sigue siendo **0/30**. Esta corrección elimina una comparación degenerada; no demuestra por sí sola una mejora lingüística ni garantiza que los 30 idiomas superen el gate. El próximo resultado debe informar, para cada idioma, sus valores antes/después de NLL y Top-1, deltas de parámetros, regresiones y decisión de aceptación.

## Trazabilidad

Cambios de implementación y pruebas en `main`:
- `src/runtime30-neural-engine.ts`
- `scripts/train-approved-literature-runtime30.mjs`
- `tests/runtime30-neural-engine.test.mjs`
- `tests/train-approved-literature-runtime30.test.mjs`
- `tests/train-encrypted-approved-literature-runtime30.test.mjs`

# RUNTIME-30 — corrección de propagación del aprendizaje neuronal

**Fecha:** 11-12-2026  
**Commit de origen:** `bf8cf79ebdf62fb7e941aeca1093e62084ef16e0`  
**Ejecución que reveló el defecto:** [48732151381](https://github.com/Methos48/desarrollo/actions/runs/48732151381)

## Diagnóstico probado

La adquisición terminó con 156 fuentes autorizadas validadas. El particionador reservó 30 obras completas como holdout independiente y dejó 126 obras para entrenamiento; el registro indicó cero fugas entre ambos conjuntos.

El motor neuronal completó un replay de adaptadores sobre los 30 idiomas. La selección interna retuvo adaptadores de 10 idiomas y revirtió los otros 20: 517.999 ejemplos quedaron asociados a actualizaciones retenidas y 1.012.293 a actualizaciones revertidas. La evaluación de selección fue interna, sobre obras de entrenamiento, y no sustituye al holdout independiente.

La ejecución falló después, con `ENGINE_UPDATE_COUNT_MISSING`, porque el informe detallado contenía `neuralTrainingExamplesRetainedThisCycle`, `neuralTrainingExamplesRolledBackThisCycle`, `neuralTrainingExamplesUnchangedThisCycle` y `neuralAdapterRollbackSummary`, pero la salida de `trainApprovedLiteratureRuntime30` no los copiaba a su objeto de resultado. El envoltorio cifrado tampoco propagaba esos campos. El ciclo privado recibía así un contador retenido ausente y recurría al contador de ejemplos de fuentes nuevas, que era cero en un replay de fuentes ya representadas.

Esto fue un defecto de contrato de datos entre capas, no una prueba de que se hubiera retenido cero aprendizaje. Aun así, el gate actuó correctamente al negarse a aceptar el ciclo con un contador incompleto.

## Corrección

- Propagar los contadores procesados, de fuentes nuevas, replay, retenidos, revertidos y sin cambio desde el informe hasta la salida de entrenamiento.
- Propagar también el resumen completo de selección de adaptadores a través del envoltorio cifrado.
- Añadir regresiones para comprobar la conservación de estos campos en la salida base y cifrada.
- Mantener intactos los gates de aprendizaje nuevo, holdout independiente y no regresión. No se cambia ningún umbral ni se acepta automáticamente el checkpoint.

## Siguiente control obligatorio

La siguiente ejecución debe atravesar el gate de aprendizaje con los contadores retenidos y después completar la comparación pre/post de los 30 holdouts independientes para los motores estadístico y neuronal. Solo si todos los idiomas cumplen el control de no regresión podrá persistirse y aceptarse el nuevo checkpoint cifrado. Si falla una métrica, el checkpoint anterior debe conservarse.

## Alcance y privacidad

No se añadieron fuentes. Continúa usándose únicamente la allowlist exacta de 156 obras CC0/dominio público aprobadas. El holdout completo permanece separado y no se incorporan textos claros ni checkpoints sin cifrar al repositorio o a artefactos públicos.

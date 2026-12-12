# RUNTIME-30 — política de baseline independiente para la primera reconstrucción

Fecha: 2026-12-11  
Código de política: `runtime30-same-cycle-bootstrap-holdout/1`

## Por qué existe esta política

El checkpoint privado previo incluía nueve versiones de fuentes que ya no pertenecían al conjunto de entrenamiento actual. El motor invalida correctamente esas versiones y también excluye sus pesos del baseline de evaluación: no se presume que un checkpoint antiguo haya respetado los filtros de privacidad, calidad y derechos vigentes. En ausencia de un checkpoint compatible, la reconstrucción no disponía de comparación pre/post en las 30 lenguas.

La solución no elimina la puerta de calidad ni restaura datos obsoletos. Para permitir que una primera reconstrucción produzca una comparación verificable, crea dos estados de referencia dentro del mismo ciclo de entrenamiento, construidos exclusivamente a partir de la partición autorizada de entrenamiento.

## Baseline estadístico

- Constante: `RUNTIME30_BOOTSTRAP_STATISTICAL_BASELINE_FRACTION = 0.5`.
- Para cada segmento de entrenamiento ya separado de su obra y holdout, el baseline utiliza el prefijo del 50% de sus puntos de código Unicode.
- El perfil candidato usa el 100% de los segmentos de entrenamiento autorizados.
- Ambos perfiles incluyen las 30 lenguas y se evalúan sobre las mismas 30 obras completas reservadas.
- El baseline no accede a los segmentos internos reservados para seleccionar la época ni a los holdouts de obra completa.

Esto mide el efecto de incorporar la segunda mitad de los segmentos de entrenamiento; **no representa el rendimiento de una versión previamente desplegada**.

## Baseline neuronal

- Constante: `RUNTIME30_BOOTSTRAP_NEURAL_BASELINE_EPOCHS = 1`.
- El baseline es una instantánea inmutable del checkpoint inmediatamente después de la primera época.
- La selección interna de época continúa desde una copia de ese estado y el candidato final es el mejor estado seleccionado con el holdout interno de la misma fuente.
- El holdout interno solo selecciona épocas; no es la evaluación de liberación.
- El baseline de primera época y el candidato final se puntúan sobre la misma muestra de 30 obras completas, disjunta de todas las fuentes de entrenamiento, usando la intersección de vocabulario para que NLL y Top-1 sean comparables.

La primera época forma parte de la trayectoria de entrenamiento del candidato. La comparación es por tanto **estado de una época frente al estado posterior seleccionado**, no una comparación entre una red nueva y un modelo publicado anteriormente.

## Puertas que no cambian

La aceptación continúa exigiendo:
1. Comparación estadística y neuronal comparable para las 30 lenguas.
2. Cero regresiones por idioma para Top-1 y Top-3 estadístico, NLL neuronal y Top-1 neuronal de siguiente punto de código.
3. Al menos una mejora estricta en una métrica para cada lengua.
4. Deltas numéricos reales en los tres motores y ledger completo de 30 lenguas.
5. Persistencia cifrada y verificación round-trip del checkpoint, sin texto plano en el repositorio ni artefactos públicos.

Una comparación intra-ciclo que no supere la puerta se rechaza igual que cualquier otra. Un baseline parcial no permite relajar umbrales ni compensar una regresión de un idioma con una mejora de otro. El especialista sigue informado por sus deltas de parámetros y cobertura de capas; no se reclama una exactitud lingüística especializada sin evaluación independiente con casos revisados.

## Trazabilidad

- `1/scripts/train-approved-literature-runtime30.mjs`: prefijo Unicode, construcción del perfil estadístico de referencia, instantánea neuronal de primera época y campos `baselineKind`.
- `1/scripts/run-runtime30-private-training-cycle.mjs`: registro explícito del tipo de baseline en la puerta de aceptación.
- `1/scripts/train-encrypted-approved-literature-runtime30.mjs`: conserva el tipo de baseline al devolver el resultado cifrado.
- `1/tests/train-approved-literature-runtime30.test.mjs`: verifica el muestreo Unicode por puntos de código y los parámetros fijados.
- `1/tests/train-encrypted-approved-literature-runtime30.test.mjs`: verifica que el tipo de baseline no se pierde en el wrapper cifrado.

La próxima comparación debe publicar en el informe el campo `baselineKind` como `same-cycle-half-training-text` y `same-cycle-first-epoch` cuando se utilice este bootstrap. Solo después de una aceptación se dispone de un checkpoint candidato que pueda servir de baseline histórico compatible para ciclos posteriores.

## Enmienda posterior — 2026-12-12: baseline neuronal de cero épocas

La implementación de `same-cycle-first-epoch` descrita arriba quedó **obsoleta**: cuando el selector retenía la primera época, el baseline y el candidato podían ser el mismo checkpoint y producir deltas cero aunque se hubiese ejecutado SGD. El job del 2026-12-12 mostró exactamente ese caso en 30/30 idiomas; el gate lo rechazó y no promovió el candidato.

La política vigente para una reconstrucción sin checkpoint histórico compatible es `same-cycle-untrained-initialization`: un checkpoint efímero de cero épocas y cero ejemplos aprendidos, inicializado de forma determinista solo con el vocabulario y la partición train-only. El candidato ejecuta SGD desde ese estado. Ambos se comparan después sobre las mismas obras completas independientes y el mismo inventario de salida compartido. El baseline se conserva solo para evaluación, nunca como checkpoint entrenado o promocionable.

La corrección y sus pruebas están descritas en `docs/RUNTIME30_ZERO_STEP_NEURAL_BASELINE_FIX_2026-12-12.md`. Las puertas de calidad, el holdout independiente y las exigencias de no regresión no se reducen.

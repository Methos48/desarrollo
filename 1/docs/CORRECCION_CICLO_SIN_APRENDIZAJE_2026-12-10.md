# RUNTIME-30 — Corrección del ciclo sin aprendizaje nuevo

**Fecha:** 2026-12-10  
**Repositorio:** `Methos48/desarrollo`  
**Rama:** `main`  
**Alcance:** exclusivamente el motor RUNTIME-30 de `1/`.

## Evidencia de partida

La auditoría del 2026-12-08 (`AUDITORIA_ENTRENAMIENTO_RUNTIME30_2026-12-08.md`) registró una ejecución que adquirió y validó 141 obras en 30 idiomas, pero entrenó 0 obras y reutilizó sin cambios los tres checkpoints. Por tanto, el estado `success` de Actions no demostraba aprendizaje nuevo.

Al iniciar esta corrección, la ejecución Actions **48512869862** (commit `13fc24dcd843b3023877aed11c0fef089a71ff1c`) estaba en curso: auditoría de allowlist y build habían terminado correctamente; las pruebas de motores seguían ejecutándose y la adquisición/entrenamiento aún no había comenzado. No se atribuyen resultados finales a esa ejecución.

## Corrección implementada

- Se añade `assertRuntime30NewLearningApplied` al ciclo privado.
- El workflow exige `RUNTIME30_REQUIRE_NEW_LEARNING=true`.
- El ciclo falla explícitamente con `NO_NEW_LEARNING_APPLIED` si se limita a reutilizar checkpoints o no informa obras nuevas y contadores positivos.
- Si un motor se marca como entrenado, debe aportar un contador positivo propio; de lo contrario falla con `ENGINE_UPDATE_COUNT_MISSING`.
- Se añade regresión automatizada para ciclo válido, no-op, motor marcado sin actualizaciones y ausencia de obras nuevas.
- Se mantiene la comparación pre/post de los 30 idiomas y el cifrado autenticado de checkpoints. Ningún checkpoint candidato reemplaza al anterior si falla la puerta de calidad.
- La ejecución de recuperación se solicita mediante el marcador de commit `RUNTIME30-FULL-RETRAIN`, que activa el reentrenamiento completo ya soportado por el workflow para los tres motores.

## Criterios para declarar aprendizaje

Un ciclo solo podrá superar la nueva puerta si informa:
1. `trainingExecuted=true`.
2. Al menos una obra/version nueva entrenada.
3. Al menos un contador de actualización positivo y coherente con el motor ejecutado.
4. Para el reentrenamiento completo solicitado, los motores estadístico, neuronal y especialista ejecutados.
5. Evaluación pre/post comparable en los 30 idiomas sin regresiones según las métricas configuradas.
6. Checkpoint cifrado, integridad y round-trip verificados.

## Estado y métricas

| Indicador | Evidencia disponible al documentar |
|---|---:|
| Idiomas base del objetivo | 30 |
| Obras entrenadas en el ciclo auditado del 8/12 | 0 |
| Motores reentrenados en ese ciclo | 0 de 3 |
| Ejecución actual al iniciar esta corrección | En curso; sin resultado final |
| Pruebas de la nueva puerta | Pendientes de CI |
| Reentrenamiento completo posterior | Pendiente de CI |
| Mejora lingüística antes/después | No declarada todavía |

**Progreso porcentual:** no se asigna un porcentaje global; no existe aún evidencia posterior suficiente para calcular una mejora de capacidad lingüística. La cobertura de pruebas y el número de idiomas no se contabilizan como aprendizaje.

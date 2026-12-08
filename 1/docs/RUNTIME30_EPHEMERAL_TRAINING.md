# RUNTIME-30: entrenamiento efímero cifrado sin secretos del repositorio

Fecha de implementación: 2026-12-08.

## Objetivo

Evitar que la ausencia de secretos de persistencia remota bloquee la adquisición y el entrenamiento autorizado de RUNTIME-30. Esta ruta no modifica la allowlist ni amplía los permisos de corpus.

## Ejecución

El workflow `.github/workflows/runtime30-authorized-training.yml` ejecuta, en orden:

1. Auditoría de la allowlist canónica de corpus CC0 1.0 / dominio público verificable.
2. Compilación TypeScript.
3. Regresiones de los motores estadístico, neuronal, especialista, integración y checkpoint.
4. Verificación de herramientas PDF/OCR requeridas.
5. Prueba del ciclo efímero.
6. Adquisición de fuentes autorizadas, entrenamiento y verificación de consumo runtime para los 30 idiomas base.
7. Verificación de que el entrenamiento no dejó cambios en el árbol del repositorio.

## Protección de datos y checkpoints

`run-runtime30-ephemeral-training-cycle.mjs` crea una clave aleatoria de 32 bytes por ejecución. El entrypoint existente cifra los artefactos de entrenamiento con AES-256-GCM. Los archivos cifrados y el staging se mantienen fuera del repositorio y se eliminan al terminar; la clave se sobrescribe en memoria antes de eliminar el directorio. No se suben artefactos ni se escriben checkpoints en repositorios públicos.

La ruta es deliberadamente **sin reanudación**: al no existir persistencia remota configurada, cada ejecución comienza desde cero. No se declara que los pesos/checkpoints se hayan conservado entre ejecuciones. La clave efímera no puede recuperar ejecuciones anteriores.

## Qué demuestra y qué no

Un workflow exitoso acredita que la adquisición y el entrenamiento descritos en el informe se ejecutaron con las fuentes permitidas, y que los motores reportaron las verificaciones de runtime correspondientes. No demuestra comprensión lingüística abierta, competencia equivalente a un hablante, cobertura profunda de las 97 variantes, ni aceptación independiente. Las métricas internas de holdout de la misma obra no son una evaluación gold independiente.

La retención de checkpoints cifrados y la reanudación entre ejecuciones siguen pendientes hasta disponer de un almacén privado verificable y credenciales configuradas fuera del repositorio. Esta limitación no bloquea la ruta efímera de adquisición y entrenamiento.

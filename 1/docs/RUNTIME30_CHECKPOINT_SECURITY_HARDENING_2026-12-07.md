# RUNTIME-30 — endurecimiento del transporte de checkpoints privados

Fecha: 2026-12-07

## Cambio implementado

El comando de subida de checkpoints ahora valida el archivo de entrada antes de leerlo o iniciar cualquier petición de red:

- Rechaza rutas ubicadas dentro del repositorio.
- Rechaza archivos simbólicos y objetos que no sean archivos regulares.
- Resuelve la ruta real y vuelve a comprobar que no termine dentro del repositorio.
- En sistemas POSIX, exige permisos de propietario únicamente (equivalente a `0600`); Windows queda exento de esa comprobación de bits POSIX.
- Solo después de superar las validaciones lee el texto y lo cifra con el flujo AES-256-GCM ya existente.

La suite añade regresiones para la ruta interna y los permisos demasiado abiertos. Los fixtures existentes usan directorios temporales externos y archivos privados.

## Límites y estado de verificación

Este cambio no crea credenciales, no configura un proveedor remoto y no demuestra un ciclo pull/push real. El endpoint, token y clave siguen siendo secretos operativos que deben configurarse fuera del repositorio. No se deben guardar checkpoints, corpus, texto de manuscritos ni claves en Git.

El código y las pruebas se han actualizado directamente en `Methos48/desarrollo`, rama `main`. **La ejecución de typecheck/build/tests queda pendiente**: la edición vía GitHub no ejecuta Node.js ni sustituye una ejecución de la suite. No declarar esta modificación validada en runtime hasta que el workflow o un entorno local ejecute al menos `node --test tests/runtime30-private-checkpoint-store.test.mjs` y el conjunto de pruebas del proyecto.

## Snapshot defensivo del checkpoint en el motor de inferencia — 2026-12-07

El constructor de `Runtime30NeuralEngine` valida y crea ahora una copia profunda de las estructuras mutables del checkpoint antes de conservarlo. Las matrices de embeddings, pesos, sesgos, vocabulario, etiquetas, procedencia y el ledger de entrenamiento quedan separados del objeto entregado por el llamador y congelados en la copia interna.

La prueba `snapshots and freezes caller-owned checkpoint arrays before neural inference` modifica deliberadamente el checkpoint original después de construir el motor y comprueba que las predicciones, la procedencia y la etiqueta usadas por la inferencia no cambian. El motor tampoco congela ni modifica el objeto que pertenece al llamador.

Este endurecimiento protege la integridad en memoria tras la validación inicial; no sustituye el cifrado autenticado, la auditoría de allowlist ni la persistencia privada. La validación CI del commit que contiene este cambio debe quedar registrada antes de considerar cerrada esta mejora.

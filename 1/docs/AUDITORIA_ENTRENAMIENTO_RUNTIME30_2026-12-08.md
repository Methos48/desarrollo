# RUNTIME-30 — Auditoría de ejecución y retrenamiento

**Fecha:** 2026-12-08  
**Rama:** `main`  
**Ejecución anterior revisada:** [48103464899](https://github.com/Methos48/desarrollo/actions/runs/48103464899)  
**Ejecución de retrenamiento forzado:** [48105628127](https://github.com/Methos48/desarrollo/actions/runs/48105628127)

## Resultado de la ejecución 48103464899

GitHub Actions terminó con éxito: auditoría del registro, build, pruebas de motores, OCR indonesio, ciclo de checkpoints cifrados, adquisición/validación y persistencia cifrada completados.

Pero el resumen de entrenamiento del propio proceso informa:

- Fuentes autorizadas: 141.
- Obras adquiridas y validadas: 141.
- Idiomas: 30.
- Puntos de código muestreados: 599.154.
- Registros estadísticos: 1.692.
- Ejemplos del checkpoint neuronal existente: 78.311.
- Documentos de corpus especialista: 1.692.
- **Obras entrenadas en ese ciclo: 0.**
- **Entrenamiento ejecutado en ese ciclo:** estadístico `false`, neuronal `false`, especialista `false`.
- Los tres motores reutilizaron checkpoints sin cambios de fuente; el diagnóstico neuronal de holdout no equivale a reentrenamiento.
- Validación independiente Gold: `false`.
- Checkpoints: 7 artefactos cifrados; round-trip verificado. El destino remoto devolvió HTTP 401, por lo que se usó el cache cifrado de GitHub Actions como fallback.

**Conclusión:** esa ejecución demuestra adquisición y validación de las 141 fuentes, build/tests y persistencia de checkpoints cifrados. No demuestra que se haya entrenado de nuevo ningún motor ni que exista comprensión lingüística independiente validada.

## Corrección aplicada al ciclo siguiente

El commit `5c7d6995d9f04c8427955e7bd4d438af39c33e40` amplió el presupuesto neuronal inicial de 80.000 a 300.000 puntos de código, el holdout de 20.000 a 60.000, e introdujo una opción explícita para invalidar el checkpoint neuronal y reconstruirlo con todas las versiones de fuentes aprobadas.

Ejecución 48105628127, iniciada por ese cambio:
- Auditoría de fuentes: correcta.
- Build: correcto.
- Pruebas de motores e integración: correctas.
- En el último sondeo de esta auditoría, el job seguía `in_progress`; los pasos OCR, entrenamiento y persistencia todavía no habían empezado. No hay resumen final disponible.

## Bloqueos que deben resolverse

1. Esperar el final de la ejecución 48105628127 y verificar en el resumen que `engineTrainingExecuted.neural` sea `true`, que se hayan agregado ejemplos nuevos y que el checkpoint cifrado pase el round-trip.
2. Resolver la autenticación HTTP 401 del almacenamiento remoto de checkpoints. Mientras tanto, el cache cifrado de Actions es el fallback, pero no debe confundirse con almacenamiento remoto persistente de largo plazo.
3. Crear y ejecutar una evaluación independiente Gold por idioma y dimensión. Los holdouts internos sirven para diagnóstico, no sustituyen la evaluación independiente.
4. Aumentar fuentes de idiomas débiles únicamente tras aprobación individual de derechos; la cantidad de URLs o tamaño de un corpus no es prueba de autorización.

## Criterio de aceptación de un ciclo real de entrenamiento

Un ciclo se cuenta como entrenamiento real solo si el resumen y los artefactos verificables demuestran:
- motor entrenado de nuevo, no solo checkpoint reutilizado;
- fuentes y versiones exactas utilizadas;
- número de ejemplos/registros nuevos y presupuesto consumido;
- métricas de entrenamiento y holdout, separadas por idioma;
- checkpoint cifrado y round-trip correcto;
- evaluación independiente reportada por separado.

No se atribuye comprensión semántica a una pérdida neuronal menor o a la cobertura de 30 idiomas por sí solas.

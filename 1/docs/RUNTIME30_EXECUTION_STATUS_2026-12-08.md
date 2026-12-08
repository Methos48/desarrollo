# RUNTIME-30 — estado verificable de ejecución (2026-12-08)

## Alcance y revisión

- Repositorio: `Methos48/desarrollo`.
- Rama: `main`.
- Carpeta de implementación: `1/`.
- HEAD revisado al redactar este informe: `f49db2b42975c1fa501e90f3f09fac3e56514faa`.
- No se añadieron fuentes a la allowlist ni se copiaron textos de corpus, perfiles, pesos o checkpoints al repositorio.

## Adquisición autorizada: inventario, no descarga

Registro canónico: `1/data/external-corpus/authorized-literature-sources-v1.json`.

- 141 entradas en la allowlist cerrada: 102 archivos de obras MCM, 31 archivos Common Voice sentence-collector, 7 obras Project Gutenberg y 1 escaneo de dominio público indonesio.
- Los 30 idiomas base están representados (30/30).
- Distribución de entradas por idioma base: en 15, zh 9, es 8, fr 7, de 7, ru 4, ja 6, pt 8, it 5, ar 4, ko 5, nl 4, hi 4, bn 4, ur 4, tr 2, pl 4, sv 3, fa 4, id 2, vi 4, el 2, he 4, uk 4, ro 2, cs 3, th 4, da 2, no 3, ta 4.
- El catálogo contiene 97 etiquetas: 30 idiomas base y 67 variantes. Hay fuente exacta autorizada para 47/97 etiquetas (18/67 variantes). Las otras 50 etiquetas no tienen fuente exacta en la allowlist actual.
- Una entrada permitida no equivale a descarga, validación del contenido adquirido ni entrenamiento completado. No se debe rellenar una variante regional con datos del idioma base y etiquetarla como cobertura exacta.

## Implementación de entrenamiento inspeccionada

El pipeline existente en `1/scripts/` incluye:
- adquisición con validación de identidad, licencia, procedencia e integridad de cada fuente;
- perfil estadístico de n-gramas de caracteres Unicode;
- modelo neuronal propio de predicción del siguiente punto de código;
- preentrenamiento autosupervisado de perfiles lingüísticos especializados en nueve capas: morfología, sintaxis, relaciones gramaticales, semántica, relaciones semánticas, pragmática, pragmática cultural, modismos y ambigüedad;
- evaluación automática con reserva interna y comprobación de consumo de los perfiles por el runtime;
- empaquetado y persistencia privada de checkpoints cifrados AES-256-GCM, con verificación de recuperación.

Estas capacidades describen la implementación del pipeline. No equivalen por sí solas a una ejecución de entrenamiento, comprensión lingüística validada ni evaluación independiente por hablantes.

## Integración y CI

- La ejecución de verificación RUNTIME-30 #91 terminó correctamente en el commit `05a1904caa6cc932e4854edc77bf71ce2c40c807`.
- Esa ejecución verificó el flujo automatizado de motores, política de corpus, cobertura de locales y ledger de evaluación.
- No se ha confirmado una ejecución de CI para el HEAD de este informe después de las últimas operaciones de repositorio.
- El workflow de entrenamiento privado `.github/workflows/runtime30-authorized-training.yml` permanece como flujo manual `workflow_dispatch`; no se encontró una ejecución nueva de ese workflow asociada a esta revisión.

## Entrenamiento real y bloqueo operativo

**Estado: no acreditado en esta revisión.** No hay una ejecución nueva confirmada que demuestre adquisición, entrenamiento estadístico/neural/especialista, persistencia privada y recuperación de checkpoints.

El workflow privado requiere estos secretos configurados en GitHub Actions:
- `RUNTIME30_CHECKPOINT_STORE_URL`
- `RUNTIME30_CHECKPOINT_STORE_TOKEN`
- `RUNTIME30_CHECKPOINT_ENCRYPTION_KEY`

La conexión GitHub disponible para esta sesión permite inspeccionar y editar archivos, pero no ofrece la acción de iniciar `workflow_dispatch`. Por tanto, no se debe afirmar que el entrenamiento empezó o terminó. Para ejecutar el pipeline, un usuario con permisos debe abrir la acción **RUNTIME-30 authorized private training**, seleccionar `main`, elegir el presupuesto (máximo 120000 puntos de código Unicode por fuente aprobada) y pulsar **Run workflow**.

## Reglas para actualizar este informe

Registrar por separado, con ID de ejecución y evidencia:
1. Fuentes descargadas, verificadas, rechazadas y fallidas por idioma/locale.
2. Registros y puntos de código usados por cada motor.
3. Checkpoints creados o reanudados, hash, cifrado y resultado de recuperación.
4. Inferencia e integración efectivamente verificadas por idioma/locale.
5. Métricas de evaluación interna y sus límites.

No contar como entrenamiento las pruebas unitarias, la presencia de código, la cobertura de la allowlist ni el éxito del workflow general de CI. Mantener los textos brutos y checkpoints en claro fuera del repositorio y de los artefactos públicos.

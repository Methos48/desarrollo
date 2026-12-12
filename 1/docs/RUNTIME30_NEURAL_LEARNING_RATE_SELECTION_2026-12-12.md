# RUNTIME-30 — selección conservadora de tasa neuronal

Fecha: 2026-12-12  
Ámbito: `Methos48/desarrollo`, rama `main`, carpeta `1/`

## Motivo

La tasa de aprendizaje histórica 0,0025 mejoró Top-1 en una prueba anterior, pero empeoró NLL macro y regresó en 20/30 idiomas. La tasa actual del rebuild es 0,00125. No se debe sustituir la configuración aceptada por una tasa mayor basándose en Top-1 agregado.

## Cambio implementado

Cada rebuild completo mantiene la ruta por defecto de 0,00125 y sus tres épocas, seleccionadas en el holdout interno separado por bloques de las mismas obras de entrenamiento. Se añade un único candidato experimental a 1,5 veces esa tasa: 0,001875, inicializado desde cero con la misma semilla, vocabulario y partición de entrenamiento.

El candidato solo puede sustituir al modelo por defecto cuando se cumplen todas estas condiciones:

- Los 30 idiomas tienen métricas completas.
- Ningún idioma empeora en NLL.
- Ningún idioma empeora en Top-1.
- El NLL macro mejora al menos 0,01.
- Hay cambios de parámetros verificables en el checkpoint candidato.

El holdout independiente de obras completas no participa en la selección. Sigue reservado para la comparación final antes/después, ahora con hasta 24.000 puntos de código. Si el candidato no supera la puerta interna, se conserva la tasa de 0,00125.

## Coste y límites

El ciclo añade una inicialización y un entrenamiento candidato de tres épocas. No incorpora fuentes nuevas ni garantiza que el candidato sea seleccionado. La comparación por siguiente punto de código no demuestra comprensión semántica ni pragmática.

## Estado de verificación

Código y regresiones enviados a CI; entrenamiento completo activado con el mismo corpus autorizado para comprobar la puerta de selección. Los resultados de parámetros y métricas se actualizarán únicamente tras finalizar la ejecución y superar las puertas de no regresión.

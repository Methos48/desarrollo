# RUNTIME-30 — resultado del ciclo 595 y guardia de diversidad de fuentes

Fecha: 2026-12-12  
Repositorio: `Methos48/desarrollo`  
Rama: `main`  
Área: `1/`

## Resultado técnico del ciclo 595

El workflow [48954006236](https://github.com/Methos48/desarrollo/actions/runs/48954006236) terminó correctamente. La verificación paralela [48954006233](https://github.com/Methos48/desarrollo/actions/runs/48954006233) también terminó correctamente.

- Registro autorizado: 162 fuentes y 30 idiomas base.
- Adquisición/runtime: 160 fuentes adquiridas, validadas y consumidas; dos fuentes fallidas, sin contar su texto.
- Partición: 130 obras de entrenamiento y 30 obras completas de holdout, una por idioma.
- Fuga de entrenamiento/holdout: 0.
- Motores ejecutados: estadístico, neuronal y especialista.
- Runtime: sondas completadas en 30/30 idiomas y 18 variantes con sondas disponibles.

### Fuentes rechazadas sin relajar los filtros

- Turco, `macocu-tr-en-20`: 180.216 filas candidatas examinadas; 0 elegibles. Rechazos agregados: 48.865 por dirección de traducción no aceptada, 38.095 por umbrales de calidad, 58.942 por PII/estado desconocido, 31.141 por calidad de párrafo y 3.173 por dominio. El checksum y el conteo físico coincidieron, pero la muestra no llegó al mínimo de 6.000 puntos de código. Resultado: `SOURCE_TEXT_TOO_SHORT`.
- Ucraniano, `macocu-uk-en-10`: 6.407 filas mal formadas frente a un máximo autorizado de 6.406. Resultado: `SOURCE_QUARANTINE_LIMIT_EXCEEDED`; no se incorporó texto.
- Griego, `macocu-el-en-10`: aceptado tras checksum y recuento físico exactos; 960 registros únicos, 24.000 puntos de código y 573 dominios.

### Partición de entrenamiento y diversidad observada

Fuentes distintas en el conjunto de entrenamiento por idioma:

| Idioma | Obras de entrenamiento |
|---|---:|
| Inglés | 14 |
| Chino mandarín | 8 |
| Español | 7 |
| Francés | 6 |
| Alemán | 6 |
| Ruso | 3 |
| Japonés | 5 |
| Portugués | 7 |
| Italiano | 4 |
| Árabe | 3 |
| Coreano | 4 |
| Neerlandés | 3 |
| Hindi | 3 |
| Bengalí | 3 |
| Urdu | 3 |
| Turco | **1** |
| Polaco | 3 |
| Sueco | 6 |
| Persa | 3 |
| Indonesio | 2 |
| Vietnamita | 3 |
| Griego | 5 |
| Hebreo | 3 |
| Ucraniano | 3 |
| Rumano | 3 |
| Checo | 5 |
| Tailandés | 3 |
| Danés | 5 |
| Noruego | 3 |
| Tamil | 3 |

Turco fue el único idioma con una sola obra de entrenamiento, además de su holdout independiente. Los demás tuvieron al menos dos obras distintas en entrenamiento. El mínimo de dos es una salvaguarda de diversidad; no equivale a demostrar que un corpus representa toda la lengua.

## Cambios numéricos y evaluación

### Motor neuronal

La red propia de predicción del siguiente punto de código se reconstruyó desde una inicialización de cero épocas porque el bundle anterior contenía diez versiones de fuentes obsoletas o incompatibles. No se reutilizaron esos pesos.

- 599.494 ejemplos de entrenamiento, una época, vocabulario de 4.869 unidades y embedding de 16 dimensiones.
- Parámetros modificados: **161.205 de 161.285**; los vectores adaptadores de los 30 idiomas cambiaron.
- Holdout independiente de obras completas: 30/30 idiomas, 6.000 puntos de código comparados y 0 solapamientos.
- NLL media: **8,51590 → 4,80749** (mejora de 3,70818; 30 idiomas mejoraron, 0 empeoraron).
- Top-1 de siguiente punto de código: **0,00 % → 14,62 %** de media (30 mejoraron, 0 empeoraron).

La línea base es la inicialización neuronal no entrenada del mismo ciclo, no el checkpoint aceptado anterior. Estas métricas prueban aprendizaje de predicción de caracteres/puntos de código en obras no usadas para entrenar; no prueban comprensión semántica, pragmática ni cultural.

### Motor estadístico

- Parámetros/características comparados: 227.176.
- Características numéricas modificadas: **152.627**, con cambios en los 30 idiomas.
- Holdout final de identificación de idioma: Top-1 96,67 % y Top-3 100 %. Estas cifras son clasificación de idioma, no comprensión lingüística.

### Motor especialista

- Características hash modificadas: **204.363** en nueve capas y 30 idiomas.
- No existía baseline compatible para esta reconstrucción.
- La matriz comparable de casos ordinarios, ambiguos y adversariales sigue sin ejecutarse. Exactitud correcta no medida; el diagnóstico 30/30 es inconcluso y no se acepta como mejora lingüística.

## Corrección incorporada en esta revisión

Se endurece `assertRuntime30PrePostNonRegression`: un checkpoint nuevo solo puede superar la puerta si cada idioma tiene:

1. Al menos **dos fuentes/obras distintas no usadas como holdout** en el conjunto de entrenamiento.
2. Una obra completa distinta reservada para evaluación independiente.
3. Métricas comparables para 30/30 idiomas, con al menos una mejora estricta por idioma y cero regresiones.

El mapa de fuentes debe incluir exactamente los 30 idiomas, con recuentos enteros verificables. La ausencia de recuentos o un idioma con menos de dos obras produce `TRAINING_SOURCE_DIVERSITY_INSUFFICIENT`. Se añadió una regresión que reproduce el caso turco (una obra de entrenamiento) y comprueba que no se acepte.

Esta regla no modifica licencias, filtros PII, dirección, calidad, umbrales de MaCoCu ni el holdout. Turco requerirá una nueva fuente autorizada y realmente adquirida antes de que un futuro checkpoint nuevo pueda superar esta puerta.

## Persistencia y privacidad

El round-trip del bundle cifrado pasó y no se persistió ningún checkpoint en claro. El envío al almacén privado remoto devolvió HTTP 401 durante la lectura de metadatos; el workflow guardó el bundle cifrado en Actions Cache como fallback. Por tanto, **no se declara confirmada la escritura remota permanente**.

## Estado de aceptación

El ciclo 595 pasó las puertas que estaban vigentes al ejecutarse y registró mejoras neuronales de siguiente punto de código en 30/30 idiomas frente a su baseline cero-épocas. La nueva regla de diversidad hace explícito que, con el umbral actual, **Turco (1 obra de entrenamiento) no califica para la próxima aceptación de un checkpoint nuevo**. El motor especialista sigue sin aprendizaje lingüístico aceptado.

No se transforma el número de ejemplos procesados ni el número de fuentes autorizadas en porcentaje de comprensión.


## Endurecimiento adicional: preflight antes del entrenamiento

En el commit siguiente, la misma regla de diversidad se comparte entre el entrenador y la puerta de promoción:

- Los conteos se calculan por `sourceId` inmutable y por idioma base; varias versiones o bloques de una misma fuente no cuentan como obras distintas.
- Después de escoger el holdout completo y antes de crear el perfil estadístico o arrancar los workers especialista/neuronales, el pipeline emite `training-source-diversity-audited` con conteos agregados.
- Si el ciclo va a producir un candidato nuevo y cualquier idioma tiene menos de dos fuentes de entrenamiento distintas, se aborta antes de los motores con `TRAINING_SOURCE_DIVERSITY_INSUFFICIENT`.
- La puerta de promoción vuelve a validar el mismo mapa después de las métricas independientes; el preflight no sustituye la aceptación final.
- Si un ciclo solo reutiliza checkpoints sin crear un candidato, el preflight registra el estado pero no bloquea la reutilización.

La segunda fuente turca propuesta para revisión es Common Voice Scripted Speech 27.0, dataset ID `cmu5wkah500c2o10719lem8m8`, locale `tr`, con licencia declarada CC0-1.0. Su ficha describe 410.411 frases validadas y un miembro `validated_sentences.tsv`; el paquete completo incluye audio y metadatos de hablantes, por lo que no está autorizado incorporarlo sin revisar el origen de cada texto, limitar la extracción al miembro textual, excluir identificadores/demografía/audio, fijar SHA-256 del archivo y recibir el paquete mediante el canal oficial. Sigue como **candidato no descargado/no adquirido/no entrenado**; el ID en catálogo no incrementa la diversidad ni el progreso.

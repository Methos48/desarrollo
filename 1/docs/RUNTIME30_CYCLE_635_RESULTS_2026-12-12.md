# RUNTIME-30 — resultados verificables del ciclo 635

Fecha: 2026-12-12  
Repositorio: `Methos48/desarrollo` · rama `main` · área `1/`  
Commit evaluado: `b2120a0073fadfda9d9d9a38012cb854764a291c`  
Entrenamiento: [workflow #635](https://github.com/Methos48/desarrollo/actions/runs/48983477387)  
Verificación paralela: [workflow #1099](https://github.com/Methos48/desarrollo/actions/runs/48983477410)

## Resultado aceptado

El ciclo terminó como `trained-and-runtime-verified`. La puerta de aceptación registró **30/30 idiomas con mejora neuronal independiente de siguiente punto de código (100% de cobertura de este hito)**.

La línea base neuronal fue una inicialización determinista de cero épocas, creada en el mismo ciclo porque el cambio de conjunto de fuentes exigió reconstruir el modelo. La comparación final utilizó obras completas reservadas, fuera del conjunto de entrenamiento y no utilizadas para seleccionar la tasa o la época. Por tanto, estos resultados prueban aprendizaje distribucional de caracteres en textos no entrenados; no equivalen a una comparación contra el checkpoint neuronal anterior ni a comprensión semántica.

| Métrica neuronal en holdout de obra completa | Antes | Después | Resultado |
|---|---:|---:|---:|
| NLL macro (menor es mejor) | 8,584211 | 4,653904 | Mejora en 30/30 idiomas |
| Top-1 del siguiente punto de código | 0,0094% | 14,9438% | Mejora en 30/30 idiomas |
| Idiomas con regresión | — | 0 | Ninguna en estas dos métricas |
| Ejemplos de holdout | — | 23.452 | Mismo conjunto reservado |

### Evaluación neuronal por idioma

NLL es la pérdida de predicción del siguiente punto de código. Top-1 se expresa como porcentaje posterior al entrenamiento. ΔNLL negativo indica mejora.

| Idioma | NLL antes | NLL después | ΔNLL | Top-1 después |
|---|---:|---:|---:|---:|
| Árabe | 8,5009 | 3,8716 | -4,6294 | 18,15% |
| Bengalí | 8,5798 | 5,0238 | -3,5560 | 14,27% |
| Checo | 8,5932 | 5,2013 | -3,3919 | 13,14% |
| Danés | 8,5853 | 4,3760 | -4,2093 | 14,39% |
| Alemán | 8,5781 | 4,3046 | -4,2735 | 14,27% |
| Griego | 8,5724 | 4,9969 | -3,5755 | 11,89% |
| Inglés | 8,6094 | 4,3170 | -4,2924 | 15,89% |
| Español | 8,6002 | 3,8065 | -4,7937 | 13,89% |
| Persa | 8,5997 | 3,8215 | -4,7782 | 21,03% |
| Francés | 8,6125 | 4,1120 | -4,5005 | 13,89% |
| Hebreo | 8,5899 | 3,9193 | -4,6706 | 18,27% |
| Hindi | 8,5489 | 4,8093 | -3,7397 | 17,79% |
| Indonesio | 8,5348 | 3,7644 | -4,7704 | 15,64% |
| Italiano | 8,5278 | 3,8250 | -4,7028 | 16,27% |
| Japonés | 8,6225 | 6,4917 | -2,1309 | 5,18% |
| Coreano | 8,6203 | 7,3128 | -1,3076 | 22,61% |
| Neerlandés | 8,6383 | 3,8287 | -4,8097 | 15,64% |
| Noruego | 8,5907 | 3,9365 | -4,6542 | 18,15% |
| Polaco | 8,6102 | 4,5325 | -4,0777 | 12,52% |
| Portugués | 8,6568 | 4,3780 | -4,2787 | 13,89% |
| Rumano | 8,5912 | 4,6373 | -3,9538 | 15,64% |
| Ruso | 8,5826 | 4,0551 | -4,5274 | 14,27% |
| Sueco | 8,5612 | 4,4116 | -4,1496 | 15,77% |
| Tamil | 8,6529 | 4,8037 | -3,8491 | 12,28% |
| Tailandés | 8,5673 | 4,6718 | -3,8955 | 5,76% |
| Turco | 8,5583 | 4,5075 | -4,0509 | 9,26% |
| Ucraniano | 8,5390 | 4,4599 | -4,0790 | 18,30% |
| Urdu | 8,6049 | 4,0813 | -4,5237 | 23,03% |
| Vietnamita | 8,4958 | 5,3450 | -3,1508 | 21,03% |
| Chino mandarín | 8,6014 | 8,0146 | -0,5868 | 6,20% |

Los resultados más débiles del holdout neuronal por NLL siguen siendo chino mandarín, coreano y japonés; por Top-1, japonés, tailandés y chino mandarín. Deben recibir prioridad de mejora, sin relajar las puertas de no regresión.

## Fuentes, cobertura y partición

- Fuentes autorizadas en el manifiesto: **170**.
- Fuentes/obras adquiridas y validadas: **167**.
- Obras incorporadas al entrenamiento: **137**.
- Obras completas reservadas para holdout: **30**, una por idioma base.
- Solapamientos entrenamiento/holdout: **0**.
- Los tres motores utilizaron el mismo conjunto de 137 obras.

Fuentes adquiridas/validadas y obras de entrenamiento por idioma:

| Idioma | Adquiridas | Entrenamiento |
|---|---:|---:|
| Inglés | 15 | 14 |
| Chino mandarín | 12 | 11 |
| Español | 8 | 7 |
| Francés | 7 | 6 |
| Alemán | 7 | 6 |
| Ruso | 4 | 3 |
| Japonés | 6 | 5 |
| Portugués | 8 | 7 |
| Italiano | 5 | 4 |
| Árabe | 4 | 3 |
| Coreano | 5 | 4 |
| Neerlandés | 4 | 3 |
| Hindi | 4 | 3 |
| Bengalí | 4 | 3 |
| Urdu | 4 | 3 |
| Turco | 6 | 5 |
| Polaco | 4 | 3 |
| Sueco | 7 | 6 |
| Persa | 4 | 3 |
| Indonesio | 4 | 3 |
| Vietnamita | 4 | 3 |
| Griego | 5 | 4 |
| Hebreo | 4 | 3 |
| Ucraniano | 4 | 3 |
| Rumano | 4 | 3 |
| Checo | 6 | 5 |
| Tailandés | 4 | 3 |
| Danés | 6 | 5 |
| Noruego | 4 | 3 |
| Tamil | 4 | 3 |

La diversidad supera el mínimo operativo de dos obras de entrenamiento independientes en los 30 idiomas. El bloqueo previo de turco quedó resuelto: cinco obras turcas distintas entraron en entrenamiento, con otra obra reservada para holdout. Esto no implica que el corpus represente exhaustivamente todas las variantes o registros de cada idioma.

Tres fuentes MaCoCu no pudieron descargarse tras agotar los reintentos de red: `macocu-el-en-10`, `macocu-tr-en-20` y `macocu-uk-en-10`. No se contó su contenido. La ejecución consiguió la cobertura con otras fuentes y no rebajó los filtros.

## Cambios reales en los motores

### Neuronal

- Presupuesto utilizado: 881.901 puntos Unicode de un máximo de 900.000.
- Ejemplos añadidos al entrenamiento en el ciclo: 880.257.
- Vocabulario: 5.305 unidades; dimensión de embedding: 16.
- Parámetros comparados: 175.673; modificados: **175.625**.
- Los 30 adaptadores de idioma cambiaron sus 16/16 parámetros.
- Tasa seleccionada: 0,00125.

La alternativa de tasa 0,001875 redujo la NLL interna macro en 0,5703, pero provocó una regresión Top-1 en griego. Fue rechazada; se conservó 0,00125. La evaluación independiente de obra completa no se utilizó para seleccionar hiperparámetros.

### Estadístico

- Parámetros/características comparados: 404.573.
- Características modificadas: **274.147**, en los 30 idiomas.
- Holdout final de identificación ortográfica: Top-1 96,6667% y Top-3 100%.
- La comparación antes/después disponible mantuvo Top-1 en 96,6667% y Top-3 en 100%: no hubo mejora de exactitud por idioma aceptada. El margen de puntuación agregado creció, pero no se contabiliza como comprensión ni como mejora independiente aceptada.

### Especialista

- Documentos usados: 1.644.
- Capas preentrenadas: morfología, sintaxis, relaciones gramaticales, semántica, relaciones semánticas, pragmática, pragmática cultural, modismos y ambigüedad.
- Parámetros/características modificados: **205.821**, con cambios en 30/30 idiomas.
- Diagnóstico en 30 fuentes separadas del entrenamiento y sin solapamiento: inconcluso; sin anotación Gold/humana, exactitud no medida y cero evidencias apoyadas en los diagnósticos ejecutados. **No se acepta aprendizaje lingüístico especialista** hasta disponer de evaluación etiquetada adecuada.

## Regresiones, persistencia y pruebas

- La alternativa neuronal de tasa 0,001875 se rechazó por la regresión Top-1 griega. El checkpoint aceptado a 0,00125 no presentó regresiones en NLL ni Top-1 neuronal en los 30 holdouts.
- La exactitud Top-1 estadística no cambió antes/después; no se cuenta como ganancia.
- Los diagnósticos especialistas siguen inconclusos; no se convierten en aprendizaje aceptado.
- Checkpoint: cifrado, 66.038.710 bytes, sin persistencia en texto plano y round-trip verificado en la caché cifrada de GitHub Actions.
- El almacén remoto de checkpoints respondió HTTP 401 al leer los metadatos del repositorio. Se utilizó la caché cifrada de Actions como fallback; esto **no confirma** la persistencia remota permanente.
- Workflow de entrenamiento #635: éxito.
- Verificación paralela #1099: éxito en los cuatro jobs (motores/checkpoints; corpus/adquisición/ledger; cobertura de idiomas; morfología/sintaxis/semántica/pragmática/integración).
- La suite de regresión de entrenamiento, build y auditoría de fuentes ejecutadas en el workflow de entrenamiento terminaron correctamente.

## Porcentaje de progreso y límites

- **Hito neuronal acotado — predicción del siguiente punto de código:** 30/30 idiomas con ganancia independiente aceptada = **100% de cobertura del hito**.
- **Motor estadístico:** 0/30 con nueva ganancia independiente de exactitud aceptada en este ciclo.
- **Motor especialista:** 0/30 aceptados; falta validación Gold/etiquetada.
- **Comprensión semántica/pragmática/cultural de RUNTIME-30:** no acreditada por este ciclo. No se asigna un porcentaje global de comprensión.

Este documento registra resultados de ejecución, no declara finalizado RUNTIME-30. La prioridad del siguiente ciclo es mejorar los holdouts más débiles (chino, japonés, coreano y tailandés), conseguir evaluación especialista etiquetada e independiente y reparar el acceso del almacén remoto de checkpoints sin relajar seguridad ni licencias.

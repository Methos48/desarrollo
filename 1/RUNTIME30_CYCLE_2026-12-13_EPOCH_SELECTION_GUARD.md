# RUNTIME-30 — ciclo 2026-12-13: selección neuronal sin regresiones

## Alcance

Repositorio `Methos48/desarrollo`, rama `main`, carpeta `1/`.

Este informe documenta la revisión del fallo de entrenamiento #655, la corrección adicional de selección de épocas y el estado de las ejecuciones visibles al momento de escribirlo. No declara aprendizaje aceptado cuando las puertas independientes rechazaron el candidato.

## Cambios implementados

1. Commit [005446ba2b290f4cdcb3e11415cf8f898ba37c34](https://github.com/Methos48/desarrollo/commit/005446ba2b290f4cdcb3e11415cf8f898ba37c34): el selector de tasa de aprendizaje alternativa exige mejora macro de NLL y ausencia total de regresiones de NLL o Top-1 en los 30 idiomas en el holdout interno. Se añadieron pruebas de regresión de NLL en tailandés y Top-1 en árabe.
2. Commit [39bce60056e074d96601dc2e5d1b3f7dc7a24af8](https://github.com/Methos48/desarrollo/commit/39bce60056e074d96601dc2e5d1b3f7dc7a24af8): el selector de épocas a tasa base ahora aplica la misma condición de no-regresión antes de permitir que una época sustituya al mejor checkpoint. Una época rechazada puede seguir sirviendo como estado de exploración para la siguiente, pero no puede convertirse en el candidato elegido.
3. Commit [9348ccb705867699b2761be58ef62e2c2b54aa81](https://github.com/Methos48/desarrollo/commit/9348ccb705867699b2761be58ef62e2c2b54aa81): pruebas que verifican que una mejora macro con caída en árabe no sustituye al mejor checkpoint, que una época sin mejora no se selecciona y que Top-1 solo desempata cuando NLL es igual y pasan las 30 métricas lingüísticas.

No se relajaron umbrales ni se cambió la puerta independiente de aceptación final.

## Evidencia del run #655 rechazado

El entrenamiento sí ejecutó SGD y modificó tensores, pero la selección y la aceptación deben juzgarse por idioma:

- En la prueba interna de tasa alternativa, el NLL macro pasó de 3,310792 a 3,247221 (mejora de 0,063572), pero la comparación detectó regresiones en **10 idiomas**: inglés, francés, alemán, árabe, neerlandés, bengalí, urdu, polaco, persa y noruego. La candidatura fue seleccionada por el código anterior pese a esas regresiones. El commit 005446 corrige este defecto.
- En la evaluación independiente sobre 23.854 ejemplos y 30 idiomas, el NLL macro por idioma pasó de 4,623265 a 3,214625: 30/30 idiomas mejoraron.
- Top-1 macro pasó de 14,947985 % a 21,042841 %: mejoró en 29/30 idiomas y empeoró en árabe. Árabe pasó de 18,147685 % a 12,765957 % (−5,381727 puntos porcentuales). La puerta independiente rechazó el checkpoint. Por tanto, los 30 descensos de NLL no convierten este intento en aprendizaje aceptado.

### Cambios de parámetros observados en #655

| Motor | Parámetros comparados | Cambiados | Idiomas con cambios | Resultado de aceptación |
|---|---:|---:|---:|---|
| Estadístico | 406.198 | 5.351 | 1 (griego) | No aceptado: Top-1/Top-3 sin mejora en los 30 idiomas; solo mejoró un margen de puntuación en griego. |
| Neuronal | 345.716 | 345.328 | 30 | No aceptado: regresión independiente de Top-1 en árabe. |
| Especialista | 211.419 características | 19.792 | 22 | No aceptado: el diagnóstico no dispone de Gold ni revisión humana; resultado inconcluso. |

El especialista procesó 1.656 documentos y produjo un checkpoint de nueve capas, pero sus diagnósticos no equivalen a exactitud lingüística. No hay una matriz independiente de casos ordinarios, ambiguos y adversariales que permita aceptar ese motor.

## Cobertura de fuentes

El registro activo contiene 170 fuentes autorizadas CC0/dominio público verificable y cubre los 30 idiomas. Los recuentos de fuentes de entrenamiento del evento de diversidad de #655 fueron:

| Idioma | Fuentes | Idioma | Fuentes | Idioma | Fuentes |
|---|---:|---|---:|---|---:|
| Árabe (ar) | 3 | Bengalí (bn) | 3 | Checo (cs) | 5 |
| Danés (da) | 5 | Alemán (de) | 6 | Griego (el) | 5 |
| Inglés (en) | 14 | Español (es) | 7 | Persa (fa) | 3 |
| Francés (fr) | 6 | Hebreo (he) | 3 | Hindi (hi) | 3 |
| Indonesio (id) | 3 | Italiano (it) | 4 | Japonés (ja) | 5 |
| Coreano (ko) | 4 | Neerlandés (nl) | 3 | Noruego (no) | 3 |
| Polaco (pl) | 3 | Portugués (pt) | 7 | Rumano (ro) | 3 |
| Ruso (ru) | 3 | Sueco (sv) | 6 | Tamil (ta) | 3 |
| Tailandés (th) | 3 | Turco (tr) | 5 | Ucraniano (uk) | 3 |
| Urdu (ur) | 3 | Vietnamita (vi) | 3 | Chino mandarín (zh) | 11 |

Esta cobertura acredita diversidad registrada, no suficiencia de datos ni comprensión. Los idiomas con tres fuentes de entrenamiento deben seguir priorizándose.

Common Voice Scripted Speech 27.0 figura en el inventario de oportunidades con 27 coincidencias exactas de locale y licencia CC0-1.0, pero el registro mantiene **0 paquetes descargados**. La descarga necesita una clave de Mozilla Data Collective y que el titular complete los términos y la aprobación de acceso. Los metadatos del catálogo no se cuentan como corpus adquirido. Noruego, sueco y chino mandarín no tienen coincidencia exacta de locale base en esa instantánea; las variantes deben revisarse por separado.

## Estado de pruebas y ejecuciones

- Verificación #1151 sobre el commit 005446: correcta.
- Verificación #1152 sobre el commit 39bce: compilación correcta en los cuatro trabajos; dos matrices finalizaron correctamente y dos seguían ejecutando pruebas cuando se registró este informe.
- Verificación #1153 sobre el commit 9348: pendiente de ejecución en la última consulta.
- Entrenamiento #658 sobre el commit 005446: falló la puerta de aceptación porque el holdout permaneció idéntico en los 30 idiomas. La partición registró 168 fuentes adquiridas, 138 de entrenamiento y 30 de holdout, sin fuga de fuentes. El modo neuronal fue `baseline-preserving-new-source-adapter-update`: solo 12 documentos de una fuente nueva griega, 4.500 puntos de código y adaptadores por idioma. El selector revirtió los 4.488 ejemplos griegos porque la fuente no alcanzaba el mínimo de diversidad de dos y Top-1 interno cayó de 15,164 % a 13,934 %. Resultado final: 0 parámetros neuronales retenidos, 0 idiomas neuronales modificados y métricas independientes sin cambios en 30/30. Los motores estadístico y especialista sí cambiaron 2.947 parámetros en griego y 301.719 características en 30 idiomas respectivamente, pero ninguno obtuvo una mejora independiente aceptada.
- Entrenamiento #660 sobre el commit 9348: en ejecución; el marcador `RUNTIME30-RETRAIN-NEURAL-120K` activa el reentrenamiento neuronal completo con presupuesto de 120.000 puntos de código. En la última consulta seguía ejecutando pruebas previas al paso de adquisición/entrenamiento.
- Run #655: fallido por la puerta de no-regresión tras modificar parámetros neuronales y obtener una regresión independiente de Top-1 en árabe, no por error de compilación.

## Aceptación y progreso

- Idiomas con aprendizaje nuevo aceptado en este ciclo: **0/30**.
- Fuentes nuevas adquiridas y validadas en esta ejecución: **0**; no se añadió ningún registro de corpus.
- Cambios de parámetros aceptados: **ninguno**. Los deltas descritos para #655 son reales, pero pertenecen a un candidato rechazado.
- Regresiones aceptadas: **ninguna**; la regresión de árabe provocó rechazo.
- Progreso lingüístico aceptado de este ciclo: **0 % (0/30 idiomas)**.

No se asigna un porcentaje global de comprensión de los 30 idiomas: la evaluación actual es principalmente predicción del siguiente punto de código y el motor especialista aún carece de validación Gold independiente. No debe confundirse esa métrica con comprensión semántica, pragmática o contextual.

## Actualización posterior: resultado de #658

La inspección del log completo confirma que #658 no fue un entrenamiento neuronal completo. El ciclo detectó 138 fuentes de entrenamiento existentes y una fuente incremental para griego. El motor neuronal ejecutó una actualización de adaptador para ese único origen, pero la selección interna la revirtió por diversidad insuficiente y regresión Top-1. La evaluación independiente posterior comparó el mismo checkpoint antes/después: NLL macro por idioma 4,645537→4,645537 y Top-1 macro 15,126307 %→15,126307 %, sin cambio en ninguna de las 30 lenguas.

Por tanto, los parámetros entrenados provisionalmente no quedaron retenidos. El contador de documentos procesados y la actualización temporal del adaptador no se contabilizan como aprendizaje. El entrenamiento #660 fuerza el reentrenamiento completo para salir del ciclo incremental sin fuentes nuevas, pero su aceptación dependerá de la evaluación independiente final.

## Segunda corrección: selección relativa al mejor checkpoint

Una revisión adicional encontró que la comparación de épocas se realizaba contra la primera época, no contra el mejor checkpoint seleccionado hasta ese momento. Esto podía permitir que una época posterior empeorase un idioma respecto al mejor candidato, aunque siguiese siendo mejor que la primera época.

Corrección aplicada:
- Commit [62722d5830f48ac369e149f3f0b81f07f2168a17](https://github.com/Methos48/desarrollo/commit/62722d5830f48ac369e149f3f0b81f07f2168a17): antes de comparar cada nueva época, el motor construye las 30 filas de métricas del mejor checkpoint vigente y las usa como referencia de no-regresión.
- Commit [edb22fe937233056c491239857136a5374a40550](https://github.com/Methos48/desarrollo/commit/edb22fe937233056c491239857136a5374a40550): prueba de regresión que reproduce una época posterior que sigue superando a la primera, pero pierde Top-1 y NLL en árabe respecto al mejor checkpoint. La nueva comparación la rechaza.

El reentrenamiento #660 se inició antes de esta corrección adicional y, por tanto, no incorpora este último guard. El siguiente ciclo neuronal debe ejecutarse sobre el HEAD actual para validar la nueva selección. La verificación #1157 y el entrenamiento #662 fueron creados para el commit de prueba; el workflow de entrenamiento omite commits cuyo mensaje empieza por `test(runtime30):` si no contienen un marcador explícito de reentrenamiento, por lo que #662 no debe contarse como un ciclo de entrenamiento ejecutado.

## Estado de la última revisión

- HEAD de `main`: `edb22fe937233056c491239857136a5374a40550`.
- Verificación #1152: aprobada para el código previo a la segunda corrección.
- Verificación #1155: dos matrices aprobadas; dos matrices seguían ejecutándose en la última consulta.
- Verificación #1157: pendiente al momento de esta actualización.
- Entrenamiento #660: sigue activo en adquisición/reentrenamiento; su resultado aún no es observable.
- Aprendizaje aceptado: continúa en 0/30 hasta que un holdout independiente demuestre mejora sin regresiones.

## Disparo del reentrenamiento sobre el selector corregido

- Commit [52fb6e8c5816a7ad9ba0e232c38118bdb9361373](https://github.com/Methos48/desarrollo/commit/52fb6e8c5816a7ad9ba0e232c38118bdb9361373): registra en el código el marcador operativo `RUNTIME30-RETRAIN-NEURAL-120K` para que el workflow de entrenamiento reconozca el ciclo sobre el selector relativo al mejor checkpoint.
- Entrenamiento #663: creado para HEAD `52fb6e8c5816a7ad9ba0e232c38118bdb9361373`, en cola detrás del entrenamiento #660. Está configurado para reconstruir la red neuronal a partir de fuentes aprobadas y evaluar el resultado antes/después; todavía no ha ejecutado el entrenamiento.
- Entrenamiento #660: continúa activo en el paso de adquisición, entrenamiento y persistencia. Su código precede a la corrección de comparación contra el mejor checkpoint, por lo que no sustituye la validación de #663.
- Verificación #1155: terminó correctamente con las cuatro matrices aprobadas para HEAD `163b8a794773249de16f63ca6e98f05a22f62c03`.
- Verificación #1157: sigue ejecutando matrices sobre el cambio de selección de épocas; no se declara aprobada hasta que finalicen.
- HEAD actual de `main` al actualizar esta sección: `52fb6e8c5816a7ad9ba0e232c38118bdb9361373`.

El cambio de selección se considera una corrección del procedimiento de entrenamiento, no una mejora de la capacidad lingüística. El conteo de aprendizaje aceptado permanece en 0/30 hasta disponer de resultados independientes del nuevo checkpoint.
# RUNTIME-30 — Resultados del ciclo de entrenamiento #772

Fecha de ejecución: 2026-12-14. Workflow: `RUNTIME-30 authorized corpus training`, run #772. Commit evaluado: `ade68229075f9a7ccc5cdb2bb6d11f03c0a88884`. Este ciclo usó el snapshot de autorización anterior de **170 fuentes**, no la posterior ampliación a 175.

## Resultado ejecutivo

- Estado de ejecución: `trained-and-runtime-verified`; workflow completado con éxito.
- Cobertura: 30/30 idiomas entrenados y 30/30 idiomas evaluados con obras completas independientes.
- Fuentes autorizadas: 170; obras adquiridas y validadas: 168; obras usadas para entrenamiento: 138; obras reservadas para holdout independiente: 30.
- Muestra validada: 3.118.319 puntos Unicode; 2.686 registros estadísticos; 1.096.895 ejemplos neuronales únicos; 1.656 documentos de entrenamiento especialista.
- Partición: 138 fuentes de entrenamiento y 30 fuentes independientes; solapamiento train/holdout: 0.
- Presupuesto neuronal: 1.098.551 puntos usados de 1.200.000; presupuesto de evaluación independiente: 24.000 puntos; ejemplos de holdout neural: 23.970 (la comparación compartida pre/post utilizó 23.882 ejemplos).

## Cambios numéricos verificados

| Motor | Parámetros antes/después | Parámetros modificados | Idiomas con cambios | Resultado independiente |
|---|---:|---:|---:|---|
| Neuronal | 406.101 | 405.617 | 30/30 | Mejora aceptada en 30/30 idiomas para predicción del siguiente punto Unicode |
| Estadístico | 406.387 | 275.487 | 30/30 | Sin cambio de Top-1/Top-3; 0 idiomas aceptados por mejora de exactitud |
| Especialista | 205.833 | 205.833 | 30/30 | Aumentó cobertura de rasgos entre fuentes; no aceptado como comprensión por falta de gold independiente |

## Evaluación neuronal independiente antes/después

Los siguientes resultados comparan el checkpoint de inicialización sin entrenamiento y el candidato entrenado sobre las mismas obras completas independientes, con 30/30 idiomas comparables. Menor NLL es mejor. Top-1 mide predicción del siguiente punto de código Unicode, no exactitud de traducción, interpretación semántica o comprensión general.

| Idioma | NLL antes → después | Top-1 antes → después |
|---|---:|---:|
| Árabe | 5,653 → 2,903 | 0,0% → 25,5% |
| Bengalí | 5,608 → 3,171 | 0,0% → 18,3% |
| Checo | 6,053 → 3,132 | 0,0% → 20,5% |
| Danés | 6,055 → 2,586 | 0,0% → 29,4% |
| Alemán | 6,119 → 2,727 | 0,0% → 23,3% |
| Griego | 5,850 → 3,348 | 0,0% → 17,8% |
| Inglés | 6,042 → 2,763 | 0,0% → 20,5% |
| Español | 6,062 → 2,671 | 0,0% → 20,3% |
| Persa | 5,636 → 2,798 | 0,0% → 24,5% |
| Francés | 6,073 → 2,787 | 0,1% → 22,9% |
| Hebreo | 5,572 → 2,793 | 0,5% → 24,8% |
| Hindi | 5,556 → 3,315 | 0,4% → 23,4% |
| Indonesio | 6,017 → 2,718 | 0,3% → 29,2% |
| Italiano | 6,048 → 2,676 | 0,0% → 21,5% |
| Japonés | 8,417 → 5,229 | 0,0% → 6,0% |
| Coreano | 8,571 → 5,240 | 0,0% → 23,5% |
| Neerlandés | 6,018 → 2,676 | 0,0% → 24,0% |
| Noruego | 6,026 → 2,735 | 0,0% → 24,7% |
| Polaco | 6,040 → 3,166 | 0,0% → 17,4% |
| Portugués | 6,003 → 2,886 | 0,3% → 18,4% |
| Rumano | 6,075 → 2,986 | 0,0% → 23,7% |
| Ruso | 5,672 → 2,952 | 0,0% → 19,3% |
| Sueco | 6,076 → 2,812 | 0,1% → 23,4% |
| Tamil | 5,513 → 3,348 | 0,8% → 19,9% |
| Tailandés | 5,597 → 3,763 | 0,4% → 5,5% |
| Turco | 6,093 → 2,931 | 0,0% → 18,5% |
| Ucraniano | 5,664 → 3,006 | 0,4% → 21,3% |
| Urdu | 5,608 → 2,762 | 0,3% → 26,3% |
| Vietnamita | 6,069 → 3,122 | 0,0% → 29,2% |
| Chino mandarín | 8,403 → 7,394 | 0,0% → 10,1% |

El NLL macro comparable bajó de 6,1397 a 3,2466 (−2,8931); el Top-1 macro subió de 0,11% a 21,10% (+20,99 puntos porcentuales). Mejoraron las dos métricas en 30/30 idiomas, sin regresiones. El registro de aceptación del ciclo marca 30/30 idiomas aceptados para este objetivo neuronal concreto.

## Motores estadístico y especialista

El motor estadístico cambió 275.487 parámetros, pero el holdout completo mantuvo Top-1 en 96,6667% y Top-3 en 100%. El margen medio Top-1 mejoró de 1,8893 a 2,1358 en los 30 idiomas, pero la política de aceptación estricta no acredita aprendizaje estadístico por exactitud: 0/30 aceptados.

El motor especialista cambió 205.833 parámetros/contadores de rasgos. En 30 fuentes independientes sin solapamiento, la cobertura media de rasgos aumentó de 0,06858 a 0,09107; la cobertura cruzada entre fuentes aumentó de 0 a 0,08362. Sin anotaciones gold ni revisión humana, la salida es auto-supervisada y diagnóstica; no se acredita comprensión semántica, pragmática, idiomática o cultural.

## Fuentes rechazadas y controles conservados

Dos entradas autorizadas no aportaron material entrenable en este ciclo:

- `macocu-tr-en-20` (turco): el parser encontró 1.625.378 filas válidas, pero los filtros de privacidad, dirección nativa, calidad, párrafo y dominio dejaron 0 registros elegibles. Código final: `SOURCE_TEXT_TOO_SHORT`. No se relajaron los filtros.
- `macocu-uk-en-10` (ucraniano): 2.509.838 filas válidas y 6.407 filas malformadas superaron el techo explícito de cuarentena. Código: `SOURCE_QUARANTINE_LIMIT_EXCEEDED`. Se mantuvo en cuarentena.

Los dos idiomas siguieron teniendo otras fuentes de entrenamiento y un holdout independiente. En ambos casos se rechazó la fuente problemática, no el idioma.

## Checkpoint y privacidad

El checkpoint completo cifrado (72.557.904 bytes) superó lectura de vuelta y comparación SHA-256. El almacén privado remoto devolvió HTTP 401, por lo que el ciclo usó el fallback de GitHub Actions cache cifrado (`AES-256-GCM`). `roundTripVerified=true`, `plaintextCheckpointPersisted=false`; no se publicaron corpus, texto fuente ni checkpoints en artefactos públicos. La autorización/visibilidad del almacén remoto privado sigue pendiente de resolver; el fallback cifrado es el destino realmente verificado para este ciclo.

## Alcance de la aceptación

Este ciclo demuestra una mejora medible del modelo neuronal propio en predicción del siguiente punto de código sobre holdout independiente, en los 30 idiomas. **No demuestra comprensión lingüística profunda**: no hay evaluación Gold independiente, revisión humana, exactitud de interpretación semántica, ni métrica de traducción. El estado acreditado de comprensión profunda permanece en 0/30 hasta incorporar esos conjuntos de evaluación.

El siguiente ciclo debe utilizar el snapshot de 175 fuentes (si CI aprueba), intentar de nuevo las 5 obras hebreas/noruegas añadidas, inspeccionar las nuevas rutas DraCor y tratar de forma segura las dos fuentes MaCoCu rechazadas. No contabilizar el entrenamiento siguiente hasta comparar parámetros y holdouts compatibles.

# RUNTIME-30 — ciclo de reentrenamiento completo (12-12-2026)

## Identificación y estado

- Commit evaluado en `main`: `ddba0256f2af305eec25738dcd0be1deeeb4a06f`.
- [Workflow de entrenamiento #48976945106](https://github.com/Methos48/desarrollo/actions/runs/48976945106): **success**.
- [Workflow de verificación #48976945078](https://github.com/Methos48/desarrollo/actions/runs/48976945078): **success**, 4/4 trabajos de la matriz.
- Resultado: **`trained-and-runtime-verified`**.
- La rama y los controles de calidad se conservaron; este informe registra el ciclo, no altera umbrales ni acepta competencias no medidas.

## Aprendizaje aceptado — alcance exacto

**30/30 idiomas aceptados para predicción neuronal del siguiente punto de código**, con evaluación pre/post sobre obras completas reservadas y separadas de las fuentes de entrenamiento. La comparación neuronal utilizó 6,000 puntos de código, vocabulario de salida compartido de 5,304 unidades y excluyó 33 objetivos fuera de esa intersección.

- NLL macro: **8.586 → 4.560** (Δ -4.026; menor es mejor); 30/30 mejoraron y 0 empeoraron.
- Top-1 de siguiente punto de código: **0.03% → 14.67%** (Δ 14.63 puntos porcentuales); 30/30 mejoraron y 0 empeoraron.
- Baseline neuronal: inicialización sin entrenamiento del mismo ciclo (`same-cycle-untrained-initialization`), no pesos reutilizados de un checkpoint anterior. Por ello, esta comparación acredita aprendizaje del reentrenamiento inicial contra su inicialización, no una mejora sobre un checkpoint previamente aceptado.
- **Límite de interpretación:** es una mejora predictiva de caracteres/puntos de código. No demuestra por sí sola comprensión semántica, pragmática, traducción, razonamiento ni dominio integral del idioma. `independentGoldValidation=false`.

## Cambios numéricos comprobados

| Motor | Parámetros comparados | Parámetros modificados | Idiomas con cambios | Evaluación independiente y decisión |
|---|---:|---:|---:|---|
| Neuronal | 175,640 | 175,592 | 30/30 | Ganancia NLL y Top-1 en 30/30; aceptado para esta tarea predictiva. |
| Estadístico | 406,198 | 275,393 | 30/30 | Parámetros cambiaron, pero Top-1 y Top-3 no mejoraron; no se cuenta como aprendizaje aceptado. |
| Especialista | 205,821 | 205,821 | 30/30 | Cambios de características autocorrelacionadas; diagnóstico sin Gold, sin adjudicación y no aceptado. |

## Fuentes adquiridas y entrenadas por idioma

El registro autorizado contiene 170 fuentes CC0/dominio público. En este ciclo se adquirieron y validaron 168 (168/170); se entrenaron 138 obras/fuentes, con partición independiente de holdout. Todas las 30 lenguas tuvieron fuentes de entrenamiento.

Las tres nuevas obras chinas incorporadas al registro se adquirieron y validaron en este ciclo: 3/3 (`project-gutenberg-zh-zhao-hua-xi-shi-25271`, `project-gutenberg-zh-yu-li-hun-25521`, `project-gutenberg-zh-xia-pian-qi-wen-27768`). La ampliación del inventario no se contabiliza por sí misma como aprendizaje.

| Idioma | Fuentes adquiridas / autorizadas | Fuentes de entrenamiento | Puntos de código entrenados | NLL antes → después | Top-1 antes → después | Parámetros neuronales modificados | Parámetros estadísticos modificados | Parámetros especialistas modificados |
|---|---:|---:|---:|---:|---:|---:|---:|---:|
| Inglés (`en`) | 15/15 | 14 | 30,000 | 8.610 → 4.377 | 0.00% → 16.08% | 16 | 5763 | 6912 |
| Chino mandarín (`zh`) | 12/12 | 11 | 28,119 | 8.612 → 7.940 | 0.00% → 10.92% | 16 | 48276 | 6912 |
| Español (`es`) | 8/8 | 7 | 30,000 | 8.570 → 3.684 | 0.00% → 15.08% | 16 | 4988 | 6912 |
| Francés (`fr`) | 7/7 | 6 | 30,000 | 8.595 → 4.050 | 0.00% → 14.57% | 16 | 5512 | 6912 |
| Alemán (`de`) | 7/7 | 6 | 30,000 | 8.587 → 4.316 | 0.00% → 14.57% | 16 | 4877 | 6912 |
| Ruso (`ru`) | 4/4 | 3 | 30,000 | 8.561 → 4.144 | 0.00% → 13.57% | 16 | 6072 | 6912 |
| Japonés (`ja`) | 6/6 | 5 | 28,316 | 8.562 → 6.275 | 0.00% → 4.02% | 16 | 31024 | 6912 |
| Portugués (`pt`) | 8/8 | 7 | 30,000 | 8.556 → 4.546 | 0.00% → 13.57% | 16 | 5390 | 6912 |
| Italiano (`it`) | 5/5 | 4 | 30,000 | 8.517 → 3.857 | 0.00% → 15.58% | 16 | 4025 | 6912 |
| Árabe (`ar`) | 4/4 | 3 | 30,000 | 8.553 → 3.847 | 0.00% → 16.58% | 16 | 10086 | 6912 |
| Coreano (`ko`) | 5/5 | 4 | 26,928 | 8.584 → 6.791 | 0.00% → 24.08% | 16 | 24755 | 6912 |
| Neerlandés (`nl`) | 4/4 | 3 | 30,000 | 8.587 → 3.785 | 0.50% → 15.58% | 16 | 5398 | 6912 |
| Hindi (`hi`) | 4/4 | 3 | 30,000 | 8.633 → 5.165 | 0.00% → 18.09% | 16 | 7862 | 6912 |
| Bengalí (`bn`) | 4/4 | 3 | 30,000 | 8.563 → 4.334 | 0.00% → 15.08% | 16 | 7899 | 6912 |
| Urdu (`ur`) | 4/4 | 3 | 30,000 | 8.521 → 3.582 | 0.00% → 25.13% | 16 | 7460 | 6603 |
| Turco (`tr`) | 6/7 | 5 | 28,793 | 8.576 → 4.646 | 0.00% → 7.04% | 16 | 4727 | 6912 |
| Polaco (`pl`) | 4/4 | 3 | 30,000 | 8.601 → 4.532 | 0.00% → 13.57% | 16 | 5498 | 6912 |
| Sueco (`sv`) | 7/7 | 6 | 30,000 | 8.554 → 3.889 | 0.00% → 13.57% | 16 | 5339 | 6912 |
| Persa (`fa`) | 4/4 | 3 | 30,000 | 8.599 → 3.824 | 0.00% → 22.11% | 16 | 7147 | 6912 |
| Indonesio (`id`) | 4/4 | 3 | 28,354 | 8.612 → 3.550 | 0.00% → 11.06% | 16 | 4844 | 6912 |
| Vietnamita (`vi`) | 4/4 | 3 | 24,155 | 8.684 → 4.928 | 0.00% → 20.60% | 16 | 4734 | 6897 |
| Griego (`el`) | 6/6 | 5 | 30,000 | 8.573 → 5.019 | 0.00% → 11.56% | 16 | 9065 | 6912 |
| Hebreo (`he`) | 4/4 | 3 | 30,000 | 8.559 → 4.098 | 0.50% → 17.59% | 16 | 8337 | 6912 |
| Ucraniano (`uk`) | 4/5 | 3 | 30,000 | 8.553 → 3.967 | 0.00% → 19.10% | 16 | 6556 | 6912 |
| Rumano (`ro`) | 4/4 | 3 | 30,000 | 8.640 → 4.242 | 0.00% → 15.08% | 16 | 5355 | 6912 |
| Checo (`cs`) | 6/6 | 5 | 30,000 | 8.601 → 5.621 | 0.00% → 11.06% | 16 | 8342 | 6912 |
| Tailandés (`th`) | 4/4 | 3 | 27,236 | 8.601 → 4.570 | 0.00% → 6.03% | 16 | 9349 | 5697 |
| Danés (`da`) | 6/6 | 5 | 30,000 | 8.632 → 4.661 | 0.00% → 10.55% | 16 | 5569 | 6912 |
| Noruego (`no`) | 4/4 | 3 | 30,000 | 8.631 → 3.858 | 0.00% → 17.59% | 16 | 4788 | 6912 |
| Tamil (`ta`) | 4/4 | 3 | 30,000 | 8.555 → 4.713 | 0.00% → 11.06% | 16 | 6356 | 6912 |

## Adquisición rechazada y protección de datos

- `macocu-tr-en-20` (`tr`): `SOURCE_TEXT_TOO_SHORT`. La fuente se excluyó sin rebajar umbrales.
- `macocu-uk-en-10` (`uk`): `SOURCE_QUARANTINE_LIMIT_EXCEEDED`. La fuente se excluyó sin rebajar umbrales.

Las dos exclusiones no se corrigieron relajando filtros: MaCoCu turco no aportó longitud mínima y MaCoCu ucraniano superó el límite de filas malformadas. El resto de las fuentes que rechazaron una ruta/mirror pudieron validarse por una ruta alternativa, de modo que no se cuentan como fallos finales si el evento de adquisición terminó correctamente.

## Motores estadístico y especialista

- El motor estadístico mantuvo la clasificación de perfiles sin cambios frente a la línea base de este holdout (Top-1 y Top-3 con delta cero en todos los idiomas). Sus 275,393 cambios numéricos no se presentan como mejora funcional aceptada.
- El diagnóstico especialista cubrió 30/30 idiomas y 9 capas, con solapamiento entrenamiento/evaluación 0. Aun así, `goldValidation=false`, `humanReviewed=false`, `correctnessAccuracy=null`, `outcome=inconclusive` y `selectionEligible=false`. Se mantiene **sin aceptación** hasta contar con una matriz comparable de casos ordinarios, ambiguos y adversariales que mida salidas lingüísticas correctas.

## Entrenamiento y persistencia

- Motores ejecutados: estadístico, neuronal y especialista.
- Entradas estadísticas: 2,676 registros.
- Neuronal: 881,901 puntos de código y 880,245 ejemplos; 30/30 idiomas con datos nuevos.
- Fuentes de entrenamiento: 138; puntos de código totales de corpus neuronal: 881,901.
- Checkpoint: 66,177,977 bytes, cifrado, persistido en GitHub Actions cache y verificado mediante round-trip; no se persistió checkpoint en texto plano. El destino remoto falló con `remote-push-http-401` y se usó el fallback cifrado de Actions cache.

## CI y corrección de incidencias

- Build, auditoría del registro, pruebas de motores/checkpoints, integración morfosintáctica/semántica/pragmática, adquisición y ledger: **4/4 trabajos de verificación en verde**.
- El ciclo previo había fallado en un test que esperaba 154 obras después de ampliar el inventario a 157; el test del commit actual ya se alineó con el inventario y pasó en el workflow de entrenamiento.
- No se redujeron controles de derechos, calidad de corpus, separación por obra, umbrales de regresión ni aceptación de parámetros.

## Progreso verificable

- **Hito neuronal de predicción de siguiente punto de código:** 30/30 idiomas = **100% de cobertura aceptada de este hito**.
- **Comprensión lingüística integral:** **no acreditada / porcentaje global no asignable** con las métricas actuales. La evaluación Gold independiente no está disponible y el motor especialista sigue inconcluso.
- No convertir el 100% del hito predictivo en 100% del objetivo global de RUNTIME-30.

## Siguiente bloqueo técnico medible

Construir y ejecutar la evaluación especialista independiente (nueve capas; casos ordinarios, ambiguos y adversariales por lengua, con separación de obras/fuentes y evidencia de corrección), y ampliar el holdout predictivo multibloque para comprobar que el cambio no depende de la única ventana de 6,000 puntos de código del ciclo. Priorizar japonés (`ja`: NLL 8.562→6.275, Top-1 4.02%), chino mandarín (`zh`: NLL 8.612→7.940, Top-1 10.92%) y tailandés/turco por sus menores Top-1 (respectivamente 6.03% y 7.04%).

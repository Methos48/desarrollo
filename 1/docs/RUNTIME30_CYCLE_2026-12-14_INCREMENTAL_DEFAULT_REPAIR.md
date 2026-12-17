# RUNTIME-30 — Diagnóstico y reparación del ciclo fallido #49212548999

Fecha: 2026-12-14. Rama: `main`. Run: [#49212548999](https://github.com/Methos48/desarrollo/actions/runs/49212548999). Commit evaluado: `a4e0d1987996d617fe80f705e20daed493c1b329`.

## Diagnóstico verificado

El run fue un evento `push`. El mensaje del commit contenía explícitamente `RUNTIME30-FULL-RETRAIN-120K`; por ello el workflow descartó el checkpoint neuronal anterior como punto de partida para entrenamiento y reconstruyó los tres motores desde la partición aprobada. El checkpoint previo se conservó solo como baseline para la comparación independiente.

El log confirma:

- 185 fuentes reflejadas en el informe del ciclo y cobertura de 30 idiomas. Ese total **no** equivale a 185 fuentes nuevas; el log resumido no permite atribuir altas nuevas por idioma.
- Reconstrucción neuronal de corpus completo, 1.117.652 puntos Unicode seleccionados de un presupuesto de 1.200.000, y 6 épocas solicitadas. El selector interno eligió la época 3; las épocas siguientes mostraron regresiones internas en idiomas específicos y no fueron seleccionadas.
- 415.401 de 416.176 parámetros neuronales cambiaron respecto de la inicialización fresca (todos los 30 adaptadores/embeddings de idioma cambiaron). Este delta demuestra actualizaciones numéricas, no aprendizaje aceptado.
- El candidato obtuvo NLL independiente macro de 3.257201 a 3.279127 (empeoró 0.021926) y Top-1 de 21.1995% a 21.0910% (empeoró 0.1085 puntos porcentuales).
- La puerta `PREPOST_QUALITY_GATE_FAILED` rechazó el candidato porque no todas las métricas independientes de los 30 idiomas estaban libres de regresiones. El checkpoint no se aceptó ni se guardó en la caché del siguiente ciclo.

## Evaluación neuronal independiente por idioma

Mismo holdout de obras completas y misma intersección de vocabulario para ambos modelos. NLL menor es mejor; Top-1 es predicción del siguiente punto de código Unicode, no comprensión lingüística.

| Idioma | NLL antes → después | Top-1 antes → después |
|---|---:|---:|
| Árabe (ar) | 2.9025 → 2.9430 | 25.53% → 24.78% |
| Bengalí (bn) | 3.1707 → 3.2166 | 18.27% → 18.52% |
| Checo (cs) | 3.1323 → 3.1468 | 20.53% → 20.65% |
| Danés (da) | 2.5862 → 2.6490 | 29.41% → 27.41% |
| Alemán (de) | 2.7273 → 2.8095 | 23.28% → 22.90% |
| Griego (el) | 3.3484 → 3.3392 | 17.77% → 18.02% |
| Inglés (en) | 2.7627 → 2.7977 | 20.53% → 23.65% |
| Español (es) | 2.6714 → 2.6615 | 20.28% → 20.90% |
| Persa (fa) | 2.7975 → 2.7816 | 24.53% → 26.16% |
| Francés (fr) | 2.7872 → 2.7592 | 22.90% → 24.91% |
| Hebreo (he) | 2.7932 → 2.8057 | 24.78% → 23.53% |
| Hindi (hi) | 3.3152 → 3.2950 | 23.40% → 23.03% |
| Indonesio (id) | 2.7184 → 2.8064 | 29.16% → 25.03% |
| Italiano (it) | 2.6760 → 2.6900 | 21.53% → 22.28% |
| Japonés (ja) | 5.4938 → 5.4201 | 6.16% → 6.53% |
| Coreano (ko) | 5.2380 → 5.3598 | 23.48% → 23.10% |
| Neerlandés (nl) | 2.6762 → 2.6749 | 24.03% → 25.41% |
| Noruego (no) | 2.7959 → 2.9063 | 27.53% → 25.41% |
| Polaco (pl) | 3.1661 → 3.1585 | 17.40% → 18.40% |
| Portugués (pt) | 2.8861 → 2.8935 | 18.40% → 21.78% |
| Rumano (ro) | 2.9855 → 3.0507 | 23.65% → 21.78% |
| Ruso (ru) | 2.9518 → 2.8999 | 19.27% → 19.02% |
| Sueco (sv) | 2.8120 → 2.8823 | 23.40% → 21.15% |
| Tamil (ta) | 3.3481 → 3.3469 | 19.92% → 20.80% |
| Tailandés (th) | 3.7632 → 3.7001 | 5.51% → 6.88% |
| Turco (tr) | 2.9310 → 2.9098 | 18.52% → 19.65% |
| Ucraniano (uk) | 3.0062 → 2.9676 | 21.30% → 22.31% |
| Urdu (ur) | 2.7616 → 2.8824 | 26.28% → 22.40% |
| Vietnamita (vi) | 3.1217 → 3.1843 | 29.16% → 26.28% |
| Chino mandarín (zh) | 7.3900 → 7.4353 | 10.06% → 10.06% |

## Cambios numéricos de los motores (no aceptados como aprendizaje en este ciclo)

| Motor | Parámetros/rasgos comparados | Cambios | Idiomas con cambios | Interpretación |
|---|---:|---:|---:|---|
| Neuronal | 416,176 | 415,401 | 30/30 | Comparación de parámetros contra inicialización fresca; el baseline previo no era comparable tensor a tensor. Holdout independiente empeoró; rechazado. |
| Estadístico | 460,500 | 103,612 | 3/30 (he, ja, no) | Top-1 independiente se mantuvo en 96.6667%; Top-3 en 100.00%. Sin mejora de exactitud acreditada. |
| Especialista | 217,053 | 29,284 | 5/30 (en, fa, he, ja, no) | Cobertura de rasgos diagnóstica; no equivale a corrección semántica. Hebreo retrocedió en cobertura independiente de rasgos (0.08295 → 0.07677). |

## Decisión del ciclo

- Idiomas con aprendizaje nuevo aceptado: **0/30**.
- Fuentes nuevas acreditadas por idioma: **ninguna contabilizada a partir de este log agregado**. No se infiere novedad a partir del total de fuentes del informe.
- Parámetros modificados: ver tabla; las actualizaciones neuronales se midieron, pero no superaron la evaluación final.
- Regresiones: neural NLL macro y Top-1 macro empeoraron; los deltas por idioma se muestran arriba. Especialista: diagnóstico Hebrew feature coverage empeoró. Estadístico: Top-1/Top-3 se mantuvieron.
- Persistencia: la transacción temporal produjo 7 artefactos (146.035.692 bytes), pero el paso de persistencia de caché y la verificación posterior quedaron omitidos al fallar el gate. No se aceptó checkpoint nuevo.
- Comprensión lingüística profunda acreditada: **0/30**. Este ciclo no se usa para aumentar ese indicador.

## Reparación aplicada en esta revisión

El reentrenamiento completo se mantendrá disponible, pero deja de ser el valor predeterminado al despachar manualmente el workflow:

1. `force_neural_retrain=false` por defecto.
2. `force_full_retrain=false` por defecto.
3. La expansión ordinaria de fuentes sigue el camino incremental que preserva el checkpoint compatible y actualiza únicamente adaptadores de idiomas con fuentes aprobadas realmente nuevas.
4. Los commits solo fuerzan reconstrucción cuando contienen explícitamente los marcadores `RUNTIME30-RETRAIN-NEURAL` o `RUNTIME30-FULL-RETRAIN`.
5. Las puertas `RUNTIME30_REQUIRE_PREPOST_NON_REGRESSION=true` y `RUNTIME30_REQUIRE_NEW_LEARNING=true` permanecen obligatorias. No se relajaron métricas, splits, licencias ni requisitos de cambio numérico.

Se añadió una prueba automatizada que verifica estos valores predeterminados y confirma que las dos puertas de aceptación continúan activas. El siguiente push de esta reparación activa la verificación y el entrenamiento incremental normal, sin marcador de reconstrucción completa. Su resultado se contabilizará solo cuando finalice la evaluación independiente y la persistencia cifrada.

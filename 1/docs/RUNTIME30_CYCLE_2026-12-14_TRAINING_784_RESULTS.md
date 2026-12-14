# RUNTIME-30 — Resultados verificados del ciclo #784

Fecha: 2026-12-14. Rama: `main`. Commit de código: `25779fe9b8d9d47cf4bf3754f667a1b0c74a3fbf`. [Ejecución GitHub Actions #784](https://github.com/Methos48/desarrollo/actions/runs/49219120523).

## Resultado ejecutivo

- Estado del workflow: **SUCCESS**. Todos los pasos de adquisición, entrenamiento, persistencia cifrada y comprobación de ausencia de texto plano completaron correctamente.
- Estado del modelo: `trained-and-runtime-verified`.
- Aceptación lingüística en la tarea medida: **30/30 idiomas (100%)**.
- Alcance exacto: predicción neuronal del siguiente punto de código Unicode en obras completas independientes. No es traducción, análisis sintáctico ni comprensión semántica.
- Holdout: 30/30 idiomas, una obra completa independiente por idioma, cobertura completa y **0 solapamiento** entre fuentes de entrenamiento y evaluación.
- El checkpoint anterior fue invalidado para entrenamiento y comparación porque el registro detectó **una versión de fuente obsoleta** (fuente retirada/cambiada o identidad de licencia modificada). Por ello el ciclo usó una inicialización neuronal nueva y la comparó con el mismo holdout independiente; no reutilizó los pesos obsoletos.

## Adquisición y partición

| Elemento | Resultado |
|---|---:|
| Fuentes CC0/dominio público autorizadas en el registro | 187 |
| Obras adquiridas y validadas | 185 |
| Obras asignadas a entrenamiento | 155 |
| Obras completas reservadas para evaluación independiente | 30 |
| Idiomas con cobertura independiente | 30/30 |
| Solapamiento train/holdout | 0 |
| Mínimo de obras distintas en entrenamiento por idioma | 3 |
| Máximo de obras distintas en entrenamiento por idioma | 17 |

Fuentes de entrenamiento distintas por idioma: `ar`: 3 · `bn`: 3 · `cs`: 5 · `da`: 5 · `de`: 6 · `el`: 5 · `en`: 14 · `es`: 7 · `fa`: 3 · `fr`: 6 · `he`: 5 · `hi`: 3 · `id`: 3 · `it`: 4 · `ja`: 17 · `ko`: 4 · `nl`: 3 · `no`: 6 · `pl`: 3 · `pt`: 7 · `ro`: 3 · `ru`: 3 · `sv`: 6 · `ta`: 3 · `th`: 3 · `tr`: 5 · `uk`: 3 · `ur`: 3 · `vi`: 3 · `zh`: 11.

### Fuentes que no se incorporaron

- `macocu-tr-en-20` (turco): `SOURCE_TEXT_TOO_SHORT`. Tras los controles de dirección nativa, privacidad, calidad, dominio y tamaño de muestra no quedó texto entrenable. Se mantuvieron los filtros.
- `macocu-uk-en-10` (ucraniano): `SOURCE_QUARANTINE_LIMIT_EXCEEDED`. El número de filas malformadas superó el límite explícito de cuarentena. La fuente quedó rechazada.

Ninguna de las dos fuentes se contabiliza como adquirida o aprendida. Ambos idiomas conservaron otras fuentes y un holdout independiente.

## Motor neuronal: mejora independiente aceptada

| Métrica | Antes | Después | Cambio |
|---|---:|---:|---:|
| NLL macro (menor es mejor) | 6.092337 | 3.725551 | -2.366787 |
| Top-1 macro de siguiente punto Unicode | 0.1044% | 16.9493% | +16.8449 puntos porcentuales |

Las dos métricas mejoraron en **30/30 idiomas**; regresiones: **0**. El resumen independiente de aceptación registra `acceptedLanguageCount=30`, `targetLanguageCount=30`, `acceptedCoveragePercent=100`.

### Resultados antes/después por idioma

NLL menor es mejor. Top-1 es la proporción de objetivos de siguiente punto de código predichos correctamente sobre el holdout independiente. Los valores Top-1 se muestran como porcentajes.

| Idioma | NLL antes → después | Top-1 antes → después | Parámetros de adaptador modificados |
|---|---:|---:|---:|
| Árabe (`ar`) | 5.5707 → 3.2182 | 0.00% → 23.90% | 32 |
| Bengalí (`bn`) | 5.5497 → 3.5584 | 0.38% → 17.02% | 32 |
| Checo (`cs`) | 6.0295 → 3.8224 | 0.00% → 14.52% | 32 |
| Danés (`da`) | 6.0369 → 3.2487 | 0.25% → 17.15% | 32 |
| Alemán (`de`) | 5.9780 → 3.3571 | 0.00% → 16.77% | 32 |
| Griego (`el`) | 5.8177 → 3.7741 | 0.00% → 12.02% | 32 |
| Inglés (`en`) | 6.0106 → 3.2651 | 0.00% → 16.77% | 32 |
| Español (`es`) | 6.0638 → 2.9995 | 0.00% → 18.40% | 32 |
| Persa (`fa`) | 5.6169 → 3.0263 | 0.00% → 22.28% | 32 |
| Francés (`fr`) | 6.0078 → 3.2630 | 0.00% → 19.52% | 32 |
| Hebreo (`he`) | 5.5203 → 3.0573 | 0.00% → 21.90% | 32 |
| Hindi (`hi`) | 5.5362 → 3.6543 | 0.00% → 20.40% | 32 |
| Indonesio (`id`) | 6.0599 → 3.1193 | 0.00% → 20.30% | 32 |
| Italiano (`it`) | 6.0674 → 3.1165 | 0.00% → 16.90% | 32 |
| Japonés (`ja`) | 8.2044 → 6.1086 | 0.00% → 4.67% | 32 |
| Coreano (`ko`) | 8.3965 → 6.2846 | 0.13% → 22.28% | 32 |
| Neerlandés (`nl`) | 6.0622 → 3.0981 | 0.00% → 17.90% | 32 |
| Noruego (`no`) | 6.0349 → 3.4518 | 0.00% → 18.40% | 32 |
| Polaco (`pl`) | 5.9706 → 3.6319 | 0.00% → 12.52% | 32 |
| Portugués (`pt`) | 6.0581 → 3.4378 | 0.00% → 14.02% | 32 |
| Rumano (`ro`) | 6.0347 → 3.4433 | 0.00% → 20.28% | 32 |
| Ruso (`ru`) | 5.6507 → 3.3341 | 1.50% → 16.77% | 32 |
| Sueco (`sv`) | 5.9950 → 3.2314 | 0.13% → 18.15% | 32 |
| Tamil (`ta`) | 5.5056 → 3.6955 | 0.25% → 15.89% | 32 |
| Tailandés (`th`) | 5.6102 → 3.9300 | 0.38% → 6.01% | 32 |
| Turco (`tr`) | 6.0543 → 3.8072 | 0.00% → 9.64% | 32 |
| Ucraniano (`uk`) | 5.6186 → 3.5194 | 0.13% → 15.77% | 32 |
| Urdu (`ur`) | 5.5754 → 3.1387 | 0.00% → 25.53% | 32 |
| Vietnamita (`vi`) | 5.9918 → 3.7732 | 0.00% → 23.53% | 32 |
| Chino mandarín (`zh`) | 8.1416 → 7.4009 | 0.00% → 9.29% | 32 |

### Cambios numéricos neuronales

- Parámetros comparados: 328,751.
- Parámetros modificados: 328,009; sin cambios: 742.
- Idiomas con adaptador/parámetros modificados: 30/30.
- Delta absoluto total: 3399.434131; L2: 26.587202.
- Entrenamiento: 625.953 ejemplos, una época registrada, vocabulario de 5.039 unidades y dimensión 32.

El cambio numérico está comprobado contra el checkpoint de entrenamiento generado desde la inicialización de este ciclo; la aceptación se basa en las métricas independientes por idioma, no en el recuento de ejemplos ni en el delta de pesos por sí solo.

## Motor estadístico

- Rasgos/registros comparados: 240,539; modificados: 160,897; idiomas con cambios: 30/30.
- Top-1 independiente permaneció en 96.6667%; Top-3 permaneció en 100.00%.
- El margen medio Top-1 subió de 1.558159 a 1.803297, pero los criterios de aceptación lingüística del motor estadístico exigen mejora en Top-1 o Top-3, no solamente mayor margen.

**Idiomas estadísticos aceptados por mejora independiente de exactitud: 0/30.** Los parámetros modificados no se cuentan como aprendizaje estadístico aceptado.

## Motor especialista

- Rasgos/contadores comparados: 204,636; cambios: 204,636; idiomas con cambios: 30/30.
- Cobertura media de rasgos independientes: 0.056335 → 0.080617.
- Cobertura media cruzada entre fuentes: 0.000000 → 0.071614.
- Evaluación: diagnóstico distribucional auto-supervisado sobre 30 fuentes separadas del entrenamiento, nueve capas. `goldValidation=false`, `humanReviewed=false`, exactitud de corrección/interpretación no disponible.

Los cambios especialistas no se contabilizan como comprensión ni como aprendizaje lingüístico Gold. Comprensión profunda acreditada por este ciclo: **0/30**.

## Persistencia y privacidad

- Destino: `encrypted-actions-cache`.
- Checkpoint cifrado: 55,586,475 bytes.
- Round-trip de cifrado/descifrado verificado: `true`.
- Checkpoint en texto plano persistido: `false`.
- El almacén remoto falló con HTTP 401 en la lectura de metadatos; se usó el fallback de GitHub Actions cache cifrado. Los pasos posteriores de persistencia de caché y ausencia de texto plano completaron correctamente.

## Decisión del ciclo

- **Aprendizaje neuronal aceptado:** 30/30 idiomas, exclusivamente para predicción de siguiente punto Unicode.
- **Aprendizaje estadístico aceptado:** 0/30.
- **Aprendizaje especialista aceptado como comprensión:** 0/30.
- **Comprensión lingüística profunda acreditada:** 0/30.
- **Regresiones en las métricas neuronales aceptadas:** 0.
- **Checkpoint:** guardado únicamente cifrado, round-trip verificado.

Este resultado demuestra una mejora real del motor neuronal propio en una tarea lingüística limitada y medible. No autoriza afirmar comprensión profunda ni sustituye evaluaciones Gold de morfología, sintaxis, semántica, pragmática, idiomaticidad y cultura.

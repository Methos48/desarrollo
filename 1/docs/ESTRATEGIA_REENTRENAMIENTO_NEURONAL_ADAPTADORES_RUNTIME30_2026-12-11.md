# RUNTIME-30 — actualización neuronal conservadora mediante adaptadores (2026-12-11)

## Resultado que motiva el cambio

El reentrenamiento completo del 11 de diciembre consumió 882.704 puntos de código de 126 obras de entrenamiento en 30 idiomas, con 16 dimensiones, 256 negativos y tres épocas. En el mismo holdout independiente y vocabulario común, la pérdida media macro subió de 4,1417317 a 4,4412511, mientras Top-1 subió de 15,0802 % a 15,6046 %. El gate rechazó el checkpoint; el baseline anterior quedó sin reemplazo.

El ciclo previo de reconstrucción completa también había fallado en comparabilidad de calidad. No se debe inferir que más épocas o más datos por sí solos solucionarán el problema.

## Próximo experimento controlado

Se activa `RUNTIME30_FORCE_NEURAL_RETRAIN` sin activar `RUNTIME30_FORCE_FULL_RETRAIN`. Cuando el checkpoint base compatible está disponible, el trainer reproduce las obras autorizadas y actualiza únicamente `languageEmbeddings`; congela `embeddings`, `positionEmbeddings`, `outputWeights` y `outputBias`. Usa la tasa efectiva de adaptadores configurada en el trainer, y el holdout interno por idioma puede conservar, revertir o dejar intacto cada adaptador.

El workflow acepta el marcador de commit `RUNTIME30-RETRAIN-NEURAL-120K` para aumentar el presupuesto de adquisición a 120.000 puntos de código por idioma, sin forzar la reconstrucción completa de los tres motores. `RUNTIME30-UNBLOCK-STALE-RUN` permite que el nuevo push sustituya los runners de entrenamiento obsoletos de la misma rama.

## Gates y límites

- El holdout de obras completas sigue excluido de entrenamiento y selección de adaptadores.
- Los 30 idiomas se comparan con la misma intersección de vocabulario y los mismos ejemplos elegibles.
- El control independiente debe aprobar NLL y Top-1 según la política existente; no se reduce ni se elimina.
- Si ningún adaptador incorpora actualizaciones útiles, el guard `NO_NEW_LEARNING_APPLIED` debe fallar y el baseline permanece intacto.
- El checkpoint solo se persiste tras cifrado y round-trip verificado. Los artefactos temporales y el texto fuente no se suben en claro.

Esta ruta no certifica comprensión semántica ni exactitud lingüística. La mejora solo se podrá declarar si el run informa actualizaciones retenidas y el holdout independiente no regresa.


## Corrección posterior al workflow #651 — 2026-12-12

El workflow de entrenamiento #651 (`48998747362`) completó adquisición, auditoría de fuentes, compilación, pruebas, partición y validación de fugas, pero no promovió checkpoint. La partición registró 168 obras adquiridas, 138 obras de entrenamiento, 30 obras completas reservadas y cero fugas. El checkpoint neuronal previo ya contenía 137 de las 138 fuentes de entrenamiento. El modo de replay intentó recalibrar 30 adaptadores, aunque solo había una fuente realmente nueva frente al checkpoint; faltaban bloques de calibración internos procedentes de fuentes nuevas para los 30 idiomas y se produjo `NEURAL_ADAPTER_HOLDOUT_NEW_SOURCE_MISSING`.

No se modifica ni se debilita el selector de adaptadores. La comparación por fuente nueva sigue siendo obligatoria para las actualizaciones incrementales.

### Semántica corregida

- `RUNTIME30_FORCE_NEURAL_RETRAIN=true` invalida el checkpoint neuronal previo como inicialización y reconstruye todos los parámetros neuronales desde la partición de entrenamiento autorizada actual.
- El checkpoint previo se conserva únicamente como baseline de evaluación pre/post; no se mezcla con los pesos recién inicializados ni se cuentan sus fuentes reproducidas como aprendizaje nuevo.
- Los motores estadístico y especialista conservan su ruta normal de delta/reutilización. Solo `RUNTIME30_FORCE_FULL_RETRAIN` fuerza la reconstrucción de los tres motores.
- Las actualizaciones incrementales de adaptadores siguen permitidas únicamente cuando existen fuentes nuevas suficientes, holdout interno de la misma fuente y selección sin regresiones.

Esta corrección soluciona el bloqueo de alcance entre replay incremental y reconstrucción neuronal; por sí sola no acredita aprendizaje. La aceptación del próximo ciclo depende de cambios numéricos verificables en los parámetros y de evaluación independiente pre/post por idioma, sin regresiones y con las 30 particiones de holdout disjuntas.
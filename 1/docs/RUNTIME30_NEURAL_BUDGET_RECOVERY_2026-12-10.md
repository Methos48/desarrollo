# RUNTIME-30 — ajuste de coste del entrenamiento neuronal

**Fecha:** 2026-12-10  
**Repositorio:** `Methos48/desarrollo` · rama `main` · carpeta `1/`

## Motivo del ajuste

La ejecución #342 seguía ocupando el único turno del grupo de concurrencia durante la fase de adquisición/entrenamiento, mientras que la #343 estaba pendiente. No había publicado un reporte final ni un checkpoint nuevo. La verificación #699 del commit `2111dc4` terminó correctamente en sus cuatro grupos; sus suites reportaron 250 pruebas aprobadas y cero fallos.

El presupuesto del primer entrenamiento neuronal completo era de 600.000 puntos de código, distribuido entre las 30 lenguas. Para reducir el tiempo de la fase de gradientes sin saltarse la adquisición de corpus ni el entrenamiento de los otros motores, se baja a 300.000 puntos en un rebuild limpio.

## Cambio aplicado

- Presupuesto neuronal inicial: **300.000 puntos Unicode** en lugar de 600.000.
- Distribución: balance primero por idioma y después por obra; hasta 10.000 puntos por idioma cuando los 30 idiomas están presentes y el presupuesto completo puede asignarse.
- Épocas: se mantienen **3**.
- Vocabulario base: se mantienen hasta **8.192** clases.
- Objetivo de entrenamiento: se mantiene importance-corrected sampled softmax con 256 negativos deterministas por objetivo, más la clase positiva.
- Holdout neuronal: permanece separado; la evaluación sigue siendo softmax exacta sobre todo el vocabulario.
- Obra completa de holdout: continúa excluida de los motores estadístico, neuronal y especialista cuando hay al menos dos obras adquiridas para ese idioma.
- Motores estadístico y especialista: no reducen su presupuesto por este cambio; siguen procesando la partición de entrenamiento completa de las fuentes aprobadas.

El menor presupuesto reduce aproximadamente a la mitad el número máximo de ejemplos neuronales procesados por época/actualización respecto al ajuste anterior; es una reducción de trabajo previsto, **no una medición de aceleración de reloj**. No se atribuye mejora de calidad hasta observar las métricas independientes.

## Control de integridad y licencias

No se añade ni cambia ninguna fuente de la allowlist. La auditoría individual de licencia/dominio público, jurisdicción, procedencia, integridad, hash, normalización y deduplicación sigue siendo obligatoria. No se incorporan código, pesos ni modelos de terceros. Los checkpoints se mantienen fuera del repositorio y protegidos mediante el ciclo privado cifrado.

## Ejecuciones y cola

- #342 (`48456313336`, commit `ce0936d`): seguía en `in_progress` en el paso 11 al inspeccionarse; no había resultado final ni artefacto.
- #343 (`48459363902`, commit `2111dc4`): pendiente en el mismo grupo de concurrencia.
- #699 (`48459363921`, commit `2111dc4`): terminó `success`, cuatro grupos aprobados.
- El commit que introduce este ajuste conserva la reconstrucción completa de los tres motores con los marcadores `RUNTIME30-FULL-RETRAIN` y `RUNTIME30-RETRAIN-NEURAL`. No usa el marcador de cancelación del runner: no cancela deliberadamente #342; la nueva ejecución reemplazará la ejecución pendiente anterior conforme al grupo de concurrencia del workflow.

## Criterio de éxito del siguiente ciclo

El siguiente ciclo debe informar, sin datos sensibles ni texto de corpus:
1. Obras realmente adquiridas y validadas de las 156 allowlisted, separadas por idioma.
2. Obras que se usaron para entrenar y las reservadas como holdout completo.
3. Registros estadísticos, ejemplos neuronales y documentos especialista nuevos por motor.
4. Cobertura de los 30 idiomas en el entrenamiento neuronal.
5. NLL exacta/Top-1 antes y después sobre la misma partición holdout, con desglose por idioma; la NLL sampled-softmax de entrenamiento no se compara con la NLL exacta de evaluación.
6. SHA del bundle cifrado, lectura de vuelta verificada y ausencia de checkpoint/texto plano en Git o artefactos públicos.

**Estado:** código y prueba de presupuesto actualizados; adquisición/aprendizaje del nuevo ciclo todavía no acreditados.


## Segunda reducción del coste de evaluación exacta — 2026-12-10

La inspección del evaluador confirmó que el holdout neuronal calcula softmax exacta sobre todas las clases del vocabulario (hasta 8.192) para cada posición de carácter. El flujo mantenía dos pasadas grandes: diagnóstico interno de las obras usadas para entrenar y evaluación de obras completas reservadas fuera del entrenamiento. A 60.000 posiciones por pasada, el coste de CPU de la evaluación era alto, aunque el tamaño del modelo fuese pequeño.

Se ajustan ambos presupuestos de evaluación a **24.000 puntos de código por pasada** (hasta 800 por idioma con 30 idiomas presentes). La obra completa independiente sigue reservada por idioma; no se sustituye por una partición de entrenamiento ni se permite solapamiento de IDs. Se mantiene softmax exacta sobre todo el vocabulario, el desglose por idioma y la cobertura de 30 tags. El holdout exacto no se convierte a sampled softmax.

Esto reduce en un 60% las posiciones evaluadas en cada una de esas dos pasadas, no significa una mejora del 60% en tiempo total: no se ha realizado todavía un benchmark de reloj. La muestra es menor y sus métricas pueden tener más variación; el reporte conserva los conteos reales y no presenta la comparación como prueba Gold o comprensión semántica.

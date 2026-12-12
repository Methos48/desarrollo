# RUNTIME-30 — ensayo de reconstrucción de capacidad neuronal 16D / vocabulario 8.192

**Fecha:** 11-12-2026  
**Activación:** commit marcado `RUNTIME30-FULL-RETRAIN-120K`.

## Motivo

Los ciclos de adquisición de los commits `0234af4f` y `080938cc` validaron las 156 fuentes autorizadas y particionaron 126 obras de entrenamiento y 30 obras completas de holdout, con cobertura de 30 idiomas y cero solapamiento. No produjeron aprendizaje nuevo: el checkpoint ya contenía las mismas versiones de fuentes y los tres motores fueron reutilizados. La guarda `NO_NEW_LEARNING_APPLIED` rechazó correctamente esos ciclos.

El replay adaptador a escala 0,5 modificó internamente candidatos, pero ninguno de los 30 adaptadores superó simultáneamente los umbrales de NLL y Top-1; los 30 fueron revertidos. Los criterios no se relajarán.

## Ensayo siguiente

Se ejecutará una reconstrucción completa, sin inicializar los pesos con los modelos anteriores:

- modelo neuronal inicializado desde cero con dimensión de embedding **16**;
- límite de vocabulario neuronal **8.192**;
- tasa inicial **0,00125**, tres épocas controladas y presupuesto de adquisición de hasta **120.000 puntos de código por idioma**;
- reconstrucción de los motores estadístico, neuronal y especialista de nueve capas;
- solo fuentes CC0/dominio público exactas de la allowlist vigente;
- 30 obras completas independientes reservadas para evaluación, sin compartirlas con los 126 documentos de entrenamiento;
- el checkpoint neuronal anterior se conserva exclusivamente como baseline de evaluación pre/post, no como pesos iniciales.

## Aceptación

No se acepta por terminar épocas ni por procesar ejemplos. El nuevo checkpoint solo puede persistirse si los deltas exactos demuestran cambios reales, las evaluaciones independientes cubren los 30 idiomas con cero solapamientos, no hay regresiones pareadas y se superan las pruebas de compilación, integración, cifrado y restauración.

Si un idioma empeora en alguna métrica pareada requerida, el candidato completo se rechaza. El checkpoint anterior sigue siendo el estado operativo. Este documento describe el experimento previsto; no afirma que ya se haya ejecutado ni que haya mejorado la capacidad.

## Corrección de representación contextual antes de entrenar — 2026-12-11

Antes de lanzar la reconstrucción se detectó un error en el forward pass v4: embeddings de carácter y posición se sumaban por separado, por lo que el contexto era invariante a permutaciones de los mismos caracteres para una longitud dada. Esa arquitectura no representaba el orden real de la secuencia.

El full retrain debe usar ahora:
- schema runtime30-position-gated-char-context-v5 / versión neuronal 0.6.0;
- gate por dimensión tokenEmbedding × (1 + positionGate);
- gradientes acoplados a identidad del token y distancia relativa;
- misma composición en entrenamiento, predicción y evaluación;
- v4 conservado únicamente como baseline legible y evaluable con su fórmula antigua;
- incompatibilidad explícita entre pesos v4 y entrenamiento v5.

Se añadieron pruebas que exigen predicciones diferentes para ab y ba, y que comprueban que un checkpoint v4 no se puede reanudar como pesos de v5. La reconstrucción con los 900k puntos de código equilibrados y 30 obras de holdout solo debe comenzar después de que build, pruebas y CI de este cambio pasen. Ningún peso v4 se adapta ni se reutiliza como punto inicial de v5.

### Corrección adicional de SGD para caracteres repetidos — 2026-12-11

La retropropagación v5 acumula ahora todas las contribuciones de las posiciones donde aparece el mismo carácter antes de actualizar su embedding compartido. La compuerta de cada distancia se actualiza por separado usando el embedding anterior a la actualización del ejemplo. Esto evita que el orden del bucle de contexto cambie el gradiente aplicado a un carácter repetido y hace que la actualización corresponda a la suma de derivadas del forward pass.

Se reutilizan buffers acotados por vocabulario y ventana; el trabajo adicional no crea un array por carácter de corpus ni aumenta el límite de ejemplos. Una prueba con una secuencia repetitiva de 16 caracteres comprueba 30 predicciones de entrenamiento (dos épocas), finitud de embeddings y gates, y deltas reales en ambos tensores.

# RUNTIME-30 — corrección del contador de ejemplos en replay neuronal (2026-12-11)

## Problema

El modo `language-adapters-only` permite reproducir documentos de fuentes autorizadas ya presentes en un checkpoint para recalibrar exclusivamente los vectores por idioma. El motor conservaba el contador de ejemplos del baseline y además añadía otra vez todos los ejemplos reproducidos. En ciclos sucesivos esto podía inflar el límite acumulado de 2.000.000 de ejemplos sin incorporar ninguna fuente nueva.

## Corrección

El ledger ahora cuenta ejemplos únicamente para segmentos cuyo `sourceId` no está ya registrado en el checkpoint. Una repetición exacta de fuentes existentes no aumenta `training.examples`; una repetición mixta suma solamente las fuentes/versiones nuevas. La cantidad de ejemplos efectivamente procesados sí incluye ejemplos nuevos y reproducidos. El reporte conserva por separado fuentes nuevas, fuentes reproducidas y actualizaciones de adaptadores retenidas; un replay útil no queda etiquetado como ciclo sin aprendizaje.

## Regresiones cubiertas

- Replay de las mismas fuentes en modo adaptador: `sourceIds` y contador de ejemplos únicos permanecen estables.
- Replay mixto con una fuente nueva: solo el segmento de la fuente nueva incrementa el contador.
- Los tensores compartidos continúan congelados en modo `language-adapters-only`.

Esto no modifica el gate de calidad ni autoriza repetir fuentes fuera de la allowlist. El resultado neuronal debe superar el holdout independiente antes de sustituir el baseline.

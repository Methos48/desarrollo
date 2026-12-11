# RUNTIME-30 — muestreo Common Voice por frases completas (2026-12-11)

## Evidencia

Se revisaron seis archivos `sentence-collector.txt` ya fijados por commit y Git blob en el manifiesto autorizado: indonesio, griego, japonés, coreano, ucraniano y chino mandarín. La auditoría fue agregada y no copió frases ni contenido a logs.

| Idioma | Líneas | Duplicados exactos | Menos de 20 puntos | Letras en escritura esperada |
|---|---:|---:|---:|---:|
| Indonesio | 6.239 | 0 | 8,2 % | 100,00 % |
| Griego | 6.461 | 0 | 13,2 % | 99,99 % |
| Japonés | 9.469 | 0 | 56,0 % | 99,38 % |
| Coreano | 6.408 | 0 | 15,5 % | 100,00 % |
| Ucraniano | 23.460 | 0 | 10,5 % | 99,84 % |
| Chino mandarín | 541 | 0 | 56,6 % | 99,98 % |

En estas seis muestras no hubo coincidencias en detectores simples de correo,
teléfono, URL o dirección IPv4. Son detectores heurísticos, no una certificación
de privacidad ni una auditoría de los 30 idiomas.

## Cambio

Cada archivo Common Voice es un registro por línea. El muestreo anterior
seleccionaba ocho ventanas de puntos de código y podía cortar las frases al
principio o al final de cada ventana. Se añadió `sampleRuntime30SentenceLinesEvenly`:
elige líneas completas distribuidas por todo el archivo, conserva el orden y
el texto original de las frases seleccionadas, normaliza CRLF/CR a LF y respeta
el presupuesto Unicode por fuente.

La ruta solo se aplica a `common-voice-sentence-collector`. El muestreo de
libros, OCR, MaCoCu y otros corpus continuos permanece sin cambios. No se
introdujo un mínimo genérico de longitud: en japonés y chino se observó una
fracción alta de frases cortas, por lo que descartarlas sin evaluación podría
reducir indebidamente la cobertura.

## Validación

Se añadieron pruebas que exigen que cada línea seleccionada sea una línea
original completa, que el muestreo cubra principio y final del archivo, que
los intervalos sean uniformes y que nunca exceda el presupuesto de puntos de
código. Otra prueba valida archivos pequeños, CRLF y argumentos inválidos.

Esta modificación mejora la integridad de los ejemplos de Common Voice. No
cuenta frases como aprendizaje ni atribuye mejora neuronal/estadística hasta
que la nueva muestra se entrene y supere la evaluación antes/después.

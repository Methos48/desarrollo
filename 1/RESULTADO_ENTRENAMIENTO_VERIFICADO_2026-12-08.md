# RUNTIME-30 — Evidencia del ciclo privado de entrenamiento del 2026-12-08

## Identificación y alcance

- Repositorio: `Methos48/desarrollo`
- Rama inspeccionada: `main`
- HEAD inspeccionado después del ciclo: `e82517bce801171e3a2e553bf1f622a504825a7f`
- Ejecución privada de entrenamiento: [GitHub Actions #48057799242](https://github.com/Methos48/desarrollo/actions/runs/48057799242)
- Commit sobre el que se ejecutó el entrenamiento: `b576ba9406cbbead6cf7118eebe14dc2106be9af`
- Resultado del job `verify-and-train`: `success`

Este registro distingue la ejecución de entrenamiento observada de la verificación técnica posterior ejecutada en el HEAD actual de `main`. No afirma que el entrenamiento se haya repetido automáticamente sobre el HEAD posterior.

## Evidencia extraída del log del job

El evento `training-summary-ready` informó:

| Indicador | Resultado observado |
|---|---:|
| Estado | `trained-and-runtime-verified` |
| Idiomas base entrenados | 30 |
| Fuentes/documentos de origen | 150 |
| Documentos procesados por el especialista | 1.800 |
| Registros usados por el entrenamiento estadístico | 1.800 |
| Ejemplos de entrenamiento neuronal | 37.800 |
| Puntos de código usados por el entrenamiento neuronal | 39.600 |
| Idiomas del bundle de motores verificados | 30 |
| Capas del especialista | 9 |
| Variantes con sondeos neuronales | 18 |
| Variantes con sondeos del especialista | 18 |
| Variantes entrenadas independientemente | 0 |
| Validación Gold independiente | No |

El evento de persistencia informó:

- Destino: caché cifrada de GitHub Actions.
- Tamaño del conjunto cifrado: 37.660.985 bytes.
- Cifrado: sí.
- Persistencia de checkpoint en texto plano: no.
- Verificación de recuperación de ida y vuelta: sí.
- Motivo de fallback: el almacenamiento remoto respondió HTTP 401.

El job terminó correctamente después de guardar la caché cifrada. No se encontró un artefacto de workflow descargable separado; la evidencia anterior procede del log del job y no de un artefacto público con textos o checkpoints.

## Qué demuestra y qué no demuestra

**Demuestra para ese ciclo y commit:**

1. Ejecución efectiva de los tres frentes de entrenamiento registrados: perfil estadístico, predictor neuronal de siguiente punto de código y preentrenamiento especialista autosupervisado de nueve capas.
2. Cobertura de entrenamiento de los 30 idiomas base.
3. Verificación de los 30 idiomas en el bundle de motores.
4. Sondeos adicionales en 18 variantes regionales.
5. Persistencia temporal cifrada y restauración verificadas en la caché de Actions.

**No demuestra:**

1. Comprensión semántica general, sintaxis correcta o pragmática humana.
2. Exactitud, precisión, cobertura o calibración de comprensión con un conjunto Gold independiente.
3. Entrenamiento independiente de variantes regionales.
4. Persistencia remota fuera de la caché de Actions.
5. Que el ciclo se haya ejecutado sobre el HEAD posterior `e82517bce801171e3a2e553bf1f622a504825a7f`.

## Próximas prioridades técnicas

1. Crear y mantener evaluación independiente por idioma y dimensión, sin reutilizar ejemplos de entrenamiento.
2. Conseguir anotaciones humanas verificables para semántica, sintaxis, idiomaticidad y pragmática.
3. Medir por idioma exactitud, precisión, cobertura, abstención, contradicciones y generalización.
4. Separar las métricas de predicción neuronal de las métricas de comprensión lingüística.
5. Resolver el HTTP 401 del almacenamiento remoto sin reducir el cifrado ni exponer checkpoints.
6. Repetir un ciclo de entrenamiento sobre el HEAD actual de `main` y conservar su evidencia verificable.

## Regla de estado

Los 30 idiomas pueden contabilizarse como entrenados en el ciclo identificado arriba. Ninguno debe marcarse como idioma con comprensión independiente demostrada hasta que supere la evaluación independiente y los criterios humanos establecidos.

## Correcciones de comprensión y evaluación — 2026-12-08

Cambios integrados posteriormente en `main`:

1. **Evaluación Gold con abstención explícita.** `LanguageGoldObservation` admite respuestas emitidas y abstenciones explícitas sin valor predicho. El evaluador distingue abstención de respuesta incorrecta y de observación ausente.
2. **Métricas ampliadas por idioma y dimensión.** El resultado incluye precisión exact-match sobre predicciones emitidas, recall sobre todos los casos Gold, F1 y tasa de abstención, además de accuracy, cobertura y exactAgreement. Las abstenciones y salidas ausentes reducen cobertura/recall; los casos extra penalizan precisión; la puerta de calidad no pasa con abstenciones.
3. **Regresión de seguridad.** Se rechaza una observación marcada como abstención si incluye un valor predicho oculto.
4. **Cobertura de revisión humana.** Se añadió explícitamente la dimensión `idiom` al kit de validación humana. El tamaño de la matriz y el contador de dimensiones se derivan ahora de la lista de dimensiones, no de un número fijo.

Pruebas nuevas: abstención frente a respuesta incorrecta, cálculo de precisión/recall/F1/cobertura, y rechazo de valores asociados a abstenciones. La verificación de GitHub Actions `48063786114` terminó en `success` para el commit `f7550315f374e0c17f095e79b16a1ff345d941ab`; sus cuatro jobs pasaron. El commit posterior `b77e36df4103024f143aa741b930373c542c965a` solo actualizó el texto descriptivo de un test y tenía una nueva verificación en cola al registrar este documento.

## Entrenamiento siguiente

La ejecución de entrenamiento `48063320687` había superado auditoría del registro autorizado, build, regresiones de motores y ciclo de checkpoints cifrados; su paso de adquisición/entrenamiento seguía activo. Una ejecución posterior quedó en cola para recoger los cambios de `main`. No se atribuyen nuevas cifras de entrenamiento hasta que el job emita su informe final y verifique la persistencia cifrada.

## Alcance de las métricas

Las métricas nuevas son un mecanismo de medición, no evidencia de comprensión por sí solas. Para declarar resultados independientes todavía hacen falta paquetes Gold auténticos, independientes de entrenamiento, revisados por personas competentes y adjudicados. La revisión humana del kit tampoco certifica por sí sola la identidad o competencia de los revisores.

## Corrección del reparto neuronal entre los 30 idiomas — 2026-12-08

Se corrigió un sesgo del muestreador de entrenamiento neuronal: antes repartía el presupuesto total por fuente individual. Como el registro autorizado contiene entre 2 y 15 fuentes por idioma, ese método podía asignar mucho más cómputo a idiomas con más obras y dejar en desventaja a idiomas con pocas fuentes.

El nuevo orden de asignación es:
1. repartir el presupuesto disponible entre los idiomas presentes en el lote;
2. repartir el presupuesto de cada idioma entre sus fuentes autorizadas;
3. repartir el presupuesto de cada fuente entre sus bloques/documentos;
4. conservar ventanas contiguas, límites Unicode y la identidad de cada fuente.

Se rechaza una identidad de fuente que aparezca asociada a más de un idioma, y se exige presupuesto suficiente para representar cada fuente sin eliminar idiomas silenciosamente. La política de muestreo queda reflejada en el informe de entrenamiento. Se añadieron pruebas con dos idiomas y distinta cantidad de fuentes, además de conflicto de idioma por fuente.

Esta corrección mejora la equidad del uso del presupuesto; no equivale a igualar la calidad, diversidad, cantidad de texto disponible ni comprensión lingüística. La evaluación Gold independiente sigue siendo necesaria. El motor neuronal continúa siendo un predictor del siguiente punto de código, no un modelo de comprensión semántica abierta.

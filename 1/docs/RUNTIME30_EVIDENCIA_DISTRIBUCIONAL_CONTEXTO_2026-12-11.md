# RUNTIME-30 — evidencia distribucional con contexto externo (2026-12-11)

## Corrección funcional

El adaptador especialista recibía contexto anterior y posterior y lo pasaba al runtime lingüístico basado en recursos revisados, pero el preentrenamiento distribucional calculaba sus hashes únicamente sobre `request.text`. La parte autosupervisada no observaba por tanto las relaciones de coocurrencia que aparecían fuera del fragmento.

Ahora calcula dos vistas separadas: (1) características observadas en el fragmento seleccionado y (2) hashes adicionales que aparecen solo al incorporar contexto aceptado dentro del límite configurado. Las métricas de contexto se exponen por separado, no amplían el span de evidencia del fragmento y no pueden cambiar por sí solas `abstained` a `candidate`. Si el contexto supera el límite, se descarta por completo para esta vista.

## Protección de atribución

- `featureHashes` y las métricas previas continúan describiendo exclusivamente el texto seleccionado.
- `contextualEvidence.matchedFeatureHashes` contiene solo coincidencias de contexto que no estaban presentes en el fragmento.
- El span del evidence sigue siendo `[0, request.text.length]`.
- Las coincidencias contextuales permanecen provisionales, no son análisis ni hechos revisados.

## Validación

Se agregaron pruebas para (a) demostrar que el contexto añade hashes observables sin cambiar las métricas o el estado del fragmento, (b) verificar el span del objetivo y (c) descartar contextos vacíos o que excedan el límite.

## Optimización del pipeline

El workflow de entrenamiento ejecuta ahora el subconjunto crítico de pruebas de replay, checkpoint, especialista y adquisición. La suite completa de motores e integración sigue ejecutándose en paralelo en `runtime30.yml` y conserva sus gates. Esto evita repetir toda la suite de 225 pruebas antes de cada entrenamiento costoso.

El checkpoint de preentrenamiento sigue siendo privado y limitado a fuentes CC0/dominio público ya autorizadas. No se añaden ejemplos de terceros ni se promueven borradores pendientes.

## Ajuste de contrato textual

La explicación de la evidencia distribucional conserva explícitamente la frase `not a validated ... parse`, para que los consumidores y las pruebas puedan reconocer que una coincidencia autosupervisada no es un análisis lingüístico validado.

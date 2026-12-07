# RUNTIME-30 — operación de adquisición y entrenamiento autorizado

Fecha de revisión: 2026-12-07  
Repositorio de desarrollo: `Methos48/desarrollo`  
Rama: `main`  
Área: `1/`

## Estado real de automatización

- `.github/workflows/runtime30.yml` valida build, políticas de corpus, catálogo de idiomas, motores y regresiones. No es un ciclo de entrenamiento persistente.
- `.github/workflows/runtime30-authorized-training.yml` es un workflow **manual** (`workflow_dispatch`). Audita la allowlist, ejecuta las regresiones y después invoca `scripts/run-runtime30-private-training-cycle.mjs`.
- No hay actualmente un workflow de entrenamiento diario ni un workflow llamado `area-1-runtime30-licensed-literature-training.yml` en este repositorio. No describir el entrenamiento como programado o 24/7.
- El workflow manual exige los tres secrets de almacenamiento privado. Si el repositorio privado y los secrets no están configurados, no existe un ciclo real de adquisición + entrenamiento + persistencia que pueda ejecutarse de extremo a extremo.
- La última validación CI de referencia debe consultarse en GitHub Actions; el estado de un run no equivale a entrenamiento ni a aceptación lingüística.

## Corpus: reglas no negociables

Solo se permite el registro aprobado en `1/data/external-corpus/authorized-literature-sources-v1.json`. Cada obra debe pasar la auditoría individual de derechos, procedencia, idioma, integridad y hash. Solo CC0 1.0 o dominio público verificable; no usar CC BY, contenido con copyright no liberado, ni material fuera de la allowlist. Los corpus se usan para las tareas de desarrollo/entrenamiento autorizadas, pero el texto bruto, OCR y muestras no se incorporan al repositorio ni a artefactos públicos.

No ampliar fuentes automáticamente ni sustituir una fuente que falle por otra encontrada en la web. Un fallo de derechos, identidad, integridad, idioma o parsing debe bloquear esa fuente; solo fallos transitorios de red/HTTP permitidos pueden reintentarse y quedar reportados.

## Los cuatro frentes de trabajo

1. **Estadístico:** perfiles de n-gramas/caracteres, equilibrio entre fuentes, trazabilidad por obra y evaluación separada por idioma. Los scores son evidencia estadística no calibrada, no probabilidades ni comprensión semántica.
2. **Neuronal propio:** predictor de caracteres con embeddings de idioma/posición, entrenamiento/holdout, medición de NLL y cobertura del vocabulario por ocurrencia y por caracteres distintos. No presentarlo como LLM.
3. **Lingüístico especialista:** nueve capas de señales distribucionales. Mejorar morfología, sintaxis, relaciones gramaticales/semánticas, pragmática, idiomatismos y ambigüedad con evidencia tipada y abstención. Las coocurrencias no son etiquetas gold ni reglas adjudicadas.
4. **Integración y evaluación:** ejecutar los tres motores en paralelo, conservar desacuerdos, verificar procedencia, evaluar por idioma/tag/capa/fenómeno y bloquear promoción si faltan pruebas.

## Continuación y persistencia

- El motor estadístico puede fusionar deltas de fuentes nuevas.
- El motor neuronal puede continuar SGD desde un checkpoint compatible.
- Los especialistas se reutilizan si no cambia el ledger; cuando hay nuevas fuentes se reconstruyen desde el corpus completo. La continuación incremental de sus nueve capas aún no está implementada como delta.
- Por tanto, todavía no existe aprendizaje incremental acumulativo completo de los tres motores.
- El bundle se cifra con AES-256-GCM antes de salir del runner. El almacenamiento debe estar en un repositorio privado separado, nunca en `Methos48/desarrollo`, que es público.
- El repositorio privado recomendado es `Methos48/runtime30-private-checkpoints`, rama `main`. El endpoint esperado es:

```text
https://api.github.com/repos/Methos48/runtime30-private-checkpoints/contents/runtime30/checkpoint-bundle.json
```

- Secrets requeridos en `Methos48/desarrollo → Settings → Secrets and variables → Actions`:
  - `RUNTIME30_CHECKPOINT_STORE_URL`
  - `RUNTIME30_CHECKPOINT_STORE_TOKEN` (fine-grained, Contents Read/Write solo sobre el repo privado de checkpoints)
  - `RUNTIME30_CHECKPOINT_ENCRYPTION_KEY` (Base64 de 32 bytes aleatorios; no compartir ni registrar en logs)

No se debe declarar persistencia, recuperación ni aprendizaje continuo hasta completar una ida/vuelta real en Actions y comprobar digest, autenticidad, reanudación, recuperación y rollback.

## Métricas que deben permanecer separadas

- Fuentes registradas en allowlist.
- Fuentes descargadas y verificadas realmente.
- Fuentes usadas por cada motor.
- Idiomas base con datos y entrenamiento real.
- Tags exactos con fuente, adquisición, entrenamiento y evaluación independientes.
- Métricas de entrenamiento y holdout por idioma.
- Persistencia cifrada verificada entre ejecuciones.

Los conteos de allowlist (por ejemplo, 141 entradas, 30/30 idiomas base o 18/67 variantes con fuente exacta) son disponibilidad declarada, no adquisición ni entrenamiento. Las 97 etiquetas objetivo no se consideran entrenadas porque exista un perfil de idioma base.

## Criterios de finalización

1. CI verde en el commit exacto.
2. Adquisición de cada fuente permitida con hash/licencia/procedencia comprobados y reporte de fallos.
3. Entrenamiento real de los tres motores con holdout separado.
4. Resultados por los 30 idiomas base y por cada variante exacta; abstención cuando no haya evidencia.
5. Evaluación contrastiva/adversarial por capa y métricas de calidad definidas, sin presentar autoevaluación como validación humana.
6. Checkpoint cifrado privado restaurado en una ejecución posterior, con digest verificado y rollback probado.
7. Informe reproducible que distingue datos disponibles, adquiridos, entrenados, integrados y evaluados.

**Estado al revisar este documento:** el código y el workflow manual están implementados; la configuración del almacén privado y la ejecución end-to-end del nuevo ciclo siguen pendientes. No se afirma que las 141 fuentes estén adquiridas en esta versión ni que las 97 variantes estén entrenadas.


## Telemetría de límites del preentrenamiento especialista — 2026-12-07

El esquema de perfiles especialistas se elevó a `1.4.0`. Cada capa/idioma conserva ahora dos indicadores de capacidad: `featureCapacityReached` y `truncatedFeatureObservations`. El contador aumenta cuando el mapa de características únicas alcanza su límite y una observación nueva no puede conservarse. El motor especialista expone esos indicadores en la evidencia distributiva para que una capa truncada no parezca un perfil completo.

Los checkpoints especialistas 1.3.0 no son compatibles con el esquema 1.4.0: el ciclo los rechaza y debe reconstruir el perfil desde el corpus autorizado completo, evitando inventar ceros para métricas que antes no existían. Esto no elimina el límite de memoria ni convierte el resumen en un delta incremental; hace visible la pérdida de cobertura y permite comparar idiomas/capas antes de ajustar presupuestos. La prueba fuerza el límite de 20.000 características en sintaxis y verifica que la truncación quede registrada, mientras una capa no saturada permanece marcada como completa respecto de ese límite.


## Cobertura de CI del preentrenamiento especialista — 2026-12-07

Se incorpora `runtime30-specialist-corpus-training.test.mjs` al conjunto obligatorio `test:runtime30:engines`. Antes, las pruebas del adaptador especialista se ejecutaban, pero la suite del entrenador distribucional de nueve capas no estaba incluida en ese comando de CI. Se aclara además la distinción de métricas: `distinctFeatureCount`/`storedFeatureCount` describe el mapa de agregación (máximo 20.000); `retainedFeatureCount` describe las características serializadas tras ranking (máximo 256). La señal de truncación indica que el mapa llegó a su límite y que no representa todas las características distintas presentes en el corpus.


## Trazabilidad del alcance de holdout neuronal — 2026-12-07

Los informes de evaluación del predictor neuronal identifican explícitamente `holdoutScope`: `same-source-internal` cuando se evalúan bloques reservados de las mismas obras que alimentaron el entrenamiento, o `independent-sources` cuando se suministra una allowlist de evaluación independiente y se exige separación de fuentes. El informe también expone `trainingSourceOverlapCount` y `evaluationSourceCount`. Esto evita que el holdout intercalado interno se confunda con generalización entre obras independientes. La evaluación rechaza lotes vacíos y documentos sin identificador, idioma o texto.


## Abstención del motor estadístico ante perfiles incompletos — 2026-12-07

El adaptador estadístico solo emite estado `candidate` y puntuación cuando el idioma solicitado existe realmente entre los candidatos del perfil verificado. Si el perfil carece de ese idioma, conserva la clasificación alternativa como contexto, pero la evidencia del idioma solicitado queda en `abstained`, sin reutilizar la puntuación del idioma mejor clasificado. Se añade una prueba con un perfil deliberadamente parcial para impedir que una clasificación alternativa se confunda con evidencia del idioma solicitado.


## Verificación de derechos en la matriz de evaluación IA — 2026-12-07

La versión `runtime30-ai-evaluation-ledger/1.1.0` exige metadatos estructurados de derechos para cada caso clasificado como `authorized-external`: identificador de fuente, referencias a las pruebas de licencia y origen, y SHA-256 del contenido. Solo admite CC0 1.0 exacto o dominio público con verificación explícita y jurisdicción. El ledger comprueba la presencia y el formato de esos campos, pero no descarga ni verifica por red los documentos enlazados; la auditoría del registro canónico de fuentes sigue siendo la autoridad para validar derechos. La etiqueta por sí sola ya no basta para que un caso externo cuente como evidencia elegible. Los casos sintéticos y los textos reales sin anotación siguen excluidos de aceptación lingüística.

> **DIRECTIVA VIGENTE — 2026-12-06:** la evaluación operativa de RUNTIME-30 la realiza el asistente mediante IA; no se exige validación humana externa. Las menciones de este documento a revisión por hablantes, adjudicación humana o gold independiente son límites/historial de evidencia, no puertas de aceptación. Seguir [RUNTIME30_AI_EVALUATION_POLICY.md](RUNTIME30_AI_EVALUATION_POLICY.md). No ampliar las fuentes autorizadas por la política de corpus.

# RUNTIME-30 — interpretación de sentidos por contexto

**Módulo:** `src/language-semantic-context.ts`  
**Integración:** `processLanguageDocument(input)` → perfiles de significado contextual  
**Contrato de salida:** 1.0.0 · **Motor:** 0.3.0  
**Estado:** desambiguación conservadora de sentidos declarados; no es comprensión semántica abierta.

## Entrada y admisión

El motor recibe un bloque/oración, offset UTF-16 absoluto y una colección cargada por `loadApprovedLanguageSemanticContextFromPackage`. El paquete debe ser de origen propio, declarar la variante BCP-47 exacta, tener revisión aprobada y superar las comprobaciones de UTF-8, longitud y SHA-256 de los bytes reales. Un array construido manualmente no puede usarse como si fuese un paquete verificado.

Cada entrada declara una forma superficial, un sentido, dominio, pistas contextuales positivas y pistas contradictorias, mínimo de aciertos y, opcionalmente, distancia máxima de las pistas al término.

## Puntuación y margen de evidencia — motor 0.3.0

Para cada aparición se calculan:
- `positiveCueHits`: pistas positivas encontradas;
- `counterCueHits`: pistas contradictorias encontradas;
- `score`: positivas menos contradictorias.

Una lectura solo es elegible si alcanza `minimumEvidenceHits` y su puntuación es positiva. El recurso puede añadir `minimumScoreMargin` (entero de 1 a 8; valor por defecto 1). Para resolver el sentido, la ventaja del mejor candidato sobre el siguiente debe alcanzar el mayor margen exigido por ambos candidatos. Si no alcanza el umbral, la aparición queda `ambiguous` con razón `competing-senses-do-not-meet-required-score-margin`; no se selecciona una lectura por una diferencia débil.

Un empate exacto mantiene la razón `competing-senses-have-equal-evidence`. Si no hay evidencia suficiente, el resultado es `abstained`. El margen no crea evidencia ni hace elegible un candidato que no cumple el mínimo de aciertos.

Las formas y pistas se buscan con NFC y Unicode full case folding sensible al turco. Los spans de evidencia se proyectan al texto original y conservan offsets UTF-16. Las pistas repetidas por diferencia de capitalización se rechazan al cargar el recurso para impedir doble conteo.

## Estados y límites

- `resolved`: un único candidato elegible con ventaja suficiente.
- `ambiguous`: hay lecturas competidoras sin margen suficiente.
- `abstained`: no existe evidencia positiva suficiente.
- `unavailable`: falta recurso aprobado para la variante exacta.
- `rejected`: entrada, recurso, hash, locale u offsets inválidos.

La evidencia se limita al mismo bloque/oración; no se buscan referencias en oraciones anteriores ni posteriores. No se aplica stemming, traducción, lematización automática ni inferencia de relaciones entre oraciones. La precisión depende de la cobertura y calidad de las pistas revisadas. La aprobación técnica del recurso no equivale a aceptación por hablantes ni a gold.

## Pruebas

`tests/language-semantic-context.test.mjs` cubre selección contextual, ambigüedad, abstención, Unicode, offsets, límites de pistas y los dos casos de margen mínimo: un diferencial insuficiente conserva ambigüedad; un diferencial suficiente permite resolver. Son fixtures sintéticos del contrato, no validación humana independiente.


## 2026-12-08 — Empty semantic matches are not successful coverage

The contextual sense resolver previously reported `complete` when no reviewed surface form occurred in the target text, because zero ambiguous and zero abstained occurrences satisfied its completion predicate. This was a false-positive coverage signal. Completion now requires at least one matched semantic occurrence; a zero-match analysis is `partial` and carries the warning `no-reviewed-semantic-sense-occurrence-matched-target-text`. A regression test covers this case. This improves reporting integrity; it does not add language knowledge or claim human-validated comprehension.


## 2026-12-14 — benchmark propio de polisemia en los 30 idiomas

Se añadió la familia opcional `semantic-context`, separada del léxico general. El cargador selecciona y verifica solo los recursos semánticos del locale exacto; un recurso léxico pendiente no bloquea la carga contextual y no existe herencia automática a variantes regionales.

El benchmark `own-original-lexical-polysemy-open-60-v0.1.0` contiene dos sentidos contrastivos por idioma (apertura física de una puerta e inicio formal de una reunión). Se publican 30 paquetes independientes de dos entradas cada uno, con SHA-256 y atestación `ai-internal` ligada a los bytes. Las revisiones primaria y adversarial tienen referencias distintas; no se registran revisores humanos ni Gold.

La suite ejecuta las 60 oraciones, añade la pista contraria y exige abstención cuando la contraevidencia cancela el soporte; también exige abstención ante la forma superficial sin contexto. Es una evaluación interna de IA de un fenómeno acotado, no certifica todos los sentidos, dialectos, pragmática ni comprensión semántica abierta.

La puerta de decisión se endureció: una lectura solo es elegible si su puntuación neta sigue siendo positiva tras restar contraevidencia.

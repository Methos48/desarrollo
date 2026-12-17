# RUNTIME-30 — resultado de entrenamiento y bloqueos verificables (2026-12-08)

## Alcance y trazabilidad

- Repositorio: `Methos48/desarrollo`.
- Rama: `main`.
- Carpeta: `1/`.
- HEAD de la ejecución: `a02f2e0703422c287f7b4ee1c6d7224a14f295f7`.
- Entrenamiento autorizado: [Actions run 48107728750](https://github.com/Methos48/desarrollo/actions/runs/48107728750).
- CI de regresión de la ruta de reentrenamiento: [Actions run 48107620618](https://github.com/Methos48/desarrollo/actions/runs/48107620618).

## Resultado comprobado del ciclo 48107728750

El job `verify-and-train` terminó `success`. Todas las etapas del job terminaron correctamente: auditoría exacta de allowlist, build, pruebas de motores/integración/checkpoints, herramientas PDF/OCR, ciclo cifrado, restauración de checkpoint, adquisición y entrenamiento, persistencia y control de ausencia de datos en claro.

El resumen emitido por el propio proceso registra:

| Indicador | Resultado |
|---|---:|
| Idiomas base entrenados | 30 |
| Fuentes autorizadas adquiridas y validadas | 141 |
| Obras entrenadas en este ciclo | 141 |
| Puntos de código muestreados | 599.154 |
| Registros estadísticos añadidos | 1.692 |
| Ejemplos neuronales añadidos | 298.217 |
| Puntos de código usados por el motor neuronal | 299.894 / 300.000 |
| Documentos de preentrenamiento especialista | 1.692 |
| Idiomas del bundle de runtime verificados | 30 |
| Artefactos cifrados | 7 |

Los tres motores ejecutaron entrenamiento nuevo: estadístico (`full-rebuild`), neuronal (`initial-training`) y especialista (`initial-full-corpus-rebuild`). No se reutilizaron los checkpoints de los tres motores para simular entrenamiento.

El bundle del runtime verificó 30 idiomas base. Esta verificación técnica no es una prueba de comprensión lingüística independiente.

## Límites que el propio informe de entrenamiento deja visibles

1. **No hay validación Gold independiente en este ciclo.** La política vigente del proyecto permite evaluación interna por IA y no exige revisión humana externa. Por ello, este dato no bloquea el desarrollo, pero tampoco debe sustituirse por una afirmación de comprensión certificada.
2. **Cobertura desigual por idioma.** La distribución de fuentes autorizadas del ciclo fue: en 15, zh 9, es 8, fr 7, de 7, ru 4, ja 6, pt 8, it 5, ar 4, ko 5, nl 4, hi 4, bn 4, ur 4, tr 2, pl 4, sv 3, fa 4, id 2, vi 4, el 2, he 4, uk 4, ro 2, cs 3, th 4, da 2, no 3, ta 4.
3. **Variantes regionales:** el catálogo tiene 97 etiquetas (30 bases y 67 variantes). El resumen de entrenamiento registra 18 variantes con datos exactos de locale, 18 variantes preentrenadas por distribución y 49 sin datos exactos de locale. Ninguna variante tuvo evaluación independiente en este ciclo y ninguna se entrenó separadamente. No extrapolar resultados de la lengua base a sus variantes.
4. **Persistencia remota pendiente:** el almacén remoto respondió HTTP 401. El checkpoint se guardó cifrado en GitHub Actions cache, con round-trip verificado (AES-256-GCM; 37.635.783 bytes). El propio informe indica que la privacidad del destino no fue verificada por el almacén remoto. Este fallback conserva el resultado del ciclo, pero no resuelve la persistencia privada duradera entre ejecuciones.
5. **Tamaño y naturaleza del entrenamiento:** el ciclo ejecutó preentrenamiento autosupervisado estadístico, neuronal de siguiente punto de código y especialista. No debe describirse como un modelo conversacional completo ni como comprensión semántica general ya demostrada.

## Auditoría de candidatos externos descubiertos el 2026-12-08

Los siguientes hallazgos sirven para priorizar investigación de adquisición. **Ninguno se incorpora a la allowlist ni se cuenta como fuente entrenable en este commit.** La regla continúa siendo CC0 1.0 o dominio público verificable del texto original, no solo licencia CC0 del empaquetado o de los metadatos.

- **Indonesian — Cleanesia:** su tarjeta declara CC0-1.0, pero describe una mezcla de Wikipedia, CulturaX/mC4/OSCAR, documentos legales y comunicados. La licencia de la colección no demuestra por sí sola que cada texto web subyacente sea CC0 o dominio público. Estado: no autorizado para entrenamiento hasta auditar procedencia y derechos por documento. Referencia: https://huggingface.co/datasets/ripkiiiii/cleanesia
- **Turkish — MaCoCu-tr:** ELG cataloga el corpus bajo CC0, con millones de frases y documentos web. El CC0 del registro/paquete no demuestra los derechos de cada página original rastreada. Estado: candidato de descubrimiento; no entrenar sin evidencia granular de derechos del texto. Referencia: https://live.european-language-grid.eu/catalogue/corpus/20179
- **Turkish — Turkish Book Dataset:** el repositorio de distribución declara CC0, pero la ficha consultada no aporta evidencia suficiente de licencia y procedencia de cada libro contenido. Estado: no autorizado hasta auditar cada obra y su origen. Referencia: https://huggingface.co/datasets/veripazari/turkish-book-dataset
- **Greek — Ancient Greek Texts:** la colección declara Public Domain Mark 1.0 para textos griegos antiguos y CC0 para su estructura; no representa por sí sola el griego moderno requerido por el producto. Estado: fuera del objetivo de griego moderno; no contar como adquisición de el-GR. Referencia: https://github.com/eulogikon/ancient-greek-texts
- **Greek — corpus dialectal:** mezcla textos de dominio público con traducciones bajo permiso no comercial y textos Wikipedia CC BY-SA. Estado: no autorizado como conjunto; solo obras individuales con derechos propios verificados podrían reevaluarse. Referencia: https://github.com/StergiosCha/Greek_dialect_corpus

## Prioridades de corrección y desarrollo paralelo

1. **Adquisición:** ampliar primero turco, indonesio, griego moderno, rumano y danés (2 fuentes cada uno); después sueco, checo y noruego (3 fuentes cada uno). No rebajar la comprobación de licencia para alcanzar una cuota.
2. **Especialista lingüístico:** ejecutar evaluación interna por fenómeno (morfología, sintaxis, semántica, pragmática, integración y robustez) y por locale exacto; registrar resultados, errores y abstenciones en el ledger.
3. **Motor neuronal y estadístico:** mantener entrenamiento reproducible y medir holdout por idioma; no usar ejemplos de evaluación para entrenamiento ni inferir calidad semántica a partir de predicción de caracteres.
4. **Variantes:** separar explícitamente datos exactos, transferencia desde la base y locales sin datos. No etiquetar transferencia como entrenamiento exacto ni como validación.
5. **Integración y persistencia:** resolver HTTP 401 del almacenamiento privado y comprobar recuperación en una ejecución posterior, sin exponer secretos ni checkpoints en claro.
6. **CI y regresión:** conservar los cuatro trabajos paralelos de validación. El run 48107620618 finalizó correctamente en los cuatro trabajos.

## Criterio de comunicación del progreso

Informar por separado: adquisición autorizada, adquisición ejecutada, entrenamiento por motor, verificación del runtime, evaluación interna por idioma/locale y persistencia duradera. No sumar estos indicadores en un único porcentaje de “comprensión”. El entrenamiento del 8 de diciembre es un hito real y verificable; no es el cierre del objetivo lingüístico.

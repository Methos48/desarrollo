# RUNTIME-30 — auditoría de ejecución y recuperación del ciclo

**Fecha local de auditoría:** 2026-12-09.  
**Eventos de CI:** 2026-12-10 UTC.  
**Repositorio:** `Methos48/desarrollo` · rama `main` · carpeta `1/`.  
**Commit inspeccionado:** `76ff819077589c89a26f90fe7419eac2239c3c7a`.

## Resultado ejecutivo

La verificación del commit terminó correctamente en el workflow #704. Los cuatro trabajos paralelos finalizaron en `success`; la suite de motores estadístico, neuronal, especialista y checkpoints reportó **204 pruebas aprobadas y 0 fallidas**.

Esto valida el estado técnico probado por CI. No demuestra por sí mismo que un ciclo haya adquirido corpus, cambiado parámetros del modelo, mejorado la capacidad lingüística ni guardado un checkpoint nuevo.

El ciclo de corpus #347 (`48462045334`) está **en curso** al momento de esta auditoría. Los pasos de preparación, auditoría de allowlist, build, pruebas de regresión, herramientas PDF/OCR, ciclo de cifrado y restauración del checkpoint cache terminaron correctamente. El paso «Acquire approved corpus, resume all engines, and persist verified encrypted checkpoint» seguía en ejecución. Aún no había reporte final, resultado de entrenamiento ni lectura de vuelta verificable del checkpoint; por ello, sus resultados se dejan como **pendientes**, no como éxito.

## Alcance y autorización del corpus

El registro canónico `data/external-corpus/authorized-literature-sources-v1.json` y el snapshot `data/external-corpus/runtime30-training-source-authorization-v1.json` contienen **156 IDs autorizados** y cubren los 30 idiomas base.

Conteo del registro por familia y derechos:

| Familia de fuente | Registros | Derechos registrados |
|---|---:|---|
| Common Voice sentence collectors | 31 | CC0-1.0, mundial |
| Archivos de obras clásicas | 102 | Obra en dominio público en EE. UU.; colección CC0-1.0 |
| Project Gutenberg | 21 | Dominio público en EE. UU. |
| Escaneo público de Indonesia | 1 | Dominio público en Indonesia |
| Metadatos LibriVox Indonesia | 1 | CC0-1.0 |
| **Total** | **156** | — |

La presencia de una ficha en el registro acredita autorización declarada y revisión documental asociada, no su adquisición efectiva. Cada ejecución debe confirmar por fuente la identidad, los derechos aplicables, el transporte, el formato, la integridad y los hashes del contenido bruto y normalizado. Las entradas que no se puedan descargar o validar siguen siendo fallidas/en cuarentena; no se sustituyen por datos inventados. Las licencias CC-BY, CC-BY-SA, CC-BY-NC, CC-BY-ND y los estados desconocidos/no verificados permanecen excluidos por la política del proyecto.

No se incorporaron al runtime código, modelos ni pesos neuronales de terceros.

## Recuperación de concurrencia de Project Gutenberg — 2026-12-10

Se eliminó la cola global que serializaba la adquisición completa de todos los libros Gutenberg. La nueva cola se organiza por host/mirror:

- Tres colas rsync independientes: ibiblio, mirrorservice y PGLAF.
- Dos colas HTTPS independientes: ODU y PGLAF.
- Cada host conserva como máximo una operación de adquisición activa a la vez.
- Hosts distintos pueden trabajar en paralelo, dentro del límite global de cuatro fuentes del pool.
- El orden de fallback por fuente, los límites de timeout/reintentos, la comprobación del ID/título/autor/idioma, la prueba territorial brasileña, el hash y la cuarentena de fallos permanecen activos.
- No se usa el sitio web humano de Project Gutenberg para descarga automatizada.

La prueba añade dos comprobaciones: libros distintos no se solapan contra el mismo mirror rsync, y mirrors distintos pueden ejecutar solicitudes en paralelo. La optimización reduce el bloqueo global entre hosts; **no se declara un porcentaje de aceleración ni un tiempo ahorrado hasta medir una ejecución completa**. El ciclo #347, iniciado antes de este cambio, usa el adaptador anterior; la nueva ruta se aplicará al siguiente ciclo de entrenamiento #348.

## Auditoría de variantes regionales — allowlist vigente

El catálogo del proyecto contiene **30 idiomas base y 67 variantes**, para un total de 97 tags. Se compararon las etiquetas BCP 47 exactas de cada fuente del registro con las 67 variantes catalogadas:

- **19/67 variantes (28,4%)** tienen al menos una fuente con tag exacto.
- **48/67 variantes (71,6%)** no tienen todavía una fuente exacta en la allowlist.
- Las 19 variantes con fuente exacta se distribuyen en 9 idiomas base; esto no significa que las otras 21 lenguas base carezcan de corpus, sino que sus fuentes actuales solo acreditan el tag base.

| Idioma base | Variante exacta | Fuentes en allowlist |
|---|---|---:|
| Inglés | `en-US`, `en-GB`, `en-CA`, `en-AU` | 1, 1, 3, 2 |
| Chino | `zh-Hans`, `zh-Hant`, `zh-CN` | 4, 4, 1 |
| Español | `es-ES`, `es-MX` | 3, 3 |
| Francés | `fr-FR`, `fr-CA` | 3, 2 |
| Alemán | `de-DE`, `de-AT` | 3, 3 |
| Portugués | `pt-BR`, `pt-PT` | 3, 3 |
| Sueco | `sv-SE` | 1 |
| Indonesio | `id-ID` | 1 |
| Noruego | `nb-NO`, `nn-NO` | 1, 1 |

**Regla de cómputo:** se cuentan solo etiquetas exactas del catálogo y de la fuente; los metadatos con nombres de idioma en texto (por ejemplo, `Danish`, `Greek` o `Romanian`) no se convierten en una variante regional sin una correspondencia BCP 47 explícita y validada. Tampoco se extrapola una fuente de `en` a `en-IN`, de `pt` a `pt-BR` ni del chino genérico a `zh-Hant-TW`.

**Prioridad de expansión:** encontrar fuentes exact-tag con derechos verificables para las 48 variantes ausentes, registrar cada una en el proceso de revisión y ejecutar adquisición, integridad/hash, partición independiente y entrenamiento regional por tag. Hasta completar esos pasos, deben figurar como `no-exact-locale-source` o `locale-data-available-not-trained-separately`, no como entrenamiento regional finalizado.

## Causa raíz del ciclo fallido #342

La ejecución #342 (`48456313336`) terminó en `failure`. Los logs registran:

- **135/156** obras adquiridas y validadas.
- **107** obras en la partición de entrenamiento y **28** obras completas en holdout independiente, sin solapamiento.
- Holdout independiente disponible para **28/30** idiomas; faltaron danés (`da`) y rumano (`ro`) por quedar cada uno con una sola obra adquirida.
- Los tres motores no llegaron a entrenar. El proceso se detuvo en la comprobación previa con `LANGUAGE_TEXT_TOO_SHORT` para griego (`el`). No se produjo un checkpoint nuevo.

La causa fue el muestreo: el presupuesto por idioma se dividía entre todas las obras de la allowlist, incluidas las que fallaban al descargarse. Para griego, el presupuesto de 24.000 distribuía 4.800 puntos por obra entre cinco obras autorizadas. Tras reservar una obra completa para holdout independiente y retirar el 25% del holdout interno, la única obra griega restante aportaba aproximadamente 3.600 puntos, por debajo del mínimo de 4.000. Esto impedía iniciar los motores incluso aunque el resto de la adquisición y las validaciones hubieran pasado.

## Correcciones ya presentes en main

El workflow automático actual usa un presupuesto de **36.000 puntos Unicode por idioma**. Con los conteos actuales de allowlist, y suponiendo que solo una obra sobreviva como fuente de entrenamiento:

| Idioma | Obras autorizadas | Tope por obra | 75% tras holdout interno |
|---|---:|---:|---:|
| Danés (`da`) | 6 | 6.000 | 4.500 |
| Griego (`el`) | 5 | 7.200 | 5.400 |
| Rumano (`ro`) | 4 | 9.000 | 6.750 |

La prueba `36k default acquisition budget keeps training minimum after the observed Gutenberg source outage` comprueba estos cálculos y el mantenimiento del mínimo de 4.000 puntos. No reduce el holdout, no mueve datos de evaluación a entrenamiento y no declara descargadas las obras que fallan.

También se corrigió el retry redundante de Project Gutenberg en `mapSourcesWithConcurrency`: una vez agotados los tres mirrors rsync, los dos mirrors HTTPS y el fallback curl limitado del adaptador, el pool ya no repite la cadena completa por fuente. La fuente fallida se registra en cuarentena y el lote puede continuar. Esto reduce trabajo duplicado; no se atribuye una aceleración de reloj no medida ni una mejora de adquisición hasta observar el siguiente reporte.

## Estado de ejecución comprobado

| Comprobación | Resultado |
|---|---|
| Auditoría del registro autorizado en #347 | Aprobada |
| Build TypeScript de #347 | Aprobado |
| Regresiones de motores/checkpoints de #347 | Aprobadas |
| Herramientas PDF, rasterizador, Tesseract/Indonesian y rsync de #347 | Aprobadas |
| Pruebas del ciclo privado cifrado de #347 | Aprobadas |
| Restauración del checkpoint cache cifrado de #347 | Aprobada |
| Adquisición, reentrenamiento y persistencia del checkpoint de #347 | En curso; sin resultado final |
| Guardado de la cache cifrada y control de ausencia de texto plano de #347 | Pendientes |
| Workflow de verificación #704 | 4/4 trabajos aprobados |
| Suite de motores en #704 | 204 aprobadas, 0 fallidas |

El ciclo #347 está asociado al commit `76ff819`. No se inició otro ciclo ni se empujó un commit que lo cancele.

## Qué debe exigirse al cierre de #347

El ciclo solo contará como aprendizaje efectivo cuando el resultado incluya, como mínimo:

1. Conteos de las 156 fuentes: adquiridas, rechazadas/en cuarentena y fallidas, con desglose por idioma; hashes brutos/normalizados y evidencia de licencia.
2. Partición explícita de entrenamiento y holdout, con cero fugas y detalle de idiomas sin holdout independiente.
3. Deltas por motor: registros estadísticos nuevos, ejemplos neuronales nuevos, documentos especialista usados y etiquetas de ejecución real de los tres motores.
4. Métricas pre/post comparables en el mismo holdout independiente, por idioma, con tamaño de muestra y regresiones visibles. La NLL exacta de holdout no se mezcla con la pérdida sampled-softmax de entrenamiento.
5. SHA del checkpoint cifrado y resultado de lectura de vuelta; cache cifrada persistida si se usa el fallback; confirmación de que no hubo texto ni checkpoints en claro dentro de Git o artefactos públicos.

## Limitaciones de capacidad que siguen abiertas

- El predictor neuronal base es un modelo propio de siguiente punto de código con ventana contextual de ocho puntos; no equivale todavía a comprensión semántica.
- La optimización sampled-softmax reduce las clases calculadas durante el entrenamiento, mientras que la evaluación de holdout conserva softmax exacta. La pérdida de entrenamiento no debe compararse directamente con la NLL exacta histórica.
- El motor especialista produce perfiles distribucionales autosupervisados en nueve capas. Sus observaciones/features no son etiquetas lingüísticas revisadas por humanos.
- La arquitectura no dispone aún de un vocabulario neuronal de palabras/subpalabras independiente ni de objetivos neuronales supervisados completos para morfología, sintaxis, semántica o pragmática.
- La matriz adversarial integral para los 30 idiomas no está demostrada como integrada en el ciclo privado. Una prueba aprobada de runtime no constituye validación humana Gold.

Por estas limitaciones, esta auditoría no declara una mejora de comprensión ni un porcentaje global de progreso. Esos valores deben derivarse del reporte final de entrenamiento y de evaluaciones comparables, no del número de pruebas aprobadas.

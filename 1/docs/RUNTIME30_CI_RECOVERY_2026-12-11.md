# RUNTIME-30 — recuperación de CI y ciclo completo del 11-12-2026

## Incidentes reproducidos en GitHub Actions

HEAD anterior: `114ee49529850249170058ec6c7a06e8580d1be6`.

La compilación TypeScript terminó correctamente. La verificación de RUNTIME-30 falló en tres aserciones, en dos jobs:

1. La prueba del permiso de corpus esperaba el identificador literario del 5 de diciembre, aunque el permiso literario vigente ya era `OWNER-CC0-PD-TRAINING-2026-12-11`.
2. El registro histórico de Tatoeba conserva su propio identificador `OWNER-CC0-PD-TRAINING-2026-12-05`. El validador lo comparaba erróneamente con el identificador del permiso literario. Se separó `TATOEBA_REFERENCE_ONLY_POLICY_ID` para mantener ambas políticas independientes.
3. La prueba de estabilidad del holdout omitía el sufijo `-68828` de la fuente checa `project-gutenberg-cs-sto-jisker-ethickych-68828`. Esa omisión dejaba una fuente nueva dentro del conjunto histórico y producía 152 en lugar de 151.

## Cambios aplicados

- El permiso literario actual y la política histórica de Tatoeba tienen constantes independientes.
- La admisión de Tatoeba sigue comprobando el ID histórico y exige que descarga, importación, entrenamiento, evaluación, incorporación y redistribución permanezcan deshabilitados; no se amplió su autorización.
- El baseline del test de holdout ahora excluye el ID exacto de la obra checa nueva. El tamaño histórico esperado se mantiene en 151 y se conserva la prueba de que las asignaciones de holdout no cambian.

## Entrenamiento y controles

Este commit activa la comprobación completa y solicita una reconstrucción desde cero con el presupuesto de 120.000 puntos de código por idioma, según el flujo autorizado. La ejecución debe superar las pruebas de motores, adquirir y validar solo fuentes incluidas en la allowlist exacta, separar obras completas para holdout y persistir checkpoints únicamente cifrados.

**Estado de evidencia al crear este documento:** pendiente de finalización de GitHub Actions. No se atribuye aprendizaje, cambio de parámetros, mejora por idioma ni éxito de entrenamiento hasta disponer del resumen final y de las métricas independientes antes/después. Los recuentos de muestras procesadas no se contabilizan como aprendizaje.

## Segunda ronda de correcciones de CI

La verificación de `225db4d` compiló correctamente, pero dos pruebas detectaron expectativas desactualizadas:

- El test del fallback legal usaba la primera obra Gutenberg del registro y asumía el artículo 41. Esa primera obra ahora es de coautoría indivisible; la prueba compara con el artículo exacto de la evidencia de derechos de esa obra. El caso de estatuto inválido también comprueba que falte el artículo requerido para esa obra.
- El test de ampliación del registro seleccionaba el holdout sin pasar el conjunto de obras ya entrenadas, a diferencia del entrenamiento real. Ahora simula un baseline con las 151 fuentes antiguas, conserva una obra reservada por idioma y comprueba que ninguna fuente ya entrenada pueda pasar al holdout. Las fuentes nuevas pueden convertirse en reservas válidas, porque el modelo de baseline tampoco las había visto.

Esta corrección no relaja la verificación jurídica ni los controles de fuga. La nueva ejecución de entrenamiento debe volver a pasar la batería completa antes de descargar o entrenar datos.

## Tercera ronda: bloqueo real de adquisición Gutenberg

La reconstrucción completa pasó build, auditoría, las suites de regresión, herramientas OCR y ciclo de checkpoint cifrado, pero falló durante la primera adquisición Gutenberg. La ruta de ensamblado intentaba copiar `evidence`, un identificador no definido, al producir el registro de evidencia territorial. La corrección usa exclusivamente `source.additionalRightsEvidence`, el objeto exacto del manifiesto aprobado, y añade hash del texto legal recuperado, URL efectivamente consultada y proveedor.

Se añadió una prueba de adquisición completa que:
- valida la obra checa exacta del manifiesto;
- obtiene el texto de la ley brasileña y el libro desde el espejo HTTPS oficial fijado;
- comprueba que el cuerpo del libro se extrae;
- exige que la evidencia Article 42, su URL, el SHA-256 de la ley y el proveedor Planalto se conserven en el resultado.

El fallo de los espejos con metadatos/formato no se convierte en aceptación automática: siguen siendo rechazados y el adaptador continúa solo hacia las rutas oficiales fijadas. La adquisición completa y el entrenamiento deben volver a pasar antes de admitir cualquier aprendizaje.

La salida de adquisición también conserva el resultado derivado de `validateRuntime30BrazilianGutenbergRights` (artículo aplicado, último fallecimiento de coautor y fecha de dominio público), además de los datos originales del manifiesto. La prueba de extremo a extremo comprueba expresamente esos campos.

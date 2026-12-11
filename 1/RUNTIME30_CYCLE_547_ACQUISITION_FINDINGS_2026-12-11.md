# RUNTIME-30 — hallazgos de adquisición del ciclo #547 (2026-12-11)

## Resultado verificable

El ciclo privado #547 superó auditoría del registro, build, pruebas de motores/ingestión y ciclo local de checkpoint cifrado. La fase de adquisición recorrió las 162 entradas y llegó a registrar cobertura transitoria 30/30 idiomas. No existe un checkpoint nuevo, delta de parámetros aceptado ni evidencia de que se completara entrenamiento; la ejecución terminó antes de publicar el resultado cifrado. Por tanto, aprendizaje nuevo aceptado: 0/30.

### Agregado real de adquisición

- Fuentes adquiridas y validadas: **158/162**; rechazadas a nivel de fuente: **2/162** (`tr` y `uk`, ambas MaCoCu).
- Muestra transitoria validada: **3.038.427 puntos de código**; asignación pre-entrenamiento: **2.278.725**; holdout interno de obra: **759.702**.
- Cobertura de idiomas base con al menos una fuente adquirida: **30/30**.
- Menor muestra por idioma: árabe 55.953; japonés 72.953; chino 74.358; vietnamita 74.715; turco 75.067 puntos de código.
- Turco: dos fuentes útiles; 75.067 puntos de código. Indonesio: tres fuentes útiles; 86.950. Ucraniano: cuatro fuentes útiles; 92.996.

Estos valores describen adquisición y partición de muestras, no entrenamiento, cambios de parámetros ni calidad lingüística. No se suman a progreso de aprendizaje.

## MaCoCu turco

`macocu-tr-en-20` reconcilió su recuento completo de 1.646.739 filas: 1.625.378 registros TSV válidos y 1.149 filas mal formadas. El muestreo ampliado examinó 180.216 candidatos (stride 9, presupuesto 200.000), pero produjo 0 registros elegibles y 0 puntos de código. Los rechazos agregados fueron: 48.865 por dirección no admitida, 58.942 por PII/estado desconocido, 38.095 por umbral de calidad, 31.141 por calidad de párrafo y 3.173 por dominio inválido.

La ampliación de oportunidad de muestreo no recuperó texto elegible. No se relajará la dirección original/humana, los filtros de privacidad, los umbrales Bicleaner/Bleualign/Bifixer ni los límites de dominio. La fuente turca MaCoCu no aportó texto al entrenamiento en este ciclo; se conserva el Common Voice CC0 y la obra literaria autorizada como fuentes independientes. El siguiente trabajo turco debe verificar una nueva fuente CC0/dominio público o diagnosticar el contrato del campo de dirección contra el manifiesto CLARIN sin usar filas no elegibles.

## MaCoCu ucraniano

`macocu-uk-en-10` registró 6.407 filas mal formadas antes de detener el parser. El límite exacto del 0,1 % para 6.406.287 filas fijadas es `floor(6.406.287 × 0,001) = 6.406`. El corpus excede el máximo en una fila y se mantiene rechazado. El parser no repara, trunca, completa ni realinea ninguna fila. El techo interno de parser de 10.000 no anula el límite proporcional. No se cuenta Ucrania MaCoCu como adquisición ni como texto entrenado.

## Fallo del resumen de ciclo y corrección

El log de Actions termina con `Unexpected end of JSON input` cuando el workflow intenta consumir el JSON de resultado capturado desde stdout con `tee`. El paso de entrenamiento no guardó un nuevo checkpoint y no hay artefactos de resultado publicados. Se eliminó la dependencia de ese pipe: el ciclo escribe ahora el resumen JSON, exclusivamente de metadatos/métricas, a un archivo nuevo externo al repositorio, con creación exclusiva y modo 0600; el workflow comprueba que exista y tenga contenido antes de procesarlo. El stdout deja de ser el canal de transporte del resultado.

Regresiones añadidas: lectura JSON exacta del archivo escrito, SHA-256 y tamaño medidos, modo 0600, rechazo de destinos dentro del repositorio y rechazo de sobrescritura de un archivo ya existente.

## Próximo ciclo

El commit `92a4a23` añade escritura privada del resultado estructurado. `582c432` añade su prueba y `0029513` actualiza el workflow. El nuevo ciclo completo #550 ejecutará las 162 fuentes con los límites actuales, conservará el rechazo ucraniano y el rechazo de muestra turca si siguen sin ser elegibles, y solo contará aprendizaje si todos los motores cambian parámetros y las evaluaciones independientes 30/30 no muestran regresiones. El checkpoint permanece cifrado y privado.

Enlaces:
- Ciclo fallido #547: https://github.com/Methos48/desarrollo/actions/runs/48830041529
- Commit de persistencia del resultado privado: https://github.com/Methos48/desarrollo/commit/92a4a2337de2d81ca497b107642f5d89154188cc
- Prueba del resultado: https://github.com/Methos48/desarrollo/commit/582c432edd2859443235a3c1d2ffbfa870a7aebb
- Workflow con el nuevo canal: https://github.com/Methos48/desarrollo/commit/0029513d103a9b3a77c7e595f576badb101e0ad4
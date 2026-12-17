# RUNTIME-30: fallback de adquisición CC0 fijado — 2026-12-11

## Incidencia observada

En la ejecución privada #48749828801, la fase de ingestión obtuvo 155 de las 156 obras autorizadas. Una solicitud al archivo árabe `mcm-add-ar-fc3ab7b7` (repositorio MCM, commit fijo y ruta fija) no completó el registro de adquisición. El proceso terminó con el mensaje genérico `Unexpected end of JSON input`; no se inició el entrenamiento de motores, no se midieron deltas y no se persistió un checkpoint nuevo. La ejecución no se cuenta como aprendizaje.

## Corrección

Se mantiene Raw GitHub como transporte primario para los archivos del corpus MCM CC0 / dominio público. Solo ante errores transitorios de transporte se añade una ruta de respaldo hacia la API de Contents de GitHub, restringida al mismo repositorio, commit y path exactos del registro.

La ruta de respaldo valida: tipo de archivo, path exacto, URL raw exacta, codificación base64, tamaño y SHA-1 Git blob calculado sobre los bytes recibidos. Un 404, licencia inválida, path distinto, respuesta truncada, base64 inválida o hash distinto sigue siendo fatal; no se amplían hosts, repositorios, commits ni IDs autorizados. El informe de adquisición registra únicamente el transporte utilizado, bytes y hash; nunca persiste ni imprime el texto de la obra.

## Pruebas añadidas

- fallo de transporte del endpoint raw con fallback válido del mismo Git blob;
- rechazo del fallback cuando su Git blob SHA no coincide;
- no fallback cuando Raw GitHub responde 404 permanente.

La ejecución de CI y el siguiente ciclo privado deben confirmar la corrección. No se declara adquisición completa ni aprendizaje hasta que el ciclo finalice, los parámetros cambien y las evaluaciones independientes por idioma permitan aceptar el checkpoint.

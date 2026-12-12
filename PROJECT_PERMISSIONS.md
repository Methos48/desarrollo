# PROJECT_PERMISSIONS.md — permisos y límites del proyecto

**Estado:** documento compilado a petición explícita del usuario el 2026-12-07 a partir de la política transversal fechada 2026-12-06 ya registrada en `1/INSTRUCCIONES_IA.md`. Este archivo reproduce y operacionaliza esa directiva; no presume permisos adicionales ni sustituye la verificación de derechos de cada fuente.

## 1. Autorización de datos externos

El propietario autoriza a las áreas 1/, 2/ y 3/ a utilizar textos y corpus externos para desarrollar componentes propios, incluyendo adquisición, almacenamiento, procesamiento, entrenamiento o ajuste, calibración, pruebas, regresión y evaluación, **solo cuando** el acceso sea lícito y la licencia, el dominio público verificable o el permiso del titular cubra cada operación concreta.

La allowlist de 30 fuentes se mantiene como restricción específica de los pipelines de entrenamiento estadístico/neural de RUNTIME-30. No restringe por sí misma DATA-30 ni COMPRENSIÓN-30. Esta distinción no elimina la obligación de verificar los derechos de cada fuente y uso.

## 2. Verificación obligatoria por fuente y versión

Antes de adquirir o procesar una fuente, verificar y registrar:
- titular o entidad responsable y fuente oficial;
- versión exacta, fecha y alcance territorial/jurisdiccional;
- licencia o permiso aplicable al texto subyacente y a la operación prevista;
- obligaciones de atribución, aviso, compartir-igual u otras condiciones;
- restricciones de privacidad, datos personales, consentimiento y usos permitidos;
- idioma y variante lingüística;
- procedencia por registro o unidad, identificador/URL cuando su conservación esté permitida, fecha de captura y hash criptográfico;
- separación de particiones (train/validation/test) y prevención de contaminación entre ellas.

Si la licencia, procedencia, privacidad o permiso para una operación no puede confirmarse, no descargar ni procesar esa fuente para esa operación: ponerla en cuarentena hasta resolver la incertidumbre. No eludir controles de acceso ni condiciones de servicio.

## 3. Separación de materiales

Mantener separados y etiquetados:
- corpus externos licenciados o de dominio público;
- datos sintéticos creados por el proyecto;
- datos humanos creados por el proyecto;
- anotaciones externas y anotaciones internas.

No presentar datasets externos como creados por el proyecto, ni anotaciones de terceros como validación humana propia. Fixtures y lotes sintéticos sirven para pruebas, pero no constituyen gold ni evidencia de competencia lingüística humana.

## 4. Código, modelos y software de terceros

La autorización de datos **no** concede permiso general para copiar código, pesos, modelos, software, checkpoints o artefactos de terceros. Cualquier dependencia, código, peso o modelo externo requiere su propia revisión de licencia y autorización. No incorporar materiales de terceros fuera de los términos que los rigen.

## 5. Almacenamiento y seguridad

No versionar corpus descargados, textos privados, manuscritos, credenciales, tokens, claves de cifrado ni checkpoints privados. Mantener datos y modelos en almacenamiento privado con acceso mínimo necesario. No publicar ni redistribuir datos salvo que la licencia y el permiso lo autoricen expresamente. No exponer transcripciones, identificadores de hablantes, audio, datos demográficos ni información personal en logs cuando no sea imprescindible y lícito.

## 6. Entrenamiento y evidencia

Antes de entrenar, exigir manifiesto validado, hashes verificados, licencias/uso aprobados, privacidad revisada, deduplicación y splits correctos. Bloquear entrenamiento si la adquisición es parcial, la auditoría falla o existe incertidumbre de derechos.

Informar por separado:
- fuentes identificadas y fuentes aprobadas;
- registros descargados, rechazados y aceptados;
- cobertura por idioma y variante;
- auditorías y hashes;
- entrenamiento realmente ejecutado, configuración, duración y métricas;
- checkpoints efectivamente persistidos y ubicación privada;
- validación automatizada y validación humana independiente.

Un workflow exitoso en un runner temporal no demuestra que el corpus o el modelo estén persistidos en el equipo del propietario. No declarar entrenadas las 97 variantes por tener catálogo o cobertura de idiomas base.

## 7. Launchers históricos

No reactivar automáticamente launchers históricos. Antes de utilizarlos, adaptar y verificar controles de licencia, procedencia, privacidad, hashes, deduplicación y separación de splits. Los comandos documentados en historiales antiguos no prevalecen sobre esta política.

## 8. Precedencia

Esta política refleja la autorización transversal del propietario fechada 2026-12-06 en `1/INSTRUCCIONES_IA.md`. Las reglas específicas y posteriores del propietario pueden modificarla. Ante contradicción o duda sobre el alcance de una autorización, detener únicamente la operación afectada, conservar las tareas independientes y solicitar aclaración; no inferir permisos.

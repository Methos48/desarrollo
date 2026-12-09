# RUNTIME-30 — soporte de evidencia por obra independiente

Fecha: 2026-12-09  
Rama: `main`  
Alcance: especialista autosupervisado de corpus y su adaptador de inferencia.

## Problema corregido

La versión anterior medía soporte de rasgos por fragmentos/documentos. Como una obra puede dividirse en muchos documentos de entrenamiento, el mismo texto de una sola obra podía acumular suficiente `documentSupport` y generar evidencia provisional `candidate`, aunque el perfil contuviera otras obras no relacionadas. El total de obras del perfil no garantizaba que el rasgo coincidente se repitiera en sourceId distintos (fuentes autorizadas distintas).

## Corrección

- Cada rasgo conserva ahora el número de documentos que lo contienen y, por separado, el número de `sourceId` distintos (fuentes autorizadas) que lo contienen.
- El especialista exige que al menos un rasgo exacto coincidente tenga soporte de dos o más sourceId distintos (fuentes autorizadas distintas), además de los límites previos de cobertura, soporte documental y fuentes del perfil.
- Checkpoints de esquema 1.4.0 y 1.5.0 siguen siendo reconocibles para recuperación; al no incluir soporte por sourceId, sus rasgos antiguos no superan el nuevo umbral y deben reconstruirse para producir candidatos bajo la regla nueva.
- El esquema vigente pasa a 1.6.0. Las claves de rasgo continúan en SHA-256; no se serializa texto literal ni se debilitan restricciones de privacidad/licencia.

## Pruebas añadidas

- Un rasgo semántico compartido por dos sourceId distintos (fuentes autorizadas distintas) debe registrar `sourceSupport=2`.
- Una coincidencia semántica presente solo en una obra, aunque el perfil contenga otra obra no relacionada, debe producir `abstained`.
- Una coincidencia repetida en dos sourceId distintos (fuentes autorizadas distintas) puede producir `candidate`, manteniendo su etiqueta provisional y no calibrada.
- Las regresiones comprueban el nuevo dato en las nueve capas, la compatibilidad de checkpoints anteriores y los umbrales publicados.

## Interpretación

Este cambio evita inflar el soporte por dividir una obra en fragmentos. No convierte coocurrencia en significado validado: los candidatos siguen siendo autosupervisados, no son anotaciones Gold, y no acreditan comprensión lingüística independiente.

# AGENTS.md — reglas generales de trabajo

**Estado:** documento operativo compilado a petición explícita del usuario el 2026-12-07 a partir de las instrucciones ya versionadas en `1/INSTRUCCIONES_IA.md`. No crea permisos de propiedad intelectual ni amplía el alcance de las autorizaciones existentes. Si el propietario publica una versión revisada, prevalece la versión más reciente.

## Reglas de repositorio

1. Trabajar sobre la rama `main`, salvo instrucción expresa posterior del propietario.
2. Antes de editar, inspeccionar el estado actual, las instrucciones aplicables y los cambios concurrentes. No sobrescribir ni revertir trabajo ajeno.
3. Mantener los límites de cada área. Las áreas 1/ (RUNTIME-30), 2/ (DATA-30) y 3/ (COMPRENSIÓN-30) desarrollan en paralelo sus tareas independientes. No modificar otra área como parte de una tarea local sin autorización e instrucciones específicas.
4. Una dependencia técnica puede bloquear una integración o aceptación concreta, pero no debe detener tareas independientes de las otras áreas.
5. Priorizar implementación verificable: código, datos permitidos, pruebas, integración y documentación. No sustituir trabajo técnico por actualizaciones de estado.
6. Ejecutar las comprobaciones pertinentes después de los cambios. Informar comandos, resultados observados, commit y limitaciones. No afirmar que algo compila, pasa pruebas, está entrenado, persistido o integrado sin evidencia de esa condición.
7. Diferenciar claramente datos sintéticos, borradores generados, datos humanos propios, corpus externos y anotaciones externas. Los fixtures no son corpus empírico ni gold.
8. No incluir en Git corpus descargados, datos privados, manuscritos, credenciales, claves, checkpoints privados ni artefactos excluidos por las instrucciones del área.
9. No copiar código, pesos ni software de terceros. Cumplir licencias, atribución, privacidad, condiciones de servicio y controles de acceso.
10. Si una instrucción de área es más específica y compatible con estas reglas, seguirla. Para permisos de datos y propiedad intelectual, consultar además `PROJECT_PERMISSIONS.md`.

## RUNTIME-30

Para `1/`, leer y seguir `1/INSTRUCCIONES_IA.md`. Su política transversal del 2026-12-06 es la instrucción vigente sobre corpus y entrenamiento y sustituye las secciones históricas incompatibles de `1/DIRECTIVA_TRABAJO_REAL_Y_CIERRE_2026-12-03.md`; esa directiva se conserva para trazabilidad y no revoca la autorización posterior. Preservar el texto canónico, límites, offsets, estructura documental y metadatos lingüísticos necesarios para COMPRENSIÓN-30. RUNTIME-30 no debe atribuirse la interpretación literaria final.

## Veracidad de informes

Cada informe de avance debe separar: implementado, probado, adquirido, auditado, entrenado, guardado de forma persistente, integrado y validado por personas competentes. No transferir métricas de otros repositorios, ramas o ejecuciones temporales como resultados del estado actual.

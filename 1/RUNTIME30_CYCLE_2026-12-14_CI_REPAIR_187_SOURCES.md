# RUNTIME-30 — reparación de CI y alineación del registro de 187 fuentes

Fecha: 2026-12-14  
Rama: `main`  
Commit base revisado: `d41591b963f5553685234e8e93ed03a438bee815`

## Diagnóstico reproducible

En la punta anterior de `main`, la compilación TypeScript y la auditoría del registro autorizado pasaban. La matriz de CI también pasaba en los motores estadístico, neuronal, especialista, checkpoints e integración. Los bloqueos se concentraban en los tests de adquisición y autorización:

- El test de derechos del compilador hebreo esperaba `SOURCE_LICENSE_UNVERIFIED`, pero el validador de lista cerrada rechazaba antes la alteración del año con `SOURCE_NOT_ALLOWLISTED`. Se actualizó la expectativa para reflejar el orden y la garantía reales del validador.
- El test de familias de origen no contabilizaba los 12 registros Soranoha añadidos al registro.
- El test de adquisición Soranoha comparaba el texto devuelto con el original sin aplicar el `.trim()` que ya forma parte de la normalización del adaptador.
- El test de autorización aún exigía 175 fuentes aunque el snapshot y el registro vigente ya contienen 187.

La ejecución de entrenamiento más reciente se detenía en las pruebas (353/356 aprobadas), antes de adquirir el corpus ampliado, entrenar o persistir un checkpoint nuevo. No se atribuye ningún aprendizaje a esa ejecución fallida.

## Cambios aplicados en este ciclo

1. Alineé las expectativas de los tests de adquisición con la lista cerrada y la normalización Soranoha existentes.
2. Actualicé el test de autorización para exigir 187 IDs y comprobar explícitamente las 12 entradas Soranoha.
3. Corregí los comentarios y mensajes operativos del guard de corpus que todavía describían el snapshot como 170/175 fuentes.
4. Actualicé el comentario del pipeline de adquisición para identificar el snapshot de 187 fuentes.
5. Añadí este registro de diagnóstico y modificación.

No amplié la lista autorizada, no cambié licencias, no admití fuentes nuevas en este commit, no relajé los filtros de privacidad/calidad y no modifiqué umbrales de evaluación, holdout ni aceptación. El cambio del texto japonés está solo en el test: la normalización de producción sigue eliminando espacios de borde.

## Composición del registro vigente

| Familia | Fuentes |
|---|---:|
| Archivos de repositorio CC0 / obras de dominio público verificadas | 106 |
| Common Voice sentence collectors CC0 | 31 |
| Project Gutenberg, verificados por obra | 32 |
| Escaneos de dominio público de Indonesia | 3 |
| MaCoCu CC0, TSV de frases con filtros estrictos | 3 |
| Soranoha, obras japonesas de dominio público con metadatos CC BY excluidos del entrenamiento | 12 |
| **Total** | **187** |

La expansión Soranoha eleva el registro japonés de 6 a 18 fuentes identificadas. Los cinco registros añadidos anteriormente para hebreo/noruego también forman parte del snapshot de 187. Registro autorizado no significa corpus ya descargado o entrenado.

## Aprendizaje y parámetros

Este commit corrige la verificación de CI; no entrena el modelo ni modifica parámetros o adaptadores. Por tanto:

- Idiomas con aprendizaje nuevo aceptado en este commit: **0**.
- Parámetros modificados por este commit: **0**.
- Métricas nuevas antes/después para los 30 idiomas: **ninguna**.
- Comprensión lingüística profunda acreditada: **0/30**.

Como antecedente separado, el informe del ciclo #772 (snapshot anterior de 170 fuentes) documenta mejoras independientes de predicción del siguiente punto Unicode en 30/30 idiomas. Ese resultado no equivale a comprensión semántica, traducción o interpretación y no se extrapola al snapshot actual de 187 fuentes.

## Estado de validación

La corrección queda pendiente de la nueva ejecución de CI originada por este commit. No se declara éxito ni aceptación de aprendizaje hasta que pasen las pruebas, finalice la adquisición/entrenamiento, se verifiquen hashes y cambios persistidos de parámetros, y haya comparaciones independientes antes/después sin regresiones por idioma.

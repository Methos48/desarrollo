# RUNTIME-30 — Comparabilidad real de la evaluación neuronal

**Fecha:** 2026-12-11  
**Rama:** `main`  
**Área:** `1/`

## Problema demostrado

El reentrenamiento completo del 11 de diciembre adquirió y validó 156/156 fuentes autorizadas, separó 30 obras completas como prueba independiente y entrenó con las 126 restantes. El motor neuronal procesó 882.704 puntos de código y actualizó 1.762.604 ejemplos.

La comparación pre/post presentó 5.970 ejemplos por checkpoint, pero no fijaba un vocabulario de salida común. Un checkpoint podía asignar probabilidad sobre un conjunto de caracteres distinto al del otro; comparar directamente su pérdida logarítmica confundía mejora predictiva con cambios de inventario/espacio de salida.

Resultado registrado: NLL medio 4,2166 → 4,3064 (+0,0898); Top-1 14,97 % → 15,46 % (+0,49 puntos porcentuales). En NLL: 10/30 idiomas mejoraron y 20/30 empeoraron. En Top-1: 16 mejoraron, 11 empeoraron y 3 quedaron iguales. El candidato fue rechazado y el checkpoint anterior no se sustituyó.

## Corrección implementada

- La evaluación admite un inventario explícito de salida compartido por ambos checkpoints.
- Las entradas contextuales que no pertenecen a ese inventario se representan de la misma forma en ambos modelos.
- Los objetivos que no están en el vocabulario compartido se excluyen de la métrica común y se cuentan explícitamente; no se mapean silenciosamente a dos clases `<unk>` potencialmente distintas.
- La evaluación informa tamaño del vocabulario común, tarea de evaluación y objetivos excluidos por idioma.
- El flujo pre/post crea la intersección determinista de los vocabularios anterior y candidato. Si la intersección tiene menos de 64 tokens, no declara la comparación como válida.
- La prueba independiente por obras completas permanece intacta: no se utiliza para seleccionar épocas ni para ajustar pesos.
- No se cambia la puerta de aceptación para convertir una regresión en éxito.

## Alcance de lo que mide

La comparación común sigue midiendo predicción del siguiente punto de código. No certifica comprensión semántica, morfológica, sintáctica o pragmática. La cobertura de caracteres nuevos se informa por separado y no se confunde con NLL comparable.

## Validaciones requeridas

1. Build TypeScript.
2. Prueba unitaria con checkpoints de vocabularios distintos y posiciones objetivo idénticas.
3. Suites de motores, entrenamiento aprobado y persistencia cifrada.
4. Reentrenamiento real con allowlist y holdouts independientes.
5. Métricas pre/post con inventario compartido, por idioma, antes de permitir sustituir el checkpoint aceptado.

**Estado inicial:** no se atribuye mejora lingüística al nuevo criterio hasta completar el nuevo ciclo y revisar sus métricas.

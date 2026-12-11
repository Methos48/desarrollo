# RUNTIME-30 — ampliación de familias morfológicas autosupervisadas (2026-12-11)

## Cambio

El preentrenamiento especialista ahora detecta, además de prefijos/sufijos y n-gramas de subpalabras, relaciones de forma entre tokens próximos que comparten un prefijo o sufijo de al menos tres grafemas y una proporción mínima de la forma más corta.

Las dos formas terminales se ordenan de forma determinista. Cada familia se convierte en una característica transitoria y se serializa únicamente como SHA-256, manteniendo el formato compacto del checkpoint. La misma extracción se utiliza durante el preentrenamiento y durante la inferencia mediante el adaptador especialista, por lo que las características pueden coincidir en el runtime sin guardar texto bruto en el artefacto.

## Alcance lingüístico

- Aporta señales candidatas de familias de superficie para patrones como una raíz compartida con terminaciones distintas o una terminación compartida con prefijos distintos.
- Mantiene límites por ventana de seis tokens y evita raíces demasiado cortas para reducir coincidencias triviales.
- Conserva soporte por documento y por obra autorizada independiente; los duplicados dentro de una oración no inflan el recuento.
- Se aplica de forma determinista en los 30 idiomas usando los grafemas Unicode del proyecto. No presupone que todas las lenguas tengan morfología concatenativa.

## Límites y validación

Una coincidencia no demuestra que dos palabras compartan lema, morfema, categoría gramatical o relación derivativa. No resuelve cambios internos de raíz, patrones no concatenativos, morfología tonal ni irregularidades por sí sola. Las características siguen siendo autosupervisadas y provisionales; no son gold, no son anotaciones humanas y no activan análisis de producción.

Se agregaron pruebas para familias de prefijo y sufijo repetidas en dos obras independientes, determinismo, rechazo de fragmentos demasiado cortos y preservación del estado provisional. El cambio requiere compilación y ejecución de la suite CI en main; no se declara validado hasta que ese workflow termine correctamente.

## Corpus y privacidad

El entrenamiento continúa limitado a la allowlist CC0 1.0 / dominio público ya aprobada, con partición por obras completas y holdout fuera del entrenamiento. No se añadió ningún corpus nuevo, código de terceros ni modelo/peso externo. No se persiste texto bruto ni se publican características literales.

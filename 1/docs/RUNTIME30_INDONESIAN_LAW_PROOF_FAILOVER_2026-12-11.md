# Recuperación de prueba legal indonesia en RUNTIME-30 — 2026-12-11

## Alcance de esta corrección

Esta intervención corrige un bloqueo de adquisición detectado en el workflow autorizado de entrenamiento #455 y un defecto independiente en una prueba de integridad del fallback MCM. No representa por sí misma aprendizaje nuevo ni mejora lingüística.

Repositorio: \`Methos48/desarrollo\`  
Rama: \`main\`  
Área: \`1/\`

## Diagnóstico reproducido

El entrenamiento #455 pasó la auditoría de la allowlist, compilación, pruebas previas y ciclo de checkpoint cifrado. Durante la adquisición de la única fuente de escaneo indonesio, \`acquireIndonesian\` consultó la referencia jurídica WIPO Lex (\`lawProofUrl\`) y recibió HTTP 403. La prueba legal se trataba como obligatoria, por lo que el proceso terminó antes de entrenar los motores.

En paralelo, la verificación #887 tuvo 181/182 pruebas aprobadas. La única falla era el fixture del SHA-1 Git blob: sus bytes codificaban las secuencias literales \`\\n\` y \`\\0\` en vez de saltos de línea y el byte NUL exigidos por el formato del objeto Git. La lógica de normalización Base64 del fallback no era la causa.

## Corrección legal

Se conserva WIPO Lex como primera referencia, fijada por el registro autorizado. Solo cuando la adquisición falla por transporte (por ejemplo, HTTP 403, errores de red agotados o estados transitorios admitidos) se consulta el PDF oficial de la base jurídica BPK:

- Ley: Undang-Undang Republik Indonesia Nomor 28 Tahun 2014.
- Fuente oficial: https://peraturan.bpk.go.id/Download/28018/UU%20Nomor%2028%20Tahun%202014.pdf
- Registro JDIH BPK: https://peraturan.bpk.go.id/Details/38690/uu-no-28-tahun-2014

El PDF se descarga por HTTPS desde el host incluido explícitamente en la allowlist de transporte, se escribe temporalmente con permisos restrictivos y se extrae con \`pdftotext\` (incluido en \`poppler-utils\`, instalado y comprobado por el workflow). La aceptación exige simultáneamente:

1. Identificación de la Ley 28/2014 de la República de Indonesia.
2. Artículo 58.
3. Inclusión de libros y otras obras escritas.
4. Plazo de 70 (\`tujuh puluh\`) años.
5. Extensión del plazo después del fallecimiento del autor (\`meninggal dunia\`).

Una respuesta primaria que llegue con contenido incorrecto, incompleto o contradictorio no activa el fallback: se rechaza. Un PDF de respaldo que no satisfaga todos los criterios también se rechaza. No se debilitan las pruebas preexistentes de Wikimedia Commons (estado de dominio público en Indonesia, identidad de obra/autor y metadatos), ni la comprobación del tamaño/SHA-1 del PDF escaneado ni el control de páginas OCR.

El resultado de adquisición conserva la URL, el SHA-256 del documento legal, el proveedor utilizado y el motivo de fallback. El texto de la ley se usa exclusivamente como prueba jurídica; no se entrega al corpus lingüístico.

## Corrección de la prueba Git blob

El fixture MCM ahora codifica saltos de línea reales en el contenido de prueba y el byte NUL real en el encabezado \`blob <size>\\0\`. La prueba sigue verificando tamaño y SHA-1 exactos del objeto Git y continúa exigiendo fallback solo después de un fallo de transporte del endpoint raw.

## Pruebas añadidas o reparadas

En \`tests/acquire-train-approved-literature-runtime30.test.mjs\`:

- fixture multilínea: cálculo de Git blob SHA-1 sobre los bytes correctos;
- WIPO Lex HTTP 403 seguido de validación positiva del PDF oficial BPK;
- rechazo del PDF BPK cuando no demuestra el artículo 58 y el plazo exacto;
- ruta primaria WIPO Lex: se mantiene la exigencia de artículo 58 y plazo por fallecimiento.

## Evidencia externa de la norma

La copia oficial publicada por BPK contiene el artículo 58(1): incluye libros, panfletos y otras obras escritas, con protección durante la vida del autor y 70 años después de su fallecimiento, contados desde el 1 de enero del año siguiente. La página de JDIH BPK identifica la norma como Ley 28/2014 y registra su estado como vigente. Fuentes consultadas el 11 de diciembre de 2026:

- PDF oficial, página del artículo 58: https://peraturan.bpk.go.id/Download/28018/UU%20Nomor%2028%20Tahun%202014.pdf#page=28
- Registro oficial JDIH BPK: https://peraturan.bpk.go.id/Details/38690/uu-no-28-tahun-2014

## Estado de aceptación al registrar la corrección

El código y las pruebas fueron enviados a \`main\` en los commits:

- \`2a2347ee442276f84da8e11d3ba4b5619f8afc1f\` — fallback legal oficial BPK y validación estricta.
- \`9408c9172e948394d4cd68b1a6a2c89a9a85c220\` — fixture Git blob corregido y pruebas de fallback.

Al registrar esta documentación, las ejecuciones de CI correspondientes estaban en curso. La compilación TypeScript del run de verificación #888 había terminado correctamente; los jobs de pruebas y el entrenamiento #456 todavía no habían completado. No se declara que el fallback haya adquirido ya el escaneo real, ni que se hayan entrenado motores, guardado nuevos checkpoints o mejorado métricas.

## Criterio de cierre

La reparación técnica se acepta solo después de que las pruebas pertinentes pasen en CI y el entrenamiento supere la adquisición, el OCR y las verificaciones de procedencia. El aprendizaje se acepta por idioma únicamente cuando existan nuevos datos autorizados, cambios verificables en parámetros/adaptadores, evaluación independiente antes/después sin fuga y ausencia de regresiones. Hasta entonces, el conteo de idiomas con aprendizaje nuevo aceptado es cero.

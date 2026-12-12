# RUNTIME-30 — corrección de metadatos de integridad opcionales en escaneos indonesios

Fecha: 2026-12-12  
Repositorio: `Methos48/desarrollo`, rama `main`, área `1/`.

## Incidente reproducido

El ciclo `48967436443` terminó durante adquisición con `SOURCE_FILE_HASH_MISMATCH` al procesar `commons-id-sair-rempah-rempah-1918`. El registro canónico declara `expectedFileBytes: null` y `expectedFileSha1: null` para esa obra. El adquiridor comprobaba `expectedFileBytes !== undefined`, por lo que interpretaba el valor nulo como un tamaño obligatorio y comparaba la longitud real del PDF con `null` (equivalente a cero).

La fuente no podía alcanzar la verificación OCR ni incorporarse al entrenamiento aunque el registro no le hubiese fijado todavía un pin binario.

## Corrección

Se centralizó la validación en `verifyRuntime30IndonesianPdfPins`:

- `null` y `undefined` significan que ese pin no está fijado y no se comparan.
- Cada tamaño no nulo debe ser entero positivo y coincidir exactamente.
- Cada SHA-1 no nulo debe tener 40 dígitos hexadecimales y coincidir exactamente con los bytes recibidos.
- Los bytes siguen sujetos a la comprobación de PDF y a las verificaciones de derechos, autoría, jurisdicción, OCR y procedencia existentes.

No se desactiva ni se debilita ningún pin explícito.

## Pruebas

La regresión cubre metadatos nulos, campos ausentes, pins válidos, tamaño incorrecto, SHA-1 incorrecto y formato de SHA-1 inválido. La adquisición real y el aprendizaje permanecen pendientes de la siguiente ejecución completa; esta corrección por sí sola no cuenta como aprendizaje lingüístico.

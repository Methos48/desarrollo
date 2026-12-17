# RUNTIME-30 — aislamiento de fuente MaCoCu que excede cuarentena (2026-12-11)

## Evidencia del incidente

La adquisición de `macocu-uk-en-10` llegó al control de filas de anchura
incorrecta. El límite por fuente permaneció en 5.000; la ejecución se detuvo
al observar la fila mal formada número 5.001, antes de aceptar esa fuente.
La distribución de anchuras observada fue: 1.688 filas de 27 columnas,
1.008 de 29, 1.128 de 22, 956 de 21, además de otras anchuras. No se intentó
reparar, completar, recortar o realinear filas.

En el mismo ciclo, la fuente griega MaCoCu sí superó MD5, filtros y muestreo:
960 registros únicos seleccionados, 24.000 puntos de código y 573 dominios.
La fuente turca fue rechazada limpiamente porque su muestra filtrada no llegó
al mínimo. El error de cuarentena ucraniano abortó también las adquisiciones
independientes restantes y evitó iniciar entrenamiento.

## Corrección

El parser ahora emite `SOURCE_QUARANTINE_LIMIT_EXCEEDED` exclusivamente cuando
se sobrepasa el techo de filas mal formadas. La ruta MaCoCu sigue drenando el
stream completo y compara el MD5 con el pin autorizado antes de propagar el
error. Si los bytes no coinciden, se mantiene la ruta de reintento por fallo de
transporte; si coinciden, el orquestador pone en cuarentena esa fuente concreta
y deja continuar los otros orígenes.

Los errores de cabecera, esquema, codificación, corrupción gzip, checksum,
derechos y demás fallos de integridad siguen siendo fatales según su política
actual. El máximo de 5.000 filas no cambia; tampoco cambian la proporción de
cuarentena, filtros PII, calidad, idioma, dirección ni alineación.

## Pruebas

- El parser entrega un código separado al superar el límite de cuarentena.
- El adaptador incluye ese error en la clasificación de errores que requieren
  checksum completo.
- El orquestador pone en cuarentena solo una fuente MaCoCu con el nuevo código.
- Un error de cabecera MaCoCu continúa siendo fatal.
- El mismo código fuera de una fuente MaCoCu continúa siendo fatal.

La corrección no marca Ucrania como aceptada ni cuenta esas filas como ejemplos.
Su objetivo es que el rechazo de un corpus con demasiadas filas defectuosas no
bloquee otros corpus autorizados y válidos.

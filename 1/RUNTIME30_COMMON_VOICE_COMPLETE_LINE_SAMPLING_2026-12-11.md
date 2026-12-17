# RUNTIME-30 — ajuste del muestreo Common Voice a longitudes variables (2026-12-11)

La primera versión del muestreador por líneas falló tres pruebas porque las
líneas cercanas a cada punto medio podían ser demasiado largas para el
presupuesto estimado. También se descubrió que tres fixtures de adquisición
usaban un único texto continuo para simular todos los tipos de fuente,
incluidos archivos Common Voice que en producción contienen una frase por
línea.

La revisión usa buckets de posiciones del archivo con una cuota Unicode
independiente por bucket. Dentro de cada bucket examina registros completos
desde el centro hacia ambos extremos. Si las frases largas dejan capacidad
sin usar y la muestra no alcanza el mínimo, reduce el número de buckets y
redistribuye la cuota; nunca divide ni reescribe una línea. La muestra final
se restaura al orden original y sigue limitada por el presupuesto máximo.

Se corrigieron los tres fixtures para que los tipos Common Voice produzcan
frases separadas por LF, mientras los libros continúan simulándose como texto
continuo. Se añadió una prueba con longitudes heterogéneas que exige cubrir el
inicio y el final del archivo, mantener el orden, no superar el presupuesto
y conservar cada registro seleccionado literalmente.

El mínimo de muestras, los filtros lingüísticos, las licencias, los límites de
privacidad y la allowlist no cambian. Esta modificación aún no se contabiliza
como aprendizaje hasta que la siguiente adquisición y entrenamiento complete
y mida el delta.


## Auditoría y saneamiento por registro — 2026-12-11

Se amplió la inspección de los archivos Common Voice fijados en el commit del
proveedor. Entre las fuentes descargables bajo el límite del lector de GitHub,
la auditoría encontró 12 duplicados exactos en árabe y 39 en francés, una
dirección web en alemán y un carácter de control U+0002 en una línea inglesa.
Los detectores básicos no encontraron correos, secuencias telefónicas ni
direcciones IPv4 en esas fuentes. El archivo bengalí (60.396.401 bytes) excede
el límite de respuesta del lector usado para esta auditoría y no se afirma que
su contenido haya sido inspeccionado línea por línea.

El adaptador ahora:
- verifica primero el Git blob SHA-1 y tamaño del archivo original fijado;
- normaliza separadores a LF y líneas a Unicode NFC;
- omite líneas vacías, duplicados exactos, controles Unicode Cc y líneas con
  email, URL, IPv4 o secuencias telefónicas de al menos ocho dígitos;
- conserva el primer registro de cada frase y registra contadores agregados
  de entrada, conservación y rechazo.

Los hashes siguen correspondiendo a los bytes originales; el hash del texto
describe el material transformado. Los contadores no incluyen texto, líneas,
identificadores personales ni contenido privado. Se mantienen los filtros de
idioma, presupuesto y el muestreo de frases completas. La eliminación por
patrones es una defensa heurística, no una certificación de anonimización.


### Precisión del detector telefónico

Se añadieron exclusiones para fechas numéricas reconocibles con grupos
`YYYY-MM-DD`, `YYYY/MM/DD`, `DD-MM-YYYY` y `MM/DD/YYYY`. Una fecha no debe
contabilizarse como teléfono ni provocar la eliminación de toda la frase.
La prueba incorpora `2024-12-11` y exige que el registro permanezca intacto.

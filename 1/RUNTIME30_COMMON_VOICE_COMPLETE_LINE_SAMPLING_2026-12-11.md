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

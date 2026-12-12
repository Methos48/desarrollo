# RUNTIME-30 — revisión de corpus multilingües adicionales

Fecha: 2026-12-08  
Repositorio: `Methos48/desarrollo`, rama `main`, carpeta `1/`.

## Decisión ejecutiva

Se identificaron tres recursos con potencial de acelerar la cobertura, pero ninguno debe incorporarse de forma masiva a la allowlist sin auditoría documental. Esta revisión registra candidatos y límites; no afirma adquisición ni entrenamiento.

## 1. PleIAs Common Corpus

- Ficha: https://huggingface.co/datasets/PleIAs/common_corpus
- Declara 2,27 billones de tokens, 33 idiomas con más de mil millones de tokens y metadatos por documento con identificador, licencia, fecha, título, creador, idioma, recuentos y texto.
- Incluye libros, prensa, documentos científicos, gobierno/legal, web, código y datos semánticos.
- **Decisión:** candidato prioritario para extracción selectiva, pero no descargar ni entrenar el conjunto completo. La licencia es mixta; solo admitir documentos cuya licencia individual demuestre CC0-1.0 o dominio público verificable. Rechazar CC BY, CC BY-SA, MIT y cualquier licencia incompatible con la política estricta del proyecto.
- Antes de admitir: fijar commit/dataset revision, verificar hashes de shards, exigir licencia y URL de origen por documento, autor/fecha cuando existan, idioma, deduplicación por obra, auditoría PII multilingüe y separación por obra entre entrenamiento y evaluación.
- La declaración de cobertura de 33 idiomas no demuestra disponibilidad suficiente de cada uno de los 30 idiomas objetivo.

## 2. BYOB Public-Domain Book Corpus

- Ficha: https://huggingface.co/datasets/disco-jack-basement/byob-pd-book-corpus
- La ficha declara CC0-1.0 para el paquete, 36,3 GB, más de 250 millones de filas y obras procedentes de Project Gutenberg, Standard Ebooks, Internet Archive y Wikisource. Declara literatura, filosofía y ciencia en múltiples idiomas europeos, además de ucraniano.
- **Decisión:** candidato para auditoría por obra; no admitir el paquete completo todavía. La ficha advierte que el material de aparato editorial de Wikisource puede estar bajo CC BY-SA, que el estatus de dominio público debe verificarse en la jurisdicción de uso y que las fuentes se consolidan por autor en algunos niveles. La etiqueta CC0 del paquete no basta para convertir cada texto fuente en CC0.
- Requisitos antes de admitir: recuperar el manifiesto de cada nivel; separar cada obra y cada edición; verificar autor, fecha de publicación, país/jurisdicción, URL original y dominio público en Brasil y en la jurisdicción relevante; eliminar aparato editorial no autorizado; calcular SHA-256 por obra; identificar idioma real y revisar duplicados/traducciones.
- **Cobertura:** no es una solución para los 30 idiomas. La propia ficha enumera principalmente idiomas europeos y no demuestra cobertura para árabe, bengalí, hindi, urdu, persa, coreano, tailandés, tamil, vietnamita, mandarín y otros idiomas de la lista completa.

## 3. Harvard Library Public Domain Corpus

- Página: https://library.harvard.edu/services-tools/harvard-library-public-domain-corpus
- Declara aproximadamente un millón de libros, 220 mil millones de tokens y más de 230 idiomas.
- **Decisión:** no usar en el ciclo automático actual. El acceso exige solicitud y el uso del corpus se limita a fines no lucrativos, educativos y de investigación; además, la biblioteca advierte que la determinación de dominio público puede variar por jurisdicción y que pueden existir restricciones de privacidad, publicidad, donantes u otras.
- Los metadatos bibliográficos sí se ofrecen bajo CC0-1.0; esto no convierte automáticamente el texto de los libros en CC0.
- Solo reconsiderar mediante revisión contractual y jurídica explícita de las condiciones de acceso, del uso previsto y del estatus de cada obra.

## 4. United Nations Parallel Corpus

- Página oficial: https://www.un.org/dgacm/en/content/uncorpus
- La ONU declara que los registros oficiales y documentos parlamentarios incluidos son de dominio público y están disponibles principalmente en sus seis idiomas oficiales: árabe, chino, inglés, francés, ruso y español. Incluye alineación por oración y metadatos documentales.
- **Decisión:** candidato de adquisición de prioridad media para evaluación de registro formal, sintaxis, terminología y alineación multilingüe en esos seis idiomas; no sustituye literatura ni demuestra comprensión narrativa. La documentación exige reconocer a la ONU como fuente y contiene un descargo de responsabilidad; conservar esa atribución y sus términos junto a cada registro.
- Antes de admitir: descargar solo desde el sitio oficial, fijar versión y hashes, guardar símbolo documental/fecha/idioma/URL, comprobar integridad de pares alineados, PII y duplicados, y mantenerlo separado del conjunto de validación independiente.

## Orden recomendado

1. **ONU:** pequeño alcance lingüístico pero declaración explícita de dominio público y utilidad para alineación; piloto controlado de seis idiomas.
2. **BYOB:** posible aporte literario; auditoría por obra imprescindible debido a mezcla de fuentes y material editorial.
3. **Common Corpus:** mayor potencial de volumen y variedad; filtro de licencia a nivel documento y revisión PII antes de cualquier adquisición.
4. **Harvard:** mantener fuera del pipeline automático mientras las condiciones de acceso y uso no encajen con el proyecto.

## Regla de seguridad y veracidad

Esta revisión no cambia la allowlist, no descarga textos, no modifica el modelo y no acredita obras adquiridas. Cada recurso pasa a entrenamiento solo tras cumplir la política RUNTIME-30: CC0-1.0 o dominio público verificable por obra, procedencia, jurisdicción, licencia, hash SHA-256, revisión PII y registro reproducible. Mantener métricas separadas de fuentes registradas, adquiridas, validadas, procesadas, entrenadas y evaluadas.

## Verificación adicional del recurso oficial de Naciones Unidas

Consulta de la página oficial DGACM y su página de descarga:

- Corpus UN v1.0: https://www.un.org/dgacm/en/node/5471
- Descarga oficial: https://www.un.org/dgacm/en/content/uncorpus/Download
- Documentación y términos: https://www.un.org/dgacm/en/content/uncorpus
- El corpus contiene registros oficiales y otros documentos parlamentarios de dominio público de la ONU, principalmente en árabe, chino, inglés, francés, ruso y español.
- Periodo de publicación del contenido: 1990–2014; documentos traducidos manualmente y alineados a nivel de oración.
- La ficha oficial informa 799.276 documentos y 1.727.539 pares de documentos alineados. La distribución ofrece XML TEI por idioma, bitextos de texto plano y un subconjunto alineado en seis idiomas.
- Los documentos de 2015 se reservaron para conjuntos oficiales de desarrollo y prueba. RUNTIME-30 debe mantenerlos fuera del entrenamiento si se utiliza esa partición, para evitar contaminación de evaluación.
- La descarga oficial divide algunos archivos en partes de hasta 1 GB; el ensamblado debe verificar que todas las partes requeridas estén presentes antes de extraer.
- Debe conservarse la atribución obligatoria a Naciones Unidas y la cita bibliográfica Ziemski, Juncys-Dowmunt y Pouliquen (LREC 2016), además del descargo oficial. El recurso no declara otras restricciones de uso.
- **Aplicación recomendada:** entrenamiento/validación de alineación, terminología institucional, registro formal y contrastes sintácticos entre los seis idiomas. No es corpus de ficción y no puede acreditar comprensión narrativa, personajes, trama o pragmática literaria.

La página de Hugging Face `Helsinki-NLP/un_pc` no debe sustituir la descarga original: su campo de licencia aparece como `other` y su ficha de privacidad/metadatos es incompleta. Si se integra, adquirir desde el portal oficial DGACM, conservar la partición de 2015 separada y generar un manifiesto local de hashes por cada archivo y documento.

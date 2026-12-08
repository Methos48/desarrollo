# RUNTIME-30 — HPLT v3: descubrimiento de candidatos, no corpus autorizado

**Fecha de auditoría:** 2026-12-08  
**Repositorio:** `Methos48/desarrollo` · rama `main` · carpeta `1/`  
**Estado:** `DISCOVERY_ONLY_NOT_TRAINING_APPROVED`

## Hallazgo y decisión

HPLT Monolingual Datasets 3.0 ofrece una fuente de **descubrimiento** de URLs y metadatos para idiomas con poca cobertura. El catálogo declara 198 combinaciones idioma-escritura y publica mapas de descarga por idioma. Sin embargo, sus propios términos distinguen expresamente:

- HPLT **no es titular del texto** extraído de las fuentes web.
- HPLT licencia bajo CC0 **el empaquetado del conjunto de datos**.
- El usuario del dataset sigue siendo responsable de que el uso del texto cumpla la legislación aplicable.

Por tanto, CC0 del empaquetado no prueba que cada documento fuente sea CC0 ni de dominio público. **No importar el texto HPLT directamente al entrenamiento de RUNTIME-30.** Sí puede usarse el catálogo y sus metadatos para localizar URLs originales, siempre que después se compruebe individualmente la titularidad/licencia del documento original.

Fuente primaria: https://hplt-project.org/datasets/v3.0  
Términos de uso: https://hplt-project.org/datasets/v3.0#terms-of-use-and-takedown

## Idiomas prioritarios: disponibilidad de descubrimiento

El catálogo v3 muestra grandes colecciones para los ocho idiomas con menor número de fuentes del registro RUNTIME-30. Los tamaños indicados son los tamaños de descarga publicados por HPLT, no texto legalmente aprobado para nuestro entrenamiento.

| Idioma RUNTIME-30 | Código HPLT v3 | Tamaño publicado |
|---|---|---:|
| Indonesio | `ind_Latn` | 256.15 GB |
| Turco | `tur_Latn` | 228.90 GB |
| Griego moderno | `ell_Grek` | 155.95 GB |
| Rumano | `ron_Latn` | 152.99 GB |
| Danés | `dan_Latn` | 87.36 GB |
| Sueco | `swe_Latn` | 168.80 GB |
| Checo | `ces_Latn` | 182.92 GB |
| Noruego Bokmål | `nob_Latn` | 75.05 GB |
| Noruego Nynorsk | `nno_Latn` | 2.24 GB |

Mapas de URL por idioma (índice de descubrimiento, no autorización de entrenamiento):

- https://data.hplt-project.org/three/sorted/ind_Latn.map
- https://data.hplt-project.org/three/sorted/tur_Latn.map
- https://data.hplt-project.org/three/sorted/ell_Grek.map
- https://data.hplt-project.org/three/sorted/ron_Latn.map
- https://data.hplt-project.org/three/sorted/dan_Latn.map
- https://data.hplt-project.org/three/sorted/swe_Latn.map
- https://data.hplt-project.org/three/sorted/ces_Latn.map
- https://data.hplt-project.org/three/sorted/nob_Latn.map
- https://data.hplt-project.org/three/sorted/nno_Latn.map

## Flujo seguro de conversión de candidato a fuente aprobada

1. Consultar el índice/metadatos para descubrir una URL original y su procedencia; no descargar masivamente los shards de 75–256 GB.
2. Recuperar solo el documento original identificado y conservar URL canónica, autor, título, fecha/edición y país/territorio relevante.
3. Verificar que la obra concreta esté bajo CC0 1.0 o sea de dominio público verificable en el territorio aplicable. No aceptar la licencia CC0 del empaquetado HPLT como prueba suficiente.
4. Rechazar páginas con derechos reservados, licencias ambiguas, atribución obligatoria incompatible con la política vigente, restricciones no comerciales, privacidad/PII no resuelta o metadatos insuficientes.
5. Calcular SHA-256 del archivo original y del texto normalizado; registrar fecha de adquisición, versión, licencia y URL de la prueba legal.
6. Solo después de la auditoría, proponer un nuevo ID al registro canónico y a su snapshot de autorización. Hasta entonces, el documento no se cuenta como fuente aprobada ni puede entrar al entrenamiento.
7. Separar el texto bruto privado de Git, logs y artefactos públicos; persistir únicamente los checkpoints cifrados permitidos.

## Impacto en el estado actual

- El registro canónico de entrenamiento permanece en **141 fuentes**; esta nota no agrega ni autoriza fuentes.
- La cobertura por idioma permanece 30/30, con la brecha cuantificada en `PRIORIDAD_ADQUISICION_CORPUS_RUNTIME30_2026-12-08.md`.
- HPLT v3 pasa a ser un índice de candidatos para el proceso de adquisición legal por documento.
- No declarar progreso de entrenamiento a partir de tamaños de descarga, número de URLs o conteos de documentos HPLT.
- La adquisición real se acredita únicamente cuando los documentos individuales superan la auditoría de derechos y quedan incorporados al snapshot autorizado.

## Criterio para acelerar sin degradar la calidad

Procesar primero los mapas de los ocho idiomas prioritarios, pero hacerlo con límites de tamaño y concurrencia. El primer lote debe ser una pequeña selección de URLs de alta calidad y procedencia clara, validada una a una; no una descarga masiva. Una vez aprobadas, distribuir el presupuesto de entrenamiento equitativamente entre los 30 idiomas, no proporcionalmente al tamaño de HPLT.

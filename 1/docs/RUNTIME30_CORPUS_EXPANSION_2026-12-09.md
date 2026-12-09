# RUNTIME-30 — ampliación de literatura autorizada para griego, danés y noruego

Fecha de actualización: 2026-12-09.  
Rama: `main`.  
Registro canónico: `data/external-corpus/authorized-literature-sources-v1.json`.

## Fuentes incorporadas

Las cinco fichas son registros individuales de Project Gutenberg, con prueba de dominio público en EE. UU. y verificación territorial adicional para Brasil:

| Idioma | Obra | Autor | eBook | Release |
|---|---|---|---:|---|
| Danés | Det graa Hus | Herman Bang (1857–1912) | 12987 | 2004-07-22 |
| Danés | Stuk | Herman Bang (1857–1912) | 12698 | 2004-06-01 |
| Griego | Έργα Ποιήματα - Πεζά Τόμος Πρώτος | Kostas Krystalles (1868–1894) | 34169 | 2010-10-30 |
| Griego | Αι δύο διαθήκαι | Polyvios Demetrakopoulos (1864–1922) | 32796 | 2010-06-13 |
| Noruego | Sult | Knut Hamsun (1859–1952) | 30027 | 2009-09-19 |

Se retiró `Φθινόπωρο` del lote por la discrepancia de codificación observada en su archivo de texto plano. Se sustituyó por `Αι δύο διαθήκαι`: su ficha oficial identifica idioma griego moderno, autor, eBook y estado “Public domain in the USA”; el texto plano oficial expone caracteres griegos legibles y documenta la normalización del sistema tonal a monotónico. La adquisición sigue exigiendo UTF-8 estricto.

## Verificación territorial

El artículo 41 de la Lei 9.610/1998 de Brasil establece 70 años contados desde el 1 de enero siguiente al fallecimiento del autor. Fechas derivadas:

| Autor | Fallecimiento | Inicio de dominio público derivado |
|---|---:|---|
| Herman Bang | 1912 | 1983-01-01 |
| Kostas Krystalles | 1894 | 1965-01-01 |
| Polyvios Demetrakopoulos | 1922 | 1993-01-01 |
| Knut Hamsun | 1952 | 2023-01-01 |

El pipeline vuelve a consultar la fuente legal oficial, verifica el artículo 41, el plazo y la fecha. Conserva SHA-256 del texto, de la evidencia legal y de la descarga original. Ningún recurso se considera adquirido o entrenado por su mera presencia en el registro.

## Mejoras operativas

- El registro mantiene exactamente 147 IDs autorizados y los 30 idiomas.
- Danés, griego y noruego conservan cuatro fuentes registradas cada uno.
- Las solicitudes a Project Gutenberg se serializan con una cola FIFO para evitar ráfagas concurrentes.
- La evidencia legal brasileña común se descarga una sola vez por implementación de transporte y se reutiliza por SHA-256 entre los registros, manteniendo la verificación individual de cada obra/fecha.
- Los textos y checkpoints permanecen fuera de Git. Solo se versionan código, pruebas y metadatos.

## Resultado del primer intento

El 2026-12-09 se adquirieron 142 fuentes previas; fallaron cinco solicitudes de Gutenberg por agotamiento de reintentos de red. El pipeline se detuvo antes del entrenamiento al faltar suficiente texto griego. Este cambio corrige el control de concurrencia y sustituye el archivo griego que podía producir una discrepancia UTF-8. La adquisición/entrenamiento se contará únicamente al completar el siguiente workflow.

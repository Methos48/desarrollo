# RUNTIME-30 — ampliación de literatura autorizada para griego, danés y noruego

Fecha de incorporación al registro: 2026-12-09.  
Rama: `main`.  
Registro canónico: `data/external-corpus/authorized-literature-sources-v1.json`.

## Fuentes añadidas

Se incorporan cinco obras como registros independientes de Project Gutenberg:

| Idioma | Obra | Autor | eBook | Última actualización conocida |
|---|---|---|---:|---|
| Danés | Det graa Hus | Herman Bang (1857–1912) | 12987 | 2024-10-28 |
| Danés | Stuk | Herman Bang (1857–1912) | 12698 | 2024-10-28 |
| Griego | Έργα Ποιήματα - Πεζά Τόμος Πρώτος | Kostas Krystalles (1868–1894) | 34169 | No indicada en la ficha consultada |
| Griego | Φθινόπωρο | Kostantinos Chatzopoulos (1868–1920) | 20175 | 2007-09-11 |
| Noruego | Sult | Knut Hamsun (1859–1952) | 30027 | 2024-10-24 |

Las fichas oficiales identifican el idioma y declaran “Public domain in the USA”. Las URLs de adquisición apuntan al texto plano de cada eBook; el adaptador comprueba los derechos, autor, título, idioma, marcadores Gutenberg y decodificación UTF-8.

## Revisión territorial adicional para Brasil

Cada registro conserva la prueba de Project Gutenberg y añade evidencia territorial para Brasil. El artículo 41 de la Lei 9.610/1998 establece 70 años contados desde el 1 de enero del año siguiente al fallecimiento del autor. Las fechas derivadas son:

| Autor | Fallecimiento | Inicio de dominio público derivado |
|---|---:|---|
| Knut Hamsun | 1952 | 2023-01-01 |
| Herman Bang | 1912 | 1983-01-01 |
| Kostas Krystalles | 1894 | 1965-01-01 |
| Kostantinos Chatzopoulos | 1920 | 1991-01-01 |

Durante la adquisición, el adaptador vuelve a consultar la ley oficial, verifica el artículo 41 y el plazo de setenta años, y registra el SHA-256 de esa prueba junto con el SHA-256 del archivo de cada obra. Si descarga, codificación, metadatos o prueba jurídica fallan, la fuente queda rechazada. La revisión no presupone que una capa editorial excepcional esté libre de derechos.

## Cambios técnicos

- Allowlist: 142 → 147 IDs; snapshot actualizado al 2026-12-09.
- Fuentes: danés 2 → 4; griego 2 → 4; noruego 3 → 4.
- La guardia verifica por eBook autor, título, idioma, ID, URL, fechas de edición y evidencia territorial.
- El informe privado registra versión del eBook, hora de adquisición, SHA-256 del texto y SHA-256 de la prueba jurídica.
- Textos fuente y checkpoints siguen fuera de Git; este cambio solo incorpora código y metadatos.

## Estado

La incorporación al registro autoriza la adquisición; no afirma por sí sola que las obras se hayan descargado o entrenado. Ese estado solo se contará tras un job privado completado que confirme descarga, idioma, licencia, hashes y consumo por los motores. La predicción del siguiente carácter sigue siendo una tarea ortográfica y no demuestra comprensión semántica.

# RUNTIME-30 — ampliación de corpus literario español (14-12-2026)

## Alcance de esta versión

Se incorporan seis obras españolas adicionales al registro cerrado, cada una con identidad individual, autor, año de fallecimiento, ficha oficial de Project Gutenberg, URL de texto plano y evidencia territorial de dominio público. La autorización queda versionada en el snapshot **193** (antes 187): 193 fuentes en 30 idiomas; Project Gutenberg pasa de 32 a 38 entradas; el español pasa de 8 a 14 fuentes registradas.

| Obra | Autor | Fallecimiento | eBook | Dominio público en Brasil desde |
|---|---|---:|---:|---:|
| La Regenta | Leopoldo Alas | 1901 | 17073 | 1972-01-01 |
| El abuelo (Novela en cinco jornadas) | Benito Pérez Galdós | 1920 | 66488 | 1991-01-01 |
| Niebla (Nivola) | Miguel de Unamuno | 1936 | 49836 | 2007-01-01 |
| Azul... | Rubén Darío | 1916 | 52894 | 1987-01-01 |
| Fortunata y Jacinta: dos historias de casadas | Benito Pérez Galdós | 1920 | 17013 | 1991-01-01 |
| Tradiciones peruanas | Ricardo Palma | 1919 | 21282 | 1990-01-01 |

Las fichas individuales de Project Gutenberg identifican autor, título, español y condición de dominio público en EE. UU. Las fechas brasileñas se calculan aplicando el artículo 41 de la Lei 9.610/1998: los derechos patrimoniales duran 70 años desde el 1 de enero siguiente al fallecimiento. Para las seis obras, ese plazo ya había vencido antes de 2026. Esta verificación territorial se registra por obra; no se deduce una licencia CC0 para el texto ni se atribuyen derechos más amplios que los documentados.

## Integridad del entrenamiento

La selección independiente reserva una obra completa y no vista por idioma para evaluación; esa obra no se usa para entrenar. Si las seis adquisiciones españolas pasan integridad, idioma y controles de calidad, como máximo cinco podrán entrar en la partición de entrenamiento y una quedará fuera como holdout. Las obras no se cuentan como aprendizaje por añadirse al registro o descargarse.

Al momento de este commit, **la adquisición, el cambio de parámetros y la mejora pre/post aún no están acreditados**. El ciclo automatizado debe comprobar URL/encabezado/hash, texto elegible, separación de fuentes, cambios verificables de parámetros y evaluación independiente por idioma sin regresiones. Si no pasa esos controles, el checkpoint candidato se rechaza y no se declara aprendizaje.

No se incorpora texto fuente, extractos ni corpus bruto al repositorio. La política de persistencia privada/cifrada y la prohibición de publicar o commitear checkpoints en claro permanecen sin cambios.

## Referencias de derechos y procedencia

- Project Gutenberg, [La Regenta](https://www.gutenberg.org/ebooks/17073).
- Project Gutenberg, [El abuelo](https://www.gutenberg.org/ebooks/66488).
- Project Gutenberg, [Niebla](https://www.gutenberg.org/ebooks/49836).
- Project Gutenberg, [Azul...](https://www.gutenberg.org/ebooks/52894).
- Project Gutenberg, [Fortunata y Jacinta](https://www.gutenberg.org/ebooks/17013).
- Project Gutenberg, [Tradiciones peruanas](https://www.gutenberg.org/ebooks/21282).
- Brasil, [Lei 9.610/1998, artículo 41](https://www.planalto.gov.br/ccivil_03/leis/l9610.htm).

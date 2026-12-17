# Brecha de adquisición por variante regional — RUNTIME-30
**Fecha:** 2026-12-10  
**Rama:** `main`  
**Registro auditado:** `authorized-literature-sources-v1.json` (156 fuentes)  
**Catálogo:** 30 idiomas base + 67 etiquetas regionales (97 etiquetas totales)

## Resultado exacto de la comparación registro ↔ catálogo

- Los 30 idiomas base tienen fuentes autorizadas registradas.
- Solo **19/67 variantes (28,4 %)** tienen al menos una fuente con locale exacto en la allowlist.
- **48/67 variantes (71,6 %)** no tienen una fuente exacta permitida registrada.
- Hay cinco locales ingleses presentes en el registro (`en-IE`, `en-IN`, `en-JM`, `en-NZ`, `en-ZA`) que el catálogo curado aún no acepta; se mantienen visibles como oportunidades de revisión, no se cuentan como cobertura del catálogo ni como variantes entrenadas.
- Tener una fuente exacta autorizada no equivale a que se haya adquirido o entrenado correctamente. La cobertura real de entrenamiento debe confirmarse con los eventos `variant-neural-training-completed` y sus métricas por locale. La última ejecución completa observada entrenó 19 locales exactos; no hay evidencia de entrenamiento exacto de las 48 variantes restantes.

## Variantes con fuentes exactas ya registradas

| Locale | Idioma base | Fuentes exactas |
|---|---:|---:|
| en-US | en | 1 |
| en-GB | en | 1 |
| en-CA | en | 3 |
| en-AU | en | 2 |
| zh-Hans | zh | 4 |
| zh-Hant | zh | 4 |
| zh-CN | zh | 1 |
| es-ES | es | 3 |
| es-MX | es | 3 |
| fr-FR | fr | 3 |
| fr-CA | fr | 2 |
| de-DE | de | 3 |
| de-AT | de | 3 |
| pt-BR | pt | 3 |
| pt-PT | pt | 3 |
| sv-SE | sv | 1 |
| id-ID | id | 1 |
| nb-NO | no | 1 |
| nn-NO | no | 1 |

## Variantes que necesitan adquisición exacta

| Idioma base | Locales sin fuente exacta |
|---|---|
| zh | zh-Hans-CN, zh-Hant-TW, zh-Hant-HK, zh-TW, zh-HK |
| es | es-AR, es-419 |
| fr | fr-BE |
| de | de-CH |
| ru | ru-RU, ru-UA |
| ja | ja-JP |
| it | it-IT, it-CH |
| ar | ar-EG, ar-SA, ar-MA, ar-AE |
| ko | ko-KR, ko-KP |
| nl | nl-NL, nl-BE |
| hi | hi-IN |
| bn | bn-BD, bn-IN |
| ur | ur-PK, ur-IN |
| tr | tr-TR |
| pl | pl-PL |
| sv | sv-FI |
| fa | fa-IR, fa-AF |
| vi | vi-VN |
| el | el-GR, el-CY |
| he | he-IL |
| uk | uk-UA |
| ro | ro-RO, ro-MD |
| cs | cs-CZ |
| th | th-TH |
| da | da-DK |
| no | no-NO, nb, nn |
| ta | ta-IN, ta-LK, ta-SG |

## Orden de adquisición para cerrar la brecha

1. Priorizar los idiomas con cero variantes exactas registradas: ruso, japonés, italiano, árabe, coreano, neerlandés, hindi, bengalí, urdu, turco, polaco, persa, vietnamita, griego, hebreo, ucraniano, rumano, checo, tailandés, danés y tamil.
2. Después ampliar las variantes ya cubiertas con nuevas obras de locale exacto para evitar que un solo título sostenga todo el perfil regional.
3. Revisar los cinco locales ingleses fuera del catálogo antes de proponer cambios al catálogo; no añadirlos por el mero hecho de que existan fuentes.
4. Buscar recursos por locale con CC0 1.0 o dominio público verificable por obra y jurisdicción. Una etiqueta de idioma inferida, una fuente de idioma base o el idioma del autor no acreditan por sí solos la variante regional.
5. Solo integrar un dataset Common Voice cuando el release concreto se obtenga por el canal oficial permitido, sus metadatos prueben CC0 1.0, el locale exacto esté confirmado y el adaptador de adquisición haya superado pruebas de identidad, licencia, checksum, privacidad y eliminación de temporales. La auditoría externa del 2026-12-06 lo mantiene como candidato sujeto a integración MDC; no se ha contabilizado como nueva adquisición.
6. Mantener las 30 obras completas de holdout fuera de todas las fases de entrenamiento, calibración y selección de variantes.

## Regla de reporte

El tablero debe mantener separados cuatro contadores: fuentes exactas permitidas, fuentes adquiridas y validadas, locales con ejemplos de entrenamiento exacto y locales con evaluación independiente. Ningún contador sustituye a otro. La cifra 19/67 de este documento expresa solo locales con fuente exacta disponible en la allowlist, en concordancia con el último entrenamiento exacto observado.

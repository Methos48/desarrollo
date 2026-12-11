# RUNTIME-30 — brecha de adquisición por variante regional

**Corte de auditoría:** 11-12-2026  
**Rama:** `main`  
**Allowlist:** `authorized-literature-sources-v1.json` (156 IDs autorizados)  
**Catálogo:** 30 idiomas base + 67 tags regionales explícitos = 97 tags

## Resultado comprobado

La allowlist contiene 156 fuentes en los 30 idiomas base. Todos los 30 idiomas base tienen al menos dos fuentes aprobadas. Para adquisición regional exacta, 19 de los 67 tags del catálogo tienen al menos una fuente etiquetada exactamente con ese tag (**28,36 %**); 48 tags no tienen fuente regional exacta (**71,64 %**).

Esta brecha es distinta de la cobertura de los idiomas base: no significa que falten los 30 idiomas base ni autoriza a tratar una variante como entrenada porque exista una fuente de su idioma base. El reporte de cobertura regional conserva estados separados y no aplica fallback silencioso.

## Fuentes aprobadas por idioma base

| Idioma base | Fuentes en allowlist | Fuentes disponibles para entrenamiento tras reservar un holdout por idioma |
|---|---:|---:|
| ar | 4 | 3 |
| bn | 4 | 3 |
| cs | 3 | 2 |
| da | 6 | 5 |
| de | 7 | 6 |
| el | 5 | 4 |
| en | 15 | 14 |
| es | 8 | 7 |
| fa | 4 | 3 |
| fr | 7 | 6 |
| he | 4 | 3 |
| hi | 4 | 3 |
| id | 3 | 2 |
| it | 5 | 4 |
| ja | 6 | 5 |
| ko | 5 | 4 |
| nl | 4 | 3 |
| no | 4 | 3 |
| pl | 4 | 3 |
| pt | 8 | 7 |
| ro | 4 | 3 |
| ru | 4 | 3 |
| sv | 7 | 6 |
| ta | 4 | 3 |
| th | 4 | 3 |
| tr | 2 | 1 |
| uk | 4 | 3 |
| ur | 4 | 3 |
| vi | 4 | 3 |
| zh | 9 | 8 |
| **Total** | **156** | **126** |

La columna final es el máximo de obras no-holdout por idioma si la reserva independiente de una obra completa por idioma se aplica a todas las fuentes. El particionador del entrenamiento emite el resultado real y el recuento de fugas; este cuadro no sustituye ese evento.

## 19 variantes con fuente exacta aprobada

- Inglés: `en-US`, `en-GB`, `en-CA`, `en-AU`.
- Chino: `zh-Hans`, `zh-Hant`, `zh-CN`.
- Español: `es-ES`, `es-MX`.
- Francés: `fr-FR`, `fr-CA`.
- Alemán: `de-DE`, `de-AT`.
- Portugués: `pt-BR`, `pt-PT`.
- Sueco: `sv-SE`.
- Indonesio: `id-ID`.
- Noruego: `nb-NO`, `nn-NO`.

Tener una fuente exacta en la allowlist significa que puede adquirirse y evaluarse con sus derechos y validaciones; no demuestra por sí solo que el modelo regional se haya entrenado, integrado o validado con gold humano. El runtime debe emitir esos resultados por separado.

## 48 variantes sin fuente regional exacta aprobada

- Chino: `zh-Hans-CN`, `zh-Hant-TW`, `zh-Hant-HK`, `zh-TW`, `zh-HK`.
- Español: `es-AR`, `es-419`.
- Francés: `fr-BE`.
- Alemán: `de-CH`.
- Ruso: `ru-RU`, `ru-UA`.
- Japonés: `ja-JP`.
- Italiano: `it-IT`, `it-CH`.
- Árabe: `ar-EG`, `ar-SA`, `ar-MA`, `ar-AE`.
- Coreano: `ko-KR`, `ko-KP`.
- Neerlandés: `nl-NL`, `nl-BE`.
- Hindi: `hi-IN`.
- Bengalí: `bn-BD`, `bn-IN`.
- Urdu: `ur-PK`, `ur-IN`.
- Turco: `tr-TR`.
- Polaco: `pl-PL`.
- Sueco: `sv-FI`.
- Persa: `fa-IR`, `fa-AF`.
- Vietnamita: `vi-VN`.
- Griego: `el-GR`, `el-CY`.
- Hebreo: `he-IL`.
- Ucraniano: `uk-UA`.
- Rumano: `ro-RO`, `ro-MD`.
- Checo: `cs-CZ`.
- Tailandés: `th-TH`.
- Danés: `da-DK`.
- Noruego: `no-NO`, `nb`, `nn`.
- Tamil: `ta-IN`, `ta-LK`, `ta-SG`.

## Política de resolución

1. Usar exclusivamente los 156 IDs ya aprobados y sus licencias/procedencia verificadas para el ciclo actual.
2. No copiar una fuente entre tags ni interpretar el idioma base como cobertura regional exacta.
3. No añadir candidatos ni ampliar la allowlist sin autorización y prueba de derechos específica para cada obra.
4. Mantener los holdouts por obra completa, sin filtrarlos al entrenamiento.
5. Informar por separado: adquisición, entrenamiento por tag exacto, integración de runtime, evaluación independiente y validación humana. Ninguno de esos estados debe inferirse de otro.

## Comprobación reproducible

```sh
npm run audit:runtime30-authorized-registry
npm run audit:runtime30-variant-source-coverage
```

La auditoría regional es un conteo de etiquetas exactas en el registro aprobado. No es una prueba de precisión lingüística ni una certificación de competencia en las variantes.

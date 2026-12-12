# RUNTIME-30 — Prioridad de adquisición de corpus por idioma

**Corte:** 2026-12-08  
**Rama:** `main`  
**Registro auditado:** `1/data/external-corpus/authorized-literature-sources-v1.json`  
**Snapshot de autorización:** 141 IDs exactos; no se amplía automáticamente.

## Estado comprobado

El registro contiene 141 fuentes autorizadas distribuidas en los 30 idiomas objetivo. La cobertura existe en 30/30 idiomas, pero la cantidad de obras es desigual. El recuento mide fuentes registradas, no volumen de texto, calidad lingüística ni comprensión.

| Código | Idioma | Fuentes | Prioridad |
|---|---|---:|---|
| id | Indonesio | 2 | Crítica |
| tr | Turco | 2 | Crítica |
| el | Griego | 2 | Crítica |
| ro | Rumano | 2 | Crítica |
| da | Danés | 2 | Crítica |
| sv | Sueco | 3 | Alta |
| cs | Checo | 3 | Alta |
| no | Noruego | 3 | Alta |
| nl | Neerlandés | 4 | Seguimiento |
| hi | Hindi | 4 | Seguimiento |
| bn | Bengalí | 4 | Seguimiento |
| ur | Urdu | 4 | Seguimiento |
| ru | Ruso | 4 | Seguimiento |
| ar | Árabe | 4 | Seguimiento |
| fa | Persa | 4 | Seguimiento |
| pl | Polaco | 4 | Seguimiento |
| vi | Vietnamita | 4 | Seguimiento |
| uk | Ucraniano | 4 | Seguimiento |
| he | Hebreo | 4 | Seguimiento |
| th | Tailandés | 4 | Seguimiento |
| ta | Tamil | 4 | Seguimiento |
| it | Italiano | 5 | Seguimiento |
| ko | Coreano | 5 | Seguimiento |
| ja | Japonés | 6 | Seguimiento |
| fr | Francés | 7 | Seguimiento |
| de | Alemán | 7 | Seguimiento |
| es | Español | 8 | Seguimiento |
| pt | Portugués | 8 | Seguimiento |
| zh | Chino mandarín | 9 | Seguimiento |
| en | Inglés | 15 | Seguimiento |

**Brecha mínima cuantificada:** usando cuatro fuentes por idioma como umbral operativo inicial (no como prueba de suficiencia), faltan 13 fuentes aprobadas: 2 para cada uno de id/tr/el/ro/da y 1 para cada uno de sv/cs/no.

## Orden de adquisición

1. **Prioridad crítica:** indonesio, turco, griego, rumano y danés.
2. **Prioridad alta:** sueco, checo y noruego.
3. **Después:** ampliar fuentes para los demás idiomas según volumen de texto útil, variedad de géneros/registros y diversidad temporal.

No se debe añadir una fuente solo para alcanzar el número cuatro. Cada obra requiere comprobación individual de titularidad/dominio público o licencia CC0 1.0, ámbito territorial y fecha, autoría, edición, URL de origen, prueba de derechos, versión/commit, hash SHA-256 y validación de idioma. Para Common Voice, limitarse al archivo de frases cuya licencia CC0 y alcance se hayan verificado; no extrapolar esa licencia a otros archivos del repositorio.

## Límites de autorización y protección

- El entrenamiento solo puede consumir IDs presentes en el snapshot de autorización vigente. La lista actual está fijada a 141 IDs.
- Una fuente candidata no está autorizada hasta que se complete la auditoría y se actualicen conjuntamente el registro y el snapshot de autorización con su evidencia.
- Los candidatos indonesios `commons-id-hidoep-1940` y `commons-id-manoesia-1930` no forman parte del registro activo ni se cuentan como fuentes aprobadas.
- Los registros de Tatoeba adquiridos por el flujo de pruebas funcionales están marcados como **no aptos para entrenamiento**; no deben mezclarse con los datos de entrenamiento.
- No guardar texto bruto de corpus en Git, informes públicos, artefactos públicos ni checkpoints sin cifrar. Mantener procedencia y hashes, y checkpoints privados cifrados.
- No confundir volumen de corpus con comprensión: la evaluación independiente por idioma y dimensión sigue siendo necesaria.

## Acciones técnicas siguientes

- Crear un lote de candidatos por cada idioma prioritario, con revisión automática de metadatos y revisión documental de derechos antes de descargar el texto.
- Rechazar por defecto licencias ambiguas, CC BY, colecciones cuya licencia no cubra cada obra, páginas sin prueba territorial o textos sin autoría/fecha verificables.
- Medir por idioma: fuentes aprobadas, palabras/codepoints adquiridos, duplicación, cobertura de variantes y géneros, muestras retenidas y resultados de evaluación independiente.
- Ejecutar auditoría del registro, pruebas, compilación y entrenamiento reanudable después de cada lote aprobado.
- Informar por separado adquisición, entrenamiento ejecutado, checkpoint persistido y evaluación independiente. Ninguno sustituye a los demás.

## Nota de estado

La verificación CI del commit `5c7d6995d9f04c8427955e7bd4d438af39c33e40` terminó correctamente. El ciclo de entrenamiento asociado seguía en ejecución en el último sondeo disponible; hasta que termine y su checkpoint cifrado supere la verificación de ida y vuelta, no se marca como entrenamiento completado.

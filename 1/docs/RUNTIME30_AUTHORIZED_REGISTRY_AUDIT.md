# Auditoría ejecutable del registro autorizado RUNTIME-30

**Alcance:** carpeta `1/`, rama `main`.  
**Entrada:** `data/external-corpus/authorized-literature-sources-v1.json`.  
**Herramienta:** `scripts/audit-runtime30-authorized-registry.mjs`.

## Qué comprueba

- Las 30 lenguas base están representadas en el registro.
- Los identificadores de fuente no se repiten y los locales declarados corresponden a su lengua base; noruego admite `nb-NO` y `nn-NO`.
- Common Voice exige CC0 por obra y colección, commit, ruta, Git blob SHA-1, tamaño y enlaces de licencia/procedencia/política de frases.
- Los archivos de la colección MCM no heredan automáticamente la licencia CC0 del paquete: cada obra debe estar marcada como dominio público verificado, con jurisdicción y ruta/commit de procedencia.
- Project Gutenberg y escaneos Wikimedia exigen evidencia de derechos por obra, URL de origen y datos de autoría/jurisdicción.
- Se delega la identidad exacta de cada obra al validador canónico `assertApprovedTestValidationSource`: repositorio, commit, ruta, identificador, locale, obra, autor, jurisdicción y documentos de licencia deben coincidir con los pins de la allowlist; no basta con que el registro declare una licencia.
- Se comprueba la identidad exacta de la autorización y todas sus banderas de entrenamiento privado, prohibición de publicación de checkpoints, prohibición de persistencia del texto bruto y prohibición de incorporación al producto.
- Se bloquean tipos de fuente desconocidos, banderas de política incompatibles y campos públicos que contengan texto bruto.
- No altera el registro ni descarga fuentes. Una auditoría correcta valida la estructura y las evidencias declaradas, no sustituye la comprobación jurídica ni demuestra adquisición efectiva.
- También informa como advertencia los idiomas con menos de cuatro fuentes registradas. Tras ampliar las fuentes Project Gutenberg el 8 de diciembre de 2026, el registro pasa a 148 fuentes: turco (2), indonesio (2), rumano (3), checo (3) y danés (3) siguen por debajo de cuatro; griego pasa a 4, noruego a 4 y sueco a 5. Las siete fuentes nuevas tienen verificación individual de título, autor, idioma y estado de dominio público declarado por Project Gutenberg en Estados Unidos. La incorporación al registro no demuestra aún que hayan sido descargadas o entrenadas. Obras añadidas: `Υπεράνθρωπος: Διήγημα`, `Παλιές Αγάπες`, `Enkens Søn`, `Vildanden`, `Murgrönan` y `Leonna: En skildring ur lifvet` y `Povești`. Es una señal para priorizar nuevas adquisiciones, no una medida de calidad ni una afirmación de que el material ya se descargó.

## Ejecución

Desde `1/`:

```bash
npm run audit:runtime30-authorized-registry
```

La orden ejecuta el auditor y sus pruebas negativas/positivas. El estado de adquisición, entrenamiento, inferencia e integración se debe medir por separado.

## Seguridad

El registro solo conserva metadatos, procedencia, licencias y hashes. No añadir texto fuente, extractos, OCR, checkpoints, pesos ni artefactos privados al repositorio público.

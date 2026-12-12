# Adquisición LibriVox-Indonesia para RUNTIME-30 — 2026-12-08

## Fuente y autorización

- Dataset: `cahya/librivox-indonesia`, revisión `a030062f4487b349481bf9c7cf8e107a910ebb68`.
- La ficha del dataset declara Public Domain / CC0; Mozilla Data Collective también identifica la republicación del subconjunto LibriVox-Indonesia como CC0-1.0.
- Archivo: `data/metadata_train.csv.gz`; solo se descargan metadatos y transcripciones, nunca los MP3.
- SHA-256 fijado: `f8269deca88ca1a90efc485e70f160a83151c988dff6ab30b5be14614f04d077`.
- Licencia registrada: CC0-1.0; se conserva la atribución a los creadores originales.
- LibriVox declara sus grabaciones de dominio público en EE. UU.; traducciones y jurisdicciones de cada obra pueden tener reglas distintas. Esta entrada se limita al dataset CC0 publicado y no autoriza añadir otras grabaciones u obras sin verificación individual.

## Filtro, adquisición y privacidad

El adaptador valida el SHA-256 antes de descomprimir, limita tamaños comprimido/descomprimido, valida CSV, rutas, códigos de idioma, duplicados y cantidad mínima de registros. Solo admite `language=ind` con directorio `indonesian` (o `ind`). Las filas ace, ban, bug, min, jav y sun no se copian al texto de entrenamiento. No se descarga audio.

El texto seleccionado permanece transitorio en memoria. No se imprime, persiste, sube ni incorpora en claro al repositorio. El registro y el snapshot fijan el ID exacto y el auditor rechaza cualquier fuente no autorizada.

## Procedencia

- [Ficha/licencia fijada](https://huggingface.co/datasets/cahya/librivox-indonesia/blob/a030062f4487b349481bf9c7cf8e107a910ebb68/README.md)
- [Archivo de metadatos](https://huggingface.co/datasets/cahya/librivox-indonesia/resolve/a030062f4487b349481bf9c7cf8e107a910ebb68/data/metadata_train.csv.gz)
- [Política LibriVox](https://librivox.org/pages/public-domain/)
- [CC0 1.0](https://creativecommons.org/publicdomain/zero/1.0/)
- [Publicación Mozilla Data Collective](https://mozilladatacollective.com/datasets/cmwcnachv003007o1frm0lclz)

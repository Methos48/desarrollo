# RUNTIME-30 — benchmark propio de polisemia multilingüe

**Fecha:** 2026-12-14  
**Alcance:** 30 idiomas base, un fenómeno semántico, dos sentidos por idioma.

## Qué se evalúa

El recurso contrasta la apertura física de una puerta con el inicio formal de una reunión. Contiene 60 ejemplos originales, dos por idioma, derivados del borrador propio `own-original-lexical-polysemy-open-60-v0.1.0`. No se copian textos de corpus externos.

Cada idioma tiene un paquete semántico propio, separado del léxico general. Se valida el locale exacto, el tamaño y el SHA-256; no se habilita herencia a variantes regionales.

## Revisión y procedencia

Cada paquete tiene revisión interna de IA en dos pasadas conceptualmente distintas: primaria y adversarial. Sus referencias son distintas y la atestación se liga al SHA-256 exacto. No se registran revisores humanos ni Gold humano. La revisión comprueba consistencia estructural y correspondencia de pistas; no demuestra idiomaticidad nativa independiente.

## Pruebas en runtime

Por cada una de las 60 oraciones, la suite carga el paquete exacto y verifica el hash, ejecuta el desambiguador y comprueba la selección del sentido previsto. Después añade la pista del sentido opuesto y exige abstención; también prueba la forma sin contexto y exige abstención.

Un candidato solo es elegible cuando alcanza el mínimo de pistas positivas y conserva puntuación neta mayor que cero después de restar contraevidencia.

## Resultado y límites

La suite mide 60 selecciones ordinarias, 60 abstenciones ante contexto contrario y 60 abstenciones sin contexto. Es una evaluación interna de IA de un fenómeno acotado; no acredita semántica abierta, todos los sentidos, dialectos, pragmática ni comprensión universal.

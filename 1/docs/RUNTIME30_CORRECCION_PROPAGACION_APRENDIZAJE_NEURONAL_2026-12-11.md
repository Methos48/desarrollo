# RUNTIME-30 — corrección de propagación del aprendizaje neuronal

**Fecha:** 11-12-2026  
**Commit de origen:** `bf8cf79ebdf62fb7e941aeca1093e62084ef16e0`  
**Ejecución que reveló el defecto:** [48732151381](https://github.com/Methos48/desarrollo/actions/runs/48732151381)

## Diagnóstico probado

La adquisición terminó con 156 fuentes autorizadas validadas. El particionador reservó 30 obras completas como holdout independiente y dejó 126 obras para entrenamiento; el registro indicó cero fugas entre ambos conjuntos.

El motor neuronal completó un replay de adaptadores sobre los 30 idiomas. La selección interna retuvo adaptadores de 10 idiomas y revirtió los otros 20: 517.999 ejemplos quedaron asociados a actualizaciones retenidas y 1.012.293 a actualizaciones revertidas. La evaluación de selección fue interna, sobre obras de entrenamiento, y no sustituye al holdout independiente.

La ejecución falló después, con `ENGINE_UPDATE_COUNT_MISSING`, porque el informe detallado contenía `neuralTrainingExamplesRetainedThisCycle`, `neuralTrainingExamplesRolledBackThisCycle`, `neuralTrainingExamplesUnchangedThisCycle` y `neuralAdapterRollbackSummary`, pero la salida de `trainApprovedLiteratureRuntime30` no los copiaba a su objeto de resultado. El envoltorio cifrado tampoco propagaba esos campos. El ciclo privado recibía así un contador retenido ausente y recurría al contador de ejemplos de fuentes nuevas, que era cero en un replay de fuentes ya representadas.

Esto fue un defecto de contrato de datos entre capas, no una prueba de que se hubiera retenido cero aprendizaje. Aun así, el gate actuó correctamente al negarse a aceptar el ciclo con un contador incompleto.

## Corrección

- Propagar los contadores procesados, de fuentes nuevas, replay, retenidos, revertidos y sin cambio desde el informe hasta la salida de entrenamiento.
- Propagar también el resumen completo de selección de adaptadores a través del envoltorio cifrado.
- Añadir regresiones para comprobar la conservación de estos campos en la salida base y cifrada.
- Mantener intactos los gates de aprendizaje nuevo, holdout independiente y no regresión. No se cambia ningún umbral ni se acepta automáticamente el checkpoint.

## Siguiente control obligatorio

La siguiente ejecución debe atravesar el gate de aprendizaje con los contadores retenidos y después completar la comparación pre/post de los 30 holdouts independientes para los motores estadístico y neuronal. Solo si todos los idiomas cumplen el control de no regresión podrá persistirse y aceptarse el nuevo checkpoint cifrado. Si falla una métrica, el checkpoint anterior debe conservarse.

## Alcance y privacidad

No se añadieron fuentes. Continúa usándose únicamente la allowlist exacta de 156 obras CC0/dominio público aprobadas. El holdout completo permanece separado y no se incorporan textos claros ni checkpoints sin cifrar al repositorio o a artefactos públicos.


## Resultado del ciclo posterior a la corrección — ejecución 48734049358

[Workflow de entrenamiento](https://github.com/Methos48/desarrollo/actions/runs/48734049358) completado con éxito.

- Adquisición: 156/156 fuentes validadas.
- Partición: 126 fuentes de entrenamiento y 30 obras holdout completas, distribuidas entre 30 idiomas; cero fugas.
- Estadístico: checkpoint reutilizado; cero registros estadísticos nuevos en este ciclo.
- Neuronal base: checkpoint reutilizado; 375.256 ejemplos ya existentes, cero ejemplos nuevos y cero adaptadores actualizados en este ciclo.
- Especialista: reconstrucción completa de 30 idiomas y nueve capas con 1.512 documentos.
- Perfiles neuronales regionales: se procesaron 19 locales con fuente exacta, pero el informe indicó `runtimeIntegrated=false`; por ello no se consideran todavía integrados al runtime.
- Holdout estadístico independiente: 30 idiomas, Top-1 96,6667 % y Top-3 100 %, sin cambio frente al baseline.
- Holdout neuronal independiente: comparación válida en 30 idiomas sobre el vocabulario compartido; NLL media 4,1530926 y Top-1 15,6713 %, sin cambio frente al baseline porque el checkpoint neuronal se reutilizó.
- Persistencia: checkpoint de 47.593.935 bytes cifrado con AES-256-GCM y round-trip verificado en GitHub Actions Cache. La subida al almacenamiento privado remoto respondió HTTP 401; se usó correctamente la caché cifrada como fallback.
- La verificación final de la ejecución confirmó que no se subió ningún archivo de entrenamiento en texto claro.

Este resultado cierra el defecto de propagación de métricas, pero no se presenta como una mejora del modelo neuronal base. El siguiente ciclo debe ejecutar explícitamente el replay de adaptadores para que se produzcan actualizaciones neuronales medibles. La selección interna y el holdout independiente siguen siendo gates obligatorios.


## Diagnóstico del replay posterior — ejecución 48735501795

[Workflow](https://github.com/Methos48/desarrollo/actions/runs/48735501795) adquirió 156 fuentes, mantuvo el reparto 126 entrenamiento / 30 holdout completos y ejecutó el replay neuronal. La selección interna inicial retuvo diez idiomas y revirtió veinte. El candidato mejoró la media global del holdout neuronal (NLL `4.14381 → 4.10659`; Top-1 `15,08 % → 15,85 %`), pero no fue aceptado: NLL empeoró en ar, ro y tr; Top-1 empeoró en ro y tr. El gate por idioma lo rechazó correctamente y preservó el checkpoint anterior.

## Corrección de selección conservadora

Se endurece la selección **interna** sin tocar el gate final:
- mejora mínima de NLL: `0.05`;
- mejora mínima de Top-1: `0.01` (un punto porcentual);
- mínimo de dos obras de entrenamiento distintas para que un idioma pueda retener una actualización de adaptador.

Un idioma que no tiene dos obras de entrenamiento suficientes conserva su adaptador anterior. Estas reglas buscan evitar aceptar mejoras mínimas de una muestra pequeña y evitan ajustar con una sola obra. No se usan las métricas del holdout completo para escoger adaptadores; el holdout sigue siendo únicamente el gate final de no regresión y ninguna actualización se promueve automáticamente.

Se agregó una prueba unitaria que comprueba los tres límites, la restauración del adaptador y el rechazo de métricas de diversidad incompletas. La próxima ejecución debe demostrar su resultado con los 30 holdouts antes de persistir cualquier candidato.


## Disparador explícito de replay — commit operativo

El push que sigue a esta corrección debe incluir `RUNTIME30-RETRAIN-NEURAL-120K` para que el workflow no reutilice un checkpoint sin ejecutar entrenamiento. Se incluye además `RUNTIME30-UNBLOCK-STALE-RUN` para cancelar únicamente el ciclo anterior que no llevaba el marcador de replay. Este disparador no modifica el presupuesto ni las reglas de calidad: ejecuta el replay de adaptadores, la selección conservadora descrita arriba y el holdout independiente obligatorio.


## Resultado del replay conservador — ejecución 48738223616

[Entrenamiento](https://github.com/Methos48/desarrollo/actions/runs/48738223616) y [CI completo](https://github.com/Methos48/desarrollo/actions/runs/48738223614) finalizaron con éxito.

### Datos y partición

- Se adquirieron y validaron las 156 fuentes de la allowlist.
- 126 obras entraron en los tres conjuntos de entrenamiento y 30 obras completas quedaron reservadas como holdout independiente, una por cada idioma base.
- El auditor registró cero fugas entre entrenamiento y holdout.
- Se ejecutó replay neuronal de adaptadores sobre el baseline aceptado; los tensores compartidos permanecieron congelados.

### Selección de adaptadores

La nueva selección interna (NLL mínimo 0.05; Top-1 mínimo 0.01; al menos dos obras distintas de entrenamiento) conservó seis idiomas:
`cs, da, id, ru, uk, zh`.

Se retuvieron 310.656 ejemplos asociados a esas seis actualizaciones. Se revirtieron 1.219.636 ejemplos asociados a los demás adaptadores. `tr` fue revertido específicamente por diversidad insuficiente: solo tenía una obra de entrenamiento distinta después de reservar su obra holdout. Los adaptadores revertidos conservaron exactamente el baseline.

### Holdout neuronal independiente de 30 idiomas

Evaluación comparable sobre las mismas obras completas y la intersección exacta de vocabulario de salida (3.885 caracteres; 6.000 puntos de código comparados):

| Métrica | Antes | Después | Cambio |
|---|---:|---:|---:|
| NLL media | 4.123686 | 4.084798 | -0.039649 |
| Top-1 siguiente carácter | 15.1423 % | 15.8875 % | +0.7786 puntos porcentuales |

No hubo idiomas degradados en NLL ni en Top-1. Se aceptó la actualización de adaptadores y el checkpoint candidato pasó el gate independiente. Esto mide predicción del siguiente carácter; no certifica comprensión semántica.

### Otros motores y persistencia

- Motor estadístico: checkpoint reutilizado; cero registros estadísticos nuevos en este ciclo.
- Especialista: checkpoint reutilizado sin reconstrucción; no se cuentan documentos nuevos de especialista.
- Persistencia: checkpoint cifrado de 48.256.449 bytes; round-trip verificado y caché cifrada de GitHub Actions guardada. El push al almacén privado remoto respondió HTTP 401, por lo que se usó la caché cifrada como fallback.
- El paso final confirmó que no se subieron checkpoints ni datos de entrenamiento en texto claro.

### Trabajo de adquisición pendiente para turco — candidatos no incorporados

La regla de diversidad detectó que el registro turco tiene dos fuentes totales, de las que una queda fuera como holdout. Durante la búsqueda se identificaron tres posibles obras turcas en Nexlib/Müteferrika, cuyas páginas las etiquetan como CC0 y dicen que el editor renuncia a los derechos de su edición:

- [Kesik Baş](https://nexlib.net/kitap/38), Hüseyin Rahmi Gürpınar (1864–1944), novela, aproximadamente 37.898 palabras. EPUB anunciado: `https://www.nexlib.net/uploads/books/20261127063014_f9c833abcb.epub`.
- [Hakka Sığındık](https://www.nexlib.net/kitap/36), Hüseyin Rahmi Gürpınar (1864–1944), novela, aproximadamente 28.182 palabras. EPUB anunciado: `https://www.nexlib.net/uploads/books/20261127063012_0a1d11c6ca.epub`.
- [İki Ziyaret](https://nexlib.net/kitap/111), Memduh Şevket Esendal (1884–1952), relato, aproximadamente 5.105 palabras. EPUB anunciado: `https://nexlib.net/uploads/books/20261127063210_2b59bdbc49.epub`.

La versión WIPO de la Ley turca 5846 actualizada hasta 2021 recoge en el artículo 27 un plazo de vida del autor más 70 años y calcula los plazos desde el 1 de enero del año siguiente al fallecimiento ([texto legal, artículo 27](https://www.wipo.int/wipolex/en/legislation/details/22507); [PDF, líneas sobre el artículo 27](https://wipolex-res.wipo.int/edocs/lexdocs/laws/en/tr/tr183en_1.pdf)). Las fechas de fallecimiento que aparecen en las páginas implicarían que esas obras subyacentes ya agotaron el plazo en Turquía; las páginas también declaran CC0 para las respectivas ediciones.

**Importante:** estos tres elementos son candidatos de investigación, no fuentes autorizadas ni entrenadas. No se añadieron a la allowlist de 156: la descarga EPUB no pudo verificarse en este entorno, faltan hash SHA-256 de los archivos, extracción íntegra, validación de idioma/título/autor y una entrada de derechos auditada. No deben usarse en ningún entrenamiento hasta completar esas comprobaciones y la aprobación del registro.

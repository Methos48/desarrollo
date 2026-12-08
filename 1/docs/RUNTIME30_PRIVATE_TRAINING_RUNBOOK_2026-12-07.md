> **OBSOLETO PARA EL FLUJO ACTUAL (2026-12-07):** este runbook describe el almacenamiento privado anterior. El workflow activo ahora utiliza el repositorio público existente `Methos48/desarrollo`, `GITHUB_TOKEN` automático y checkpoints JSON sin cifrar en `runtime30-checkpoints/checkpoint-bundle.json`. No configures los tres secretos de almacenamiento descritos aquí. Consulta `RUNTIME30_PUBLIC_CHECKPOINTS_2026-12-07.md`. Los checkpoints son públicamente legibles y permanecen en el historial Git.

# RUNTIME-30 — ejecución privada de entrenamiento y estado técnico
Fecha: 2026-12-07

## Alcance de esta entrega

- Repositorio: `Methos48/desarrollo`
- Rama: `main`
- Área: `1/`
- Runtime: TypeScript + JavaScript, Node.js 22.13.0 en CI
- Motores: estadístico, neuronal propio y lingüístico especialista; integración mediante el orquestador de tres motores.

## Correcciones de compilación y ejecución

1. `package.json`: se añadió `@types/node` como dependencia de desarrollo para tipar los módulos nativos `node:crypto` y `Buffer`. Es una dependencia de declaraciones de tipos (MIT), no un motor lingüístico ni un modelo externo.
2. `src/runtime30-engine-bundle.ts`: el router regional declara explícitamente `Runtime30NeuralEngine | undefined`, compatible con `strict` y `exactOptionalPropertyTypes`.
3. `scripts/train-approved-literature-runtime30.mjs`: una fuente puede declarar un locale BCP 47 válido aunque no forme parte de los 97 tags objetivo del runtime. El locale se valida canónicamente y contra el idioma base; si no es un tag exacto del catálogo, contribuye únicamente al perfil del idioma base y no se cuenta como variante entrenada.
4. El preentrenamiento especialista elimina segmentos NFC exactamente duplicados entre fuentes antes de agregarlos. Se conservan las salvaguardas del entrenador, que sigue rechazando duplicados cuando se le llama directamente. El informe registra `specialistDuplicateSegmentsSkipped`.
5. Las pruebas de integración ahora comprueban la etiqueta de idioma real de cada respuesta, el contrato de evidencia distributiva provisional y el orden de inicialización de las fixtures.

## Allowlist y cobertura de locales

Auditoría de metadatos del registro canónico en el estado de esta entrega:

| Indicador | Resultado |
|---|---:|
| Fuentes/obras registradas | 141 |
| Idiomas base con fuentes | 30/30 |
| Tags objetivo catalogados | 97 |
| Tags con al menos una fuente declarada para ese locale exacto | 47/97 |
| Variantes regionales con fuente exacta | 18/67 |
| Variantes regionales sin fuente exacta | 49/67 |

Estas cifras describen la allowlist y la disponibilidad declarada por locale. **No** demuestran que las 141 fuentes ya se hayan descargado en este repositorio, ni que las variantes hayan sido entrenadas. La auditoría de registro valida metadatos, procedencia y restricciones; la adquisición efectiva se acredita únicamente con el workflow de entrenamiento.

Los locales válidos no incluidos en el catálogo (por ejemplo, locales de una obra que no están entre los 97 tags objetivo) pueden alimentar el idioma base, pero no elevan la cobertura de variantes.

## Ejecución privada de los tres motores

Se añadieron:

- `scripts/run-runtime30-private-training-cycle.mjs`
- `tests/runtime30-private-training-cycle.test.mjs`
- `.github/workflows/runtime30-authorized-training.yml`

El ciclo está diseñado para:

1. Exigir los tres secretos de almacenamiento antes de iniciar una adquisición costosa.
2. Descargar el bundle previo desde un repositorio GitHub separado.
3. Verificar que el destino sea realmente privado antes de transferir datos.
4. Descifrar el bundle anterior y envolverlo con el formato autenticado que espera el entrenador incremental.
5. Adquirir únicamente entradas exactas de la allowlist CC0 1.0/dominio público y ejecutar el entrenamiento estadístico, neuronal propio y especialista.
6. Cifrar los artefactos de entrenamiento, guardar el bundle cifrado en el repositorio privado y volver a descargarlo para verificar hash e integridad.
7. Eliminar el staging temporal del runner. No se generan artifacts públicos ni se guardan corpus o checkpoints en este repositorio.

El transporte privado usa AES-256-GCM. El workflow manual no está configurado para entrenar en cada push; así se evita iniciar entrenamientos largos en cada modificación de código.

## Configuración requerida por el propietario

Crear un repositorio **privado separado** llamado `Methos48/runtime30-private-checkpoints`, con rama `main`. No utilizar `Methos48/desarrollo`, que es público.

En `Methos48/desarrollo → Settings → Secrets and variables → Actions`, configurar:

- `RUNTIME30_CHECKPOINT_STORE_URL`:
  `https://api.github.com/repos/Methos48/runtime30-private-checkpoints/contents/runtime30/checkpoint-bundle.json`
- `RUNTIME30_CHECKPOINT_STORE_TOKEN`: token fine-grained limitado exclusivamente al repositorio privado anterior, con permiso Contents Read and write.
- `RUNTIME30_CHECKPOINT_ENCRYPTION_KEY`: clave aleatoria Base64 de exactamente 32 bytes.

Generación local de la clave en PowerShell:

```powershell
[Convert]::ToBase64String([Security.Cryptography.RandomNumberGenerator]::GetBytes(32))
```

Guardar el resultado directamente como secret. No pegarlo en el chat, no versionarlo y no reutilizarlo como token.

Después, ejecutar manualmente el workflow **RUNTIME-30 authorized private training** desde GitHub Actions. El valor inicial recomendado para `max_code_points` es `120000`.

## Descubrimiento de fuentes exactas para los 97 tags

Los descubridores de Common Voice Scripted Speech 27.0 y Spontaneous Speech 5.0 ahora consultan los 30 idiomas base y los 67 tags regionales/script exactos del catálogo RUNTIME-30 (97 tags en total). Los informes separan:

- datasets con metadatos CC0 verificados por idioma base;
- cobertura de metadatos por tag exacto;
- tags regionales con candidato CC0 y tags aún sin candidato;
- candidatos detectados frente a corpus efectivamente descargado y entrenado.

Comandos de descubrimiento (metadatos únicamente):

- `npm run discover:common-voice-cc0 -- --output=PATH_PRIVADO`
- `npm run discover:common-voice-spontaneous-cc0 -- --output=PATH_PRIVADO`

Estos scripts no descargan audio, no añaden candidatos a la allowlist y no entrenan modelos. Cada candidato requiere una revisión individual de derechos, restricciones, uso permitido, formato, checksum y procedencia antes de convertirse en una entrada del registro autorizado. El estado `not-acquired` / `not-trained` se conserva hasta ejecutar esas etapas reales.

## Estado verificable y límites

- Código de orquestación de entrenamiento privado: implementado.
- Pruebas automatizadas del ciclo privado: añadidas; la suite completa de verificación RUNTIME-30 pasó en CI para el commit `30933c49915efe9e55158908dedcf622a640011b` (run `47815967267`).
- Allowlist: 141 entradas y 30 idiomas; auditoría del registro, cobertura regional, build, pruebas de los tres motores, integración, entrenamiento y ledger de evaluación pasaron en ese mismo run.
- Adquisición efectiva de las 141 fuentes en `Methos48/desarrollo`: pendiente de ejecutar el workflow.
- Entrenamiento estadístico/neural/especialista nuevo en este repositorio: pendiente de ejecutar el workflow.
- Persistencia remota y recuperación real: pendientes de configurar los tres secretos y completar una ejecución.
- Cobertura de las 97 variantes: parcial; la allowlist tiene fuentes exactas para 18 variantes. No se declara entrenamiento ni aceptación de las 67 variantes.
- El motor neuronal sigue siendo un predictor contextual propio de siguiente punto de código; no es un LLM ni demuestra comprensión general.
- Los perfiles especialistas son señales distributivas autosupervisadas, no análisis lingüísticos revisados. Las capas sin recursos exactos deben abstenerse.
- No existe validación gold independiente acreditada por esta entrega.

### Estado de ingeniería verificado al 2026-12-07

- `2509bd12`: el informe neuronal distingue holdout interno del mismo origen frente a evaluación con fuentes independientes, e informa solapamiento de fuentes.
- `aef43c12`: el motor estadístico se abstiene cuando el perfil verificado no contiene el idioma solicitado, en vez de presentar la puntuación de otra lengua como evidencia.
- `30933c49`: el ledger de evaluación exige identidad, licencia, referencias de derechos/origen y SHA-256 para casos externos; solo admite CC0 1.0 o dominio público con verificación y jurisdicción declaradas. El ledger valida estructura y formato; la auditoría del registro canónico y la adquisición son las que verifican las fuentes.
- CI del commit `30933c49`: [run 47815967267](https://github.com/Methos48/desarrollo/actions/runs/47815967267), resultado `success`.
- Estas mejoras son de código y validación. No incrementan el contador de fuentes descargadas, idiomas entrenados ni checkpoints persistidos.


## Commits principales de esta fase

- `5ac01fc`: tipos Node.js para criptografía privada.
- `d4c228f`: corrección de tipado del router neuronal regional.
- `4bf9d73`: validación de locales fuente fuera del catálogo de 97 tags.
- `e255047`: deduplicación segura de segmentos para preentrenamiento especialista.
- `530e449`: correcciones de fixtures y expectativas de adquisición.
- `7b25075` / `ef62528`: ciclo privado de entrenamiento, persistencia y verificación de recuperación.
- `7f02338`: pruebas del ciclo de entrenamiento privado y reanudación.
- `341c2c7`: workflow manual de entrenamiento autorizado.

## Correcciones adicionales posteriores a la primera validación

La ejecución CI `47811372485` llegó a compilar y superar 72 pruebas del bloque de evaluación antes de fallar en cuatro puntos concretos:

- Tres pruebas de adquisición detectaron que el array de resultados conservaba huecos dispersos al poner fuentes agotadas en cuarentena. Se inicializa ahora como array denso con `undefined` explícito, conservando el orden de las fuentes.
- Una aserción del bloqueo de adaptadores antiguos contenía una barra sin escapar en la expresión regular del path de Actions. Se corrigió el escape.
- La validación anterior no fue verde; las correcciones no se consideran aprobadas hasta completar una ejecución posterior sobre el commit que las contiene.

Commits correctivos:
- `32dc918a`: resultados densos para adquisición concurrente.
- `3e34c128`: corrección de expresión regular en prueba de política.

La adquisición concurrente sigue aislando únicamente fallos transitorios agotados (HTTP 408/425/429/5xx y fallos de red reintentables). Errores de licencia, integridad, parsing o validación lingüística continúan siendo fatales.

### Ajuste final de pruebas del entrenador cifrado

La suite detectó que una aserción aún esperaba el nombre del entrenador no cifrado, aunque el comando de producción ya utiliza `train-encrypted-approved-literature-runtime30.mjs`. Se actualizó la prueba para exigir el punto de entrada cifrado correcto. El cambio de prueba no altera el flujo de datos ni la política de corpus. La validación de CI del commit actualizado sigue pendiente.

## Corte de ejecución en Methos48/desarrollo — 2026-12-07

- Workflow de entrenamiento privado: `.github/workflows/runtime30-authorized-training.yml`, ID `444052514`, activo y configurado como `workflow_dispatch`.
- Historial del repositorio en el corte inspeccionado: 49 ejecuciones; ninguna corresponde al workflow de entrenamiento privado. No hay evidencia de adquisición real ni de un nuevo entrenamiento estadístico, neuronal o especialista en este repositorio.
- La CI `47913957113` sobre el commit `9d80b106e8ac0084b9c039a28930091f9eb0f3be` terminó en `success`: build/typecheck y 554 pruebas, 0 fallidas. Es una validación de código; no ejecutó el ciclo de entrenamiento.
- El ciclo de entrenamiento requiere `RUNTIME30_CHECKPOINT_STORE_URL`, `RUNTIME30_CHECKPOINT_STORE_TOKEN` y `RUNTIME30_CHECKPOINT_ENCRYPTION_KEY`. No se han inspeccionado ni confirmado los valores de esos secretos. La acción de GitHub disponible en esta sesión no permite iniciar `workflow_dispatch`; por tanto, no se declara adquisición, entrenamiento, checkpoint nuevo ni persistencia/recuperación.
- Las 141 entradas siguen siendo el inventario de allowlist, no datos adquiridos en esta sesión. La matriz de locale exacto debe mantenerse separada del entrenamiento real y de la evaluación por variante.

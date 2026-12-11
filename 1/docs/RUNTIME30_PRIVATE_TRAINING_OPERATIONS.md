# RUNTIME-30 — puesta en marcha del entrenamiento privado

**Estado:** instrucciones operativas para el flujo vigente de RUNTIME-30.  
**Alcance:** solo fuentes de `1/data/external-corpus/authorized-literature-sources-v1.json`. No ampliar la allowlist desde este procedimiento.

## Qué está implementado

El workflow `.github/workflows/runtime30-authorized-training.yml` ejecuta, en `main`:

1. Auditoría de la allowlist exacta.
2. Compilación y pruebas de los motores.
3. Adquisición de las fuentes autorizadas.
4. Entrenamiento de los motores estadístico, neuronal propio y especialista.
5. Cifrado AES-256-GCM de los checkpoints.
6. Persistencia en un repositorio de checkpoints separado y privado.
7. Descarga de comprobación y verificación SHA-256 del checkpoint persistido.

El workflow es manual (`workflow_dispatch`). Un commit o el CI ordinario **no** inicia adquisición ni entrenamiento. El preflight local tampoco descarga ni entrena: solo valida configuración y registro.

## Requisitos previos

### 1. Repositorio privado de checkpoints

Crear un repositorio GitHub separado, por ejemplo `runtime30-private-checkpoints`, y establecer su visibilidad como **Private**. No usar `Methos48/desarrollo` ni otro repositorio público como destino.

La ruta del endpoint de almacenamiento debe seguir este formato:

```text
https://api.github.com/repos/OWNER/PRIVATE_REPOSITORY/contents/runtime30/checkpoint-bundle.json
```

Sustituir OWNER y PRIVATE_REPOSITORY por el propietario y nombre reales del repositorio privado. No colocar credenciales en la URL.

### 2. Token de acceso

Crear un token de acceso de alcance mínimo, limitado al repositorio privado de checkpoints, con permiso de Contents de lectura y escritura. El token debe poder leer, crear y actualizar el archivo del checkpoint. No usar un token con permisos generales innecesarios.

### 3. Clave de cifrado

Generar una clave aleatoria de 32 bytes y codificarla en Base64. En PowerShell:

```powershell
$bytes = New-Object byte[] 32
[System.Security.Cryptography.RandomNumberGenerator]::Fill($bytes)
[Convert]::ToBase64String($bytes)
```

Guardar el resultado en un gestor de secretos. No publicarlo, no enviarlo por chat y no guardarlo en archivos del repositorio. Perder esta clave puede impedir recuperar los checkpoints cifrados.

## Configurar los secretos del repositorio de proyecto

En `Methos48/desarrollo`:

1. Abrir **Settings → Secrets and variables → Actions**.
2. Crear estos tres Repository secrets con los valores correspondientes:

| Nombre | Valor |
|---|---|
| `RUNTIME30_CHECKPOINT_STORE_URL` | URL HTTPS del Contents API del repositorio privado |
| `RUNTIME30_CHECKPOINT_STORE_TOKEN` | Token limitado al repositorio privado, Contents read/write |
| `RUNTIME30_CHECKPOINT_ENCRYPTION_KEY` | Clave aleatoria Base64 de 32 bytes |

No añadir los valores al código, issues, commits, logs ni archivos de configuración. No compartirlos con el asistente.

## Validación previa

Desde la carpeta `1/`, con Node.js y dependencias instaladas:

```bash
npm run preflight:runtime30-private-training
```

El resultado esperado es `ready-to-start`. Esto confirma presencia y formato de configuración y validez de la allowlist, pero **no** acredita que el destino sea privado hasta que el ciclo de entrenamiento compruebe el repositorio remoto. Tampoco acredita adquisición o entrenamiento.

## Iniciar entrenamiento real

1. Abrir **Actions** en `Methos48/desarrollo`.
2. Seleccionar **RUNTIME-30 authorized private training**.
3. Elegir **Run workflow** sobre la rama `main`.
4. Empezar con el presupuesto de 4.000 code points por fuente para comprobar el recorrido completo. Tras revisar el resultado, ejecutar lotes mayores (20.000, 60.000 y hasta 120.000) según tiempo y recursos.
5. Revisar los logs del job y confirmar que la adquisición, los tres entrenadores, el cifrado, la persistencia privada y la recuperación terminaron correctamente.

No lanzar ejecuciones concurrentes. El workflow usa un grupo de concurrencia sin cancelación para evitar carreras sobre el checkpoint.

## Evidencia necesaria para declarar progreso real

Registrar por ejecución:

- ID y SHA del workflow run.
- Fuentes intentadas, adquiridas, rechazadas y motivo de rechazo.
- Idioma y variante exacta de cada fuente; no contar fallback de idioma base como variante exacta.
- Cantidad de code points procesados por motor e idioma.
- Métricas separadas de entrenamiento y evaluación retenida.
- Hashes SHA-256 de artefactos cifrados y resultado de recuperación.
- Confirmación de que el destino remoto es privado.
- Incidencias, idiomas/variantes pendientes y errores.

Una allowlist con fuentes registradas no equivale a archivos descargados. Una adquisición correcta no equivale a entrenamiento. Un perfil estadístico no demuestra comprensión lingüística. La cobertura y calidad de cada idioma deben informarse con esas distinciones.

## Política de datos

- Usar exclusivamente fuentes presentes en la allowlist vigente y con licencia/procedencia verificadas.
- No incorporar nuevas fuentes ni ampliar variantes sin autorización.
- Mantener textos brutos y checkpoints en almacenamiento temporal privado; no subirlos al repositorio de proyecto ni como artefactos públicos.
- Conservar procedencia, licencia y hashes; respetar límites de uso de cada fuente.
- Los checkpoints cifrados deben permanecer en el repositorio privado separado.


### Interpretación de los eventos del entrenamiento neuronal

- `neural-training-started` y `neural-training-sample-selected` aparecen cuando hay versiones de fuentes autorizadas nuevas que todavía no están en el checkpoint neuronal.
- `neural-training-reused` significa que la adquisición y validación del ciclo se ejecutaron, pero todas las versiones de fuentes ya estaban registradas en el checkpoint; por eso no se duplican los ejemplos ni se vuelve a entrenar con el mismo material.
- El evento de reutilización informa los idiomas cubiertos, fuentes retenidas y ejemplos existentes. Un `sourceCount: 0` en una muestra no debe interpretarse como cero fuentes adquiridas en el ciclo; se debe contrastar con `source-acquired-and-validated` y el modo `reused-unchanged-checkpoint` del informe.
- La reutilización no es entrenamiento incremental ni mejora nueva del modelo. Para ampliarlo hace falta adquirir nuevas obras autorizadas, actualizar la allowlist y pasar los controles de derechos, idioma, privacidad y hash.


### Distinción estricta entre entrenamiento y evaluación de checkpoints

- `neural-training-completed` solo se emite cuando el ciclo incorpora documentos neuronales nuevos al checkpoint (entrenamiento inicial o incremental).
- Si el checkpoint neuronal no cambia, el ciclo emite `neural-checkpoint-diagnostic-completed`: sus métricas de holdout describen la evaluación del checkpoint reutilizado, no aprendizaje nuevo.
- `variant-neural-training-skipped` significa que no hubo documentos para una variante exacta; no se debe interpretar como un modelo entrenado.
- `specialist-corpus-training-completed` solo se emite después de un entrenamiento/reconstrucción real. La reutilización emite `specialist-corpus-checkpoint-reused` y `specialist-corpus-checkpoint-ready`, nunca un evento de entrenamiento completado.
- En el informe, `specialistCorpusPretrainingTrained` es falso cuando se reutiliza sin cambios; `specialistCorpusCheckpointReused` queda verdadero. El total de documentos históricos del checkpoint no se presenta como documentos entrenados en el ciclo actual.


### Diagnóstico de almacenamiento alternativo

- Si el almacenamiento privado remoto responde con HTTP 401, 403 o 404 y se activa la caché cifrada de Actions, el informe conserva una razón sanitizada: `remote-pull-http-<status>` o `remote-push-http-<status>`.
- La razón no contiene URLs, tokens, respuestas del proveedor ni datos del corpus. Permite distinguir un problema de lectura remota de uno de escritura remota.
- Una caché cifrada con round-trip verificado sigue siendo un fallback temporal; no se debe presentar como persistencia en el repositorio privado.
- Una ejecución nueva en `main` cancela una ejecución de entrenamiento anterior del mismo grupo. El último checkpoint cifrado ya guardado en caché se recupera por prefijo; el trabajo no persistido de una ejecución cancelada se vuelve a procesar.


### Eventos de resultado y persistencia

Cada ciclo privado emite dos eventos JSON de progreso después de completar sus operaciones:

- `training-summary-ready`: informa fuentes/obras adquiridas, registros de entrenamiento, modos y cantidad de fuentes nuevas para los motores estadístico y neuronal, ejemplos neuronales, estado de preentrenamiento especialista y número de idiomas cuyo bundle fue consumido por el runtime. También deja explícito si existe validación gold independiente.
- `checkpoint-persistence-verified`: informa el destino real (repositorio privado o caché cifrada), motivo HTTP sanitizado del fallback, round-trip y tamaño del checkpoint.

Estos eventos no incluyen texto de corpus, rutas privadas, URL del almacén, tokens ni claves. Su objetivo es hacer verificables los resultados del entrenamiento y evitar que una ejecución exitosa oculte si los motores reutilizaron checkpoints sin incorporar datos nuevos.

### Calibración neuronal por idioma después de una reconstrucción completa

- Una reconstrucción completa puede mejorar el promedio y, al mismo tiempo, degradar idiomas individuales. No basta con revisar un único promedio global.
- Después del pase que actualiza todos los parámetros, RUNTIME-30 ejecuta un pase adicional de calibración de adaptadores por idioma sobre los mismos documentos de entrenamiento autorizados.
- Este pase solo puede reutilizar los IDs exactos de fuentes ya registrados en el checkpoint candidato. La excepción está protegida en el motor: requiere un checkpoint inicial y el modo `language-adapters-only`; cualquier fuente nueva o combinación de fuentes existentes/nuevas se rechaza.
- Durante la calibración permanecen congelados los embeddings compartidos, embeddings posicionales, pesos de salida y sesgos. Solo puede modificarse el vector del idioma correspondiente.
- La selección de cambios utiliza exclusivamente la partición interna retenida de las mismas obras de entrenamiento. Se revierte el adaptador de cualquier idioma cuya pérdida NLL empeore o cuya precisión top-1 disminuya en esa evaluación interna.
- Esta selección interna no se considera validación independiente ni prueba de comprensión. Las 30 obras completas reservadas continúan fuera de todo entrenamiento y selección; el control final de no regresión sobre el holdout independiente sigue siendo obligatorio y no se rebaja.
- El evento `neural-language-adapter-calibration-completed` declara idiomas retenidos, revertidos y sin cambio, además de confirmar que los tensores compartidos permanecieron congelados y que el holdout independiente no se usó para seleccionar adaptadores.


### Desglose seguro del error de autorización del almacén

El ciclo emite ahora `storageFallbackStage` con una fase controlada (`github-repository-metadata-read`, `github-contents-read`, `github-contents-read-before-write`, `github-contents-write` o `remote-object-write`). Esto permite distinguir una falta de acceso al repositorio de una falta de permiso Contents write sin registrar la URL, el token ni los datos del checkpoint.

Cuando el repositorio se verifica como privado y el PUT a Contents falla con HTTP 401, comprueba el Repository secret `RUNTIME30_CHECKPOINT_STORE_TOKEN`: token fino con acceso explícito al repositorio privado, permiso `Contents: Read and write`, sin caducar y autorizado por SSO si corresponde. La URL debe apuntar al archivo correcto en `Methos48/runtime30-private-checkpoints`. Tras corregir el secreto, el criterio de cierre es persistencia en `private-github-repository` y round-trip verificado, sin fallback. La clave AES no se debe regenerar para resolver un 401.

# RUNTIME-30: configuración de checkpoints privados

El ciclo privado exige **dos secretos obligatorios** de GitHub Actions: `RUNTIME30_CHECKPOINT_STORE_URL` y `RUNTIME30_CHECKPOINT_STORE_TOKEN`. `RUNTIME30_CHECKPOINT_ENCRYPTION_KEY` es opcional: si no se configura, el código deriva una clave AES-256 estable mediante HKDF-SHA256 a partir del token. No guardes valores de secretos en el repositorio, issues, logs ni conversaciones.

## 1. Clave de cifrado (opcional)

`RUNTIME30_CHECKPOINT_ENCRYPTION_KEY` puede configurarse como Base64 canónico de exactamente 32 bytes aleatorios (AES-256). Si se omite, `readPrivateStoreConfig` deriva la clave con HKDF-SHA256 desde `RUNTIME30_CHECKPOINT_STORE_TOKEN`; no se necesita un tercer secreto. Una contraseña, frase, UUID o texto arbitrario no es una clave válida.

En PowerShell de Windows, genera una clave criptográficamente aleatoria y cópiala directamente al portapapeles:

```powershell
$key = [Convert]::ToBase64String([Security.Cryptography.RandomNumberGenerator]::GetBytes(32))
Set-Clipboard -Value $key
$key.Length
```

Si decides usar una clave explícita, el resultado debe tener 44 caracteres y terminar en `=`. No publiques ni compartas el valor generado. En GitHub, abre **Methos48/desarrollo → Settings → Secrets and variables → Actions** y crea o reemplaza el secreto `RUNTIME30_CHECKPOINT_ENCRYPTION_KEY` pegando el valor del portapapeles.

Si ya existe un secreto con ese nombre, reemplaza su valor; no crees otro nombre.

## 2. Repositorio privado de checkpoints (obligatorio)

`RUNTIME30_CHECKPOINT_STORE_URL` debe apuntar a un archivo en el repositorio separado `Methos48/runtime30-private-checkpoints`, por ejemplo:

```
https://api.github.com/repos/Methos48/runtime30-private-checkpoints/contents/runtime30/checkpoint-bundle.json
```

Confirma que el repositorio está configurado como **Private**. El ciclo comprueba esa privacidad antes de transferir cualquier checkpoint y rechaza el repositorio público del proyecto.

## 3. Token de acceso (obligatorio)

`RUNTIME30_CHECKPOINT_STORE_TOKEN` debe ser un token con acceso al repositorio privado de checkpoints y permiso **Contents: Read and write**. Limita su acceso a ese repositorio; no uses un token amplio si puedes evitarlo.

## 4. Validación y entrenamiento

El preflight `node scripts/preflight-runtime30-private-training.mjs` valida el endpoint, el token, la clave explícita si existe y el registro exacto de corpus autorizado, sin descargar textos ni comenzar entrenamiento. Con la clave omitida, el token debe mantenerse sin cambios entre ciclos: rotarlo cambia la clave derivada y hace ilegibles los checkpoints cifrados existentes.

Después del preflight, el workflow compila, ejecuta regresiones, adquiere únicamente las fuentes permitidas CC0 1.0/dominio público verificable, entrena y solo acepta la persistencia tras cifrado AES-256-GCM y recuperación verificada.

Un preflight correcto no significa que se haya adquirido corpus ni que el entrenamiento haya terminado. El resultado de entrenamiento y la cobertura lingüística deben confirmarse en los logs y el informe de la ejecución.

## Seguridad

- Nunca pegues la clave o el token en el chat, código, commits o logs.
- Si pierdes la clave, los checkpoints cifrados existentes no podrán recuperarse.
- Mantén una copia de seguridad segura de la clave fuera de GitHub.
- No cambies la clave mientras haya checkpoints cifrados que deban reanudarse, salvo que primero migres y verifiques esos checkpoints.


## 5. Diagnóstico específico de HTTP 401 en el almacenamiento remoto

El ciclo mantiene la caché AES-256-GCM como fallback, pero ahora registra una fase técnica sanitizada en `storageFallbackStage`:

| Fase | Interpretación y acción |
|---|---|
| `github-repository-metadata-read` | El token no puede consultar la metadata del repositorio privado. Comprueba que el repositorio exista, que la URL apunte al propietario y repositorio correctos, y que el token no esté vencido/revocado y tenga acceso a ese repositorio. |
| `github-contents-read` | El repositorio pudo verificarse, pero el token no puede leer el archivo de Contents. Comprueba que el token tenga acceso al repositorio privado y permiso Contents Read. |
| `github-contents-read-before-write` | La lectura previa a la actualización del checkpoint está denegada. Comprueba Contents Read y las reglas del repositorio. |
| `github-contents-write` | El token pudo consultar el repositorio y el archivo, pero GitHub rechazó el PUT. La corrección más probable es conceder **Contents: Read and write** al token de acceso fino, limitado a `Methos48/runtime30-private-checkpoints`; revisa también expiración y autorización SSO de la organización. |
| `remote-object-write` | El endpoint no es GitHub Contents API. Comprueba el token y permiso de escritura del proveedor configurado. |

No envíes el token, la clave ni la URL privada por chat o por logs. Tras cambiar permisos, inicia una ejecución manual desde Actions y verifica que `checkpoint-persistence-verified.destination` sea `private-github-repository`, que `roundTripVerified` sea verdadero y que `storageFallbackStage` sea nulo. La caché cifrada sigue disponible mientras se corrige el repositorio remoto; no es necesario bajar los gates de entrenamiento.

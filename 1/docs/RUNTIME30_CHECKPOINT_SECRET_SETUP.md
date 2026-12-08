# RUNTIME-30: configuración de checkpoints privados

El ciclo de entrenamiento exige tres secretos de GitHub Actions. No guardes sus valores en el repositorio, issues, logs ni conversaciones.

## 1. Clave de cifrado (obligatoria)

`RUNTIME30_CHECKPOINT_ENCRYPTION_KEY` debe ser Base64 canónico de exactamente 32 bytes aleatorios (AES-256). Una contraseña, frase, UUID, token de GitHub o texto de 32 caracteres NO sirve.

En PowerShell de Windows, genera una clave criptográficamente aleatoria y cópiala directamente al portapapeles:

```powershell
$key = [Convert]::ToBase64String([Security.Cryptography.RandomNumberGenerator]::GetBytes(32))
Set-Clipboard -Value $key
$key.Length
```

El resultado debe tener 44 caracteres y terminar en `=`. No publiques ni compartas el valor generado. En GitHub, abre **Methos48/desarrollo → Settings → Secrets and variables → Actions** y crea o reemplaza el secreto `RUNTIME30_CHECKPOINT_ENCRYPTION_KEY` pegando el valor del portapapeles.

Si ya existe un secreto con ese nombre, reemplaza su valor; no crees otro nombre.

## 2. Repositorio privado de checkpoints

`RUNTIME30_CHECKPOINT_STORE_URL` debe apuntar a un archivo en el repositorio separado `Methos48/runtime30-private-checkpoints`, por ejemplo:

```
https://api.github.com/repos/Methos48/runtime30-private-checkpoints/contents/runtime30/checkpoint-bundle.json
```

Confirma que el repositorio está configurado como **Private**. El ciclo comprueba esa privacidad antes de transferir cualquier checkpoint y rechaza el repositorio público del proyecto.

## 3. Token de acceso

`RUNTIME30_CHECKPOINT_STORE_TOKEN` debe ser un token con acceso al repositorio privado de checkpoints y permiso **Contents: Read and write**. Limita su acceso a ese repositorio; no uses un token amplio si puedes evitarlo.

## 4. Validación y entrenamiento

El workflow ejecuta primero `node scripts/preflight-runtime30-private-training.mjs`. Esta comprobación valida el formato de la clave, el endpoint, los secretos requeridos y el registro exacto de corpus autorizado, sin descargar textos ni comenzar entrenamiento.

Después del preflight, el workflow compila, ejecuta regresiones, adquiere únicamente las fuentes permitidas CC0 1.0/dominio público verificable, entrena y solo acepta la persistencia tras cifrado AES-256-GCM y recuperación verificada.

Un preflight correcto no significa que se haya adquirido corpus ni que el entrenamiento haya terminado. El resultado de entrenamiento y la cobertura lingüística deben confirmarse en los logs y el informe de la ejecución.

## Seguridad

- Nunca pegues la clave o el token en el chat, código, commits o logs.
- Si pierdes la clave, los checkpoints cifrados existentes no podrán recuperarse.
- Mantén una copia de seguridad segura de la clave fuera de GitHub.
- No cambies la clave mientras haya checkpoints cifrados que deban reanudarse, salvo que primero migres y verifiques esos checkpoints.

> **FLUJO SUPERSEDIDO:** este documento describe una alternativa anterior de checkpoints públicos sin cifrar. El workflow activo `/.github/workflows/runtime30-authorized-training.yml` usa `run-runtime30-private-training-cycle.mjs`, almacenamiento privado externo y checkpoints cifrados AES-256-GCM. No seguir estas instrucciones para nuevas ejecuciones. La visibilidad pública de un checkpoint expone el modelo y su historial.

# RUNTIME-30 — checkpoints públicos en el repositorio existente

Fecha: 2026-12-07

## Decisión autorizada

El propietario autorizó expresamente guardar checkpoints de entrenamiento **sin cifrar** en el repositorio público existente `Methos48/desarrollo`. Esta decisión sustituye, para el flujo de entrenamiento activo, el requisito previo de un repositorio privado separado y los secretos de almacenamiento asociados.

## Destino

- Repositorio: `Methos48/desarrollo`
- Rama: `main`
- Archivo: `1/runtime30-checkpoints/checkpoint-bundle.json` (raíz del repositorio)
- Escritura: GitHub Contents API con el token automático `GITHUB_TOKEN` de GitHub Actions.
- Permiso del workflow: `contents: write`.
- No requiere un segundo repositorio, token personal, URL de almacenamiento ni clave persistente.

## Advertencia de privacidad y permanencia

El checkpoint se publica en texto claro como JSON. Cualquier persona puede descargarlo, copiarlo y conservarlo. Las actualizaciones crean commits y los checkpoints anteriores pueden permanecer accesibles en el historial Git incluso después de reemplazar el archivo o borrarlo de la versión actual. El propietario aceptó esta exposición al autorizar checkpoints públicos sin cifrar.

No colocar contraseñas, tokens, claves privadas, datos personales, manuscritos privados ni corpus crudos dentro de los checkpoints. El flujo solo debe publicar el bundle técnico generado por los motores. El código limita el archivo a 50 MiB para mantenerse dentro de límites prácticos de la API de GitHub.

## Comportamiento del ciclo

1. Audita el registro de fuentes aprobadas.
2. Descarga el checkpoint público anterior, si existe.
3. Genera una clave AES-256-GCM efímera solo para el trabajo temporal del runner, a fin de usar el motor de entrenamiento existente; la clave se borra al finalizar y nunca se publica.
4. Reanuda el entrenamiento desde el bundle anterior.
5. Descifra el nuevo bundle dentro del directorio temporal del runner.
6. Publica el JSON sin cifrar en el archivo de checkpoint público.
7. Vuelve a descargarlo y compara SHA-256 antes de declarar persistencia verificada.
8. Elimina el directorio temporal.

La clave efímera no protege el archivo publicado: la copia persistida es deliberadamente pública y sin cifrar.

## Ejecución gratuita y límites

El workflow usa GitHub Actions y el token automático del propio repositorio. No requiere configurar secretos ni contratar un repositorio adicional. El uso está sujeto a los límites gratuitos de GitHub Actions y a los límites de API/almacenamiento de GitHub. El proyecto no debe habilitar facturación ni consumir minutos de pago; si se alcanza un límite gratuito, el ciclo debe quedar detenido y reportarlo, nunca iniciar cargos voluntariamente.

## Estado y alcance

Este cambio adapta la persistencia al repositorio público ya existente. No demuestra por sí mismo que se hayan descargado corpus, completado ciclos de entrenamiento, adquirido capacidad lingüística ni validado los 30 idiomas. Esos resultados solo se reportarán después de que el workflow termine y sus artefactos y métricas se verifiquen.

Los corpus externos siguen sujetos a la política de autorización del proyecto: CC0 1.0 o dominio público verificable, con licencia y procedencia registradas. No se incorpora código de terceros.

# `call-golden`: la golden box de las cajas de llamadas

**NO SE BORRA, NO SE SUSPENDE A MANO NI SE REUSA PARA LLAMADAS.**

Desde el 17-dic-2026 todas las cajas de llamadas bajo demanda (transmisores `call-auto-tx-*` y salas
`call-auto-salas-*`, `createCallBox` en `app/.server/services/call-boxes.server.ts`) copian su env base
de `call-golden`: una caja `fixter-call-svc` chica (1 vCPU, 1 GB), persistente, dueño `fixter-calls`,
que pasa dormida y sólo se despierta para que le lean `/etc/livekit-runtime/.env`. No atiende llamadas.

Antes la fuente era una caja viva (`call-tx-1` para tx, `call-espera-prueba` para salas). El 17-dic se
borraron los `call-tx-*` y Record/Live dejaron de funcionar a una hora de un vivo.

## Orden de respaldo

1. `call-golden`.
2. Fuentes viejas (`LEGACY_SOURCES`: `call-espera-prueba`, y `call-tx-1` para tx).
3. El último env bueno, cifrado en la bóveda (`VaultSecret` `boxes.baseEnv`, JSON `{env, from, at}`).
   Se reescribe cada vez que se lee un env distinto de una caja.

Si no nace de la golden, el motivo queda en `lastBoxError` (se ve en `/admin/ajustes`) y en el log
(`[cajas] … call-golden falló …`).

## Qué lleva

Sólo lo que pasa `CLONE_ENV` (plan, prefijo, `LK_API_KEY`, llaves de subida HLS/Tigris, Whisper…).
Nada de RTMP, dominio, TURN ni secretos propios: cada caja nueva genera los suyos.

## Cambiar el env base

Para cambiar algo de lo que heredan las cajas nuevas (p. ej. rotar las llaves de HLS), cámbialo en una
caja que ya funcione y vuelve a correr:

```sh
npx tsx --env-file=.env --env-file=<archivo con STREAM_KEYS_MASTER> scripts/cajas/golden-box.ts --from <caja>
```

El script crea `call-golden` si no existe (o la despierta), le escribe el env filtrado, lo comprueba,
lo guarda en la bóveda y la vuelve a suspender. No toca ninguna otra caja más que para leerle el env.

El router no deja que un inquilino cree cajas `protected` (`sandbox-host/cmd/sandbox-router/tenant.go`),
así que la protección es este aviso y el de gs.

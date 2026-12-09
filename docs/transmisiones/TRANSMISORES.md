# Transmisores de En vivo

Desde el 8-dic-2026. Diagrama y decisiones: `arquitectura-transmisores.html` (abrir en el navegador).

## Qué es

- **Caja de salas** (`llamadas.fixtergeek.com`, 8 vCPU / 8 GB): recibe a la gente. Tiene un solo grabador.
- **Transmisores** (`call-tx-N`, 3 vCPU / 3 GB, misma plantilla `fixter-call-svc`): no reciben gente. Cada uno
  entra a UNA sala de la caja de salas como grabador oculto, compone el video y lo manda a YouTube. Duermen
  a los 5 min sin transmitir y despiertan solos con la primera petición.
- Con N transmisores salen N transmisiones a la vez, más una por el grabador de la caja de salas.

## Quién sale por dónde

| Plan | Sale por | Por qué |
|---|---|---|
| Prueba gratis, Por llamada, Indi | Transmisor libre; sin transmisor libre, caja de salas | No guardan grabación: el transmisor tira el MP4 al parar |
| Pro, Taller, Evento | Caja de salas | Guardan grabación (HLS y transcript los hace la caja de salas) |
| Club de Agentes | Caja de salas | Sin cambios |

- Un transmisor marcado `trialOnly` sólo atiende pruebas gratis; una prueba toma primero ése y luego cualquiera.
- Sin `LIVE_TX_BOXES` todo sale por la caja de salas, como antes.

## Flujo de «Grabar» con «En vivo» (sitio)

`startRecording` en `app/.server/services/club-recording.server.ts`:

1. Crea el evento en YouTube (`prepareBroadcasts`).
2. `startOnTransmitter` (`live-transmitters.server.ts`): pregunta `/rec/state` a cada transmisor, elige uno libre,
   pide a la caja de salas un pase de grabador (`POST /admin/recorder/token`) y arranca en el transmisor
   `POST /admin/recording/start` con `remote: { ws, token }` y el sobre firmado con el secreto de ESE transmisor.
3. Anota en la caja de salas quién transmite la sala (`POST /admin/recorder/remote`). Desde ahí
   `GET /rec/state?room=` de la caja de salas contesta con el estado del transmisor (al aire, destino caído, corte).
4. Guarda `CommunityRecording.boxUrl` con la URL del transmisor.
5. Al detener (`finish`): para en el transmisor, borra su MP4, quita la anotación y borra la fila.

## Topes de minutos

Viajan firmados en el sobre (`maxMinutes`); la caja corta sola y avisa en la sala.

- Prueba gratis: 10 minutos desde el primer arranque (`Community.liveTrialUsedAt`); si se corta, puede reanudar lo que quede.
- Por llamada: lo que falte para que cierre su ventana (`livePeriodEnd`).
- Además aplica el tope del plan de la caja (`BOX_MAX_REC_MINUTES`).

## Transmisiones al mes

- Indi: 4 por periodo de cobro; Pro y Taller, ilimitadas (`monthlyAirs` en `app/lib/live-plans.ts`).
- Se cuentan en `Community.liveAirDates` al dar «Grabar» con «En vivo» (`airQuota`); rearrancar dentro de 3 h no gasta otra.
- Si la renovación no llegó y `livePeriodEnd` quedó vencido, el periodo se recorre de mes en mes y el tope se reinicia igual.

## Almacenamiento de grabaciones

- Pro 10 h, Taller 40 h (`storageHours`); Por llamada e Indi no guardan. Suma `endedAt − startedAt` de las filas
  `recording|uploading|ready` que no salieron por transmisor (`storageUsedMinutes`).
- Lleno: «Grabar» sin «En vivo» se rechaza; con «En vivo» sale por un transmisor y no se guarda (sin transmisor libre, se rechaza).
- El panel muestra «X h de N h» y deja borrar grabaciones.

## Prueba gratis

- `/en-vivo/probar` (pide sesión) crea el espacio con plan `prueba`: 720p, 4 participantes, sala abierta 7 días.
- Una por cuenta: quien ya tiene (o tuvo) un espacio de En vivo llega a su panel.
- Siempre sale «oculta» en YouTube. Sin canal conectado la sala abre igual para probar cámara y pantalla.
- No bloquea la compra: `hasLivePlan` es falso para una prueba.

## Configuración

- Sitio (`/app/secrets.env` de la caja app-host; procedimiento en `docs/club-rediseno/PIEL-LLAMADA-DIAGNOSTICO.md`, paso B):
  `LIVE_TX_BOXES=[{"url":"https://sb-…-8088.sandboxes.easybits.cloud","token":"<ADMIN_TOKEN>","secret":"<EVENT_TICKET_SECRET>","trialOnly":true}]`
- Secretos de cada caja: `~/.fixter-call-boxes/<nombre>.env` (nunca se imprimen).
- Crear otro transmisor: `VCPUS=3 MEM_MB=3072 ROOM_PREFIX=fx- scripts/create_fixter_call_box.sh tx-N taller` en
  sandbox-host, y agregarlo a `LIVE_TX_BOXES`.

## Red entre cajas (parche temporal en el servidor B)

Dos cajas del mismo servidor no se alcanzan: la plataforma sólo abre el puerto de video (UDP 49001 de la caja de
salas) a lo que entra de internet, y aísla las cajas entre sí. Sin arreglarlo, el transmisor entra a la sala y
graba una pantalla con «could not establish pc connection».

- **Resuelto en la plataforma el 8-dic-2026** (sandbox-host `94a2485`, servicio desplegado en el servidor B):
  `AddForward` pone, por cada puerto UDP expuesto, el paso desde las otras cajas del mismo servidor, y lo quita al
  dormir o destruir la caja. Sobrevive a reinicios y no depende de la IP de la caja de salas.
- El parche temporal (`/root/fx-hairpin.sh`) quedó retirado; probado sin él con un transmisor a 720p.
- El servidor A todavía corre el servicio anterior: hoy no hay cajas de llamadas ahí. Se actualiza en su siguiente despliegue.

## Medido el 8-dic-2026 (transmisor de 3 vCPU / 3 GB, sala en la caja de producción)

| Sala | Calidad | CPU de la caja | Memoria |
|---|---|---|---|
| 2 personas | 720p | 49 % (1.5 núcleos) | 0.7 GB |
| 6 personas | 720p | 52 % (1.6 núcleos) | 0.8 GB |
| 3 personas | 1080p | 38 % (1.2 núcleos) | 0.9 GB |

## Probar

- Caja: `node test/rec-pipeline.mjs` en `templates/fixter-call-svc` de sandbox-host (45 comprobaciones; la sección h
  levanta dos instancias: transmisor y caja de salas).
- Sitio: `npx vitest run app/.server` (`live-transmitters.test.ts`, `live-plan.test.ts`).
- Real, sin YouTube: `tx-test.sh <personas> <720|1080> <segundos>` del scratchpad de la sesión (navegadores falsos en
  una sala `fx-prueba-…` de producción y el transmisor mandando a un receptor RTMP interno).

## Moneda, liga pública y reproductor para insertar (8-dic-2026)

- Tarjetas con switch MXN/USD (`priceUsd` en `app/lib/live-plans.ts`: 2.99 / 5.99 / 14.99 / 34.99; Pro $249 y Taller $599 MXN desde el 9-dic-2026, junto con las cajas de comunidades). El form manda
  `currency` y `createLivePlanCheckout` cobra en esa moneda (también tras el login, `?currency=`).
- Cada grabación lista tiene liga pública `/en-vivo/v/:id/:key` y reproductor para iframe `/en-vivo/embed/:id/:key`
  (`frame-ancestors *`, sin navbar). La llave es HMAC del id (`recordingShareKey`), no se guarda. Deja de abrir si
  se borra, se oculta o el plan ya no guarda grabaciones. Lógica en `sharedRecording` (`club-recording.server.ts`).
- Panel: cuadrícula de miniaturas, «Copiar liga», «Copiar código para insertar», «Borrar».
- Falta: descargar el MP4 (en Tigris sólo está el HLS; el MP4 vive en la caja).

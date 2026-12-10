# Auditoría: llamadas, transmisiones y planes (9-dic-2026)

Estado del código: 1137 tests en verde. El typecheck sólo marca errores viejos ajenos (courseDetail, talleres).
Webhooks sin choque: `customer.subscription.*` separa por `metadata.type` (`live-plan` contra membresía) y el
espacio de En vivo es una `Community` con `unlisted: true` y sin precio. Membresía y plan no se pisan.

## Bloqueantes antes de mandar tráfico

1. **El club compite con los clientes por los transmisores.** Con «grabar en pares» activado, toda grabación que se
   guarda pasa por un transmisor: la del Club de Agentes, la de cualquier comunidad sin plan y la de Pro y Taller.
   El pool de pago tiene 2. Si 2 clientes están al aire, la llamada del club no graba («No hay transmisor libre»), y
   la membresía promete la grabación de cada llamada (`club-recording.server.ts:137-178`).
   Arreglo: reservar un transmisor para comunidades sin plan (bandera como `trialOnly`) o darles prioridad.
2. **La sección «Cajas» del home contradice a `/en-vivo` con el mismo precio.**
   - $249: la Caja Asesoría dice «10 personas, 1 sala, grabación 60 min» y se pide por lista de espera. El plan Pro
     de `/en-vivo` cobra $249 en línea por 10 participantes, 30 espectadores y 10 h guardadas.
   - $599: la Caja Taller promete «3 salas a la vez» y «YouTube **y Facebook**». El Taller de `/en-vivo` sale sólo a
     YouTube y abre una sala.
   - Caja Evento ($990): el botón «Contratar la Caja Evento» lleva a `/en-vivo#precios`, donde Evento no está a la
     venta (`onSale: false`). El embudo se rompe.
   - El banner `CallBoxBand` de cada comunidad manda a esas cajas («desde $249»).
   Arreglo: que `CallBoxesSection` pinte `livePlans` (una sola fuente) o quitar la sección y dejar el link a `/en-vivo`.
3. **Una sola caja de salas para todo.** El club, las comunidades y todos los clientes de En vivo comparten
   `call-espera-prueba` (cupo total `BOX_MAX_PARTICIPANTS`/`BOX_MAX_ROOMS`). Un Taller lleno (30+70 = 100
   personas) más la llamada del club pueden pasar el cupo; la puerta del plan (`doorRole`) no ve el cupo global.
   Revisar el env de la caja y el tamaño de la máquina contra 2 Talleres simultáneos más el club.

## Menores

- Los planes sin grabación, cuando no hay transmisor libre, salen por el grabador único de la caja de salas. Si el
  club está grabando ahí (modo viejo), ese cliente no sale.
- `/en-vivo` dice «Un solo destino (YouTube)», pero el código de Facebook (`saveFacebookPage`) sigue vivo. Hay que
  decidir si se anuncia o no.
- Indi ($99/mes) y la membresía del club ($99/mes) cuestan lo mismo. Sólo choca si se ofrecen en la misma
  pantalla, cosa que hoy no pasa.

## Resuelto el mismo 9-dic (noche)

1. **Transmisores bajo demanda.** Si no hay uno libre, nace otro (`call-auto-tx-*`) en ~1 min y la grabación sigue;
   siempre queda uno libre y los automáticos se tiran tras 24 h sin uso (job `call_boxes_reap`). Probado en
   producción: nació, grabó 30 s de una sala y subió HLS 1080p/480p a Tigris; luego se tiró.
2. **Precios con una sola fuente.** `CallBoxes.tsx` quedó sólo con el banner, que lee `livePlans` y manda a
   `/en-vivo#precios` (commit `68a62da`).
3. **Cajas de salas bajo demanda.** Si una sala nueva no cabe en la principal, nace `call-auto-salas-*` y la sala se
   queda ahí todo el día (`CallRoomAssignment`). Probado: nació sana (plan evento, 100 personas / 5 salas) y un
   transmisor grabó una sala suya.

Cómo nacen: la app habla con el router de sandbox-host por su API pública (`https://ns3140187.ip-54-38-94.eu`; las
cajas no alcanzan el bridge `:8079`) con un **token de inquilino** acotado (`/etc/sandbox-router/tenants.json`:
owner `fixter-calls`, plantilla `fixter-call-svc`, máx. 12 cajas). El token vive cifrado en `VaultSecret`
(`boxes.tenantToken`); se cambia en `/admin/ajustes`, que también enseña en qué paso va una caja que nace y por qué
falló la última.

**Conectividad** (igual que el huddle de Ghosty Teams): UDP port-preserving (`NODE_PORT`) + respaldo ICE por TCP
(`LK_TCP_PORT`, también port-preserving) + `PUBLIC_WS_URL` explícito. La caja principal ya lo tiene (TCP 49015,
aplicado el 9-dic 18:30 sin gente dentro). **TURN/TLS en el 443 del fierro B** (9-dic 20:17, sólo la caja principal):
`turns:turn.fixtergeek.com:443`, cert de acme.sh en el fierro A que se sube solo a `/api/call-turn`; el job horario
lo aplica con la caja vacía. Probado con Chrome forzado a relay (relay tls por 443, cuadros enviados) y grabación de
30 s. Las cajas automáticas de salas siguen sin TURN (sólo una caja por fierro puede tener el 443). Runbook en
sandbox-host `templates/fixter-call-svc/DEPLOY.md`.

Pendiente: rotar `BOX_OWNER_KEY` de `call-espera-prueba` y `call-tx-1` (se vieron en una terminal local; decisión de
bliss: no por ahora).

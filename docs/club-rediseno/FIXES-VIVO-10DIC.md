# Arreglos del vivo del Club de Agentes de IA (10-dic-2026, 19:00 CDMX)

Fallas de la sala y la transmisión anotadas en vivo (`~/ghosty-studio/docs/claude/pendientes-vivo-club-10dic.md`,
puntos 5–10 y 16). Por cada una: causa (con evidencia), arreglo, estado y cómo verificarlo en el próximo vivo.

- **Sitio (fixtergeek.com)**: commit `688623f` en `main` (deploy por GHCR Image).
- **Caja (`fixter-call-svc`)**: sandbox-host `9fcb1ca` en `main`. **Commiteado, NO instalado**: ninguna caja lo tiene.
  Pasos al final («Rollout de la caja»), para la sesión de `~/fixter2025`, que opera las cajas.

| # | Falla | Estado |
|---|---|---|
| 1 | Transmisores chicos no aguantan 1080p a dos destinos | Sitio desplegado + caja commiteada |
| 2 | «YouTube + Facebook: no signal» junta destinos | Caja commiteada |
| 3 | El grabador no recibe la primera publicación (cuadros grises) | Caja commiteada (vigía); causa raíz = hipótesis |
| 4 | Cámara congelada | Caja commiteada |
| 5 | Grabación partida en dos (antes/después de 19:23) | Agrupadas en una tarjeta (ya en prod, `5fac8c4`); unirlas en un solo HLS = propuesta |
| 6 | HLS de la parte 1 sin audio en las orillas | Caja commiteada |
| 7 | Audio de Brenda adelantado | Perilla en la caja commiteada; calibrar = propuesta |
| 8 | Aviso «You stopped sharing your screen…» en inglés y confuso | Idioma: sitio desplegado. Texto y rastro: caja commiteada |
| 9 | Momentos sin poder generarse una hora | Sitio desplegado + caja commiteada |
| 10 | Vista «Quien habla / Cuadrícula» para la transmisión | Caja commiteada |

---

## 1. Transmisores de 3 vCPU no aguantan 1080p

**Causa.** Desde el 9-dic todo «Grabar» del club va a un transmisor (`call-tx-*`, 3 vCPU) con subida en vivo.
En ese modo el MISMO ffmpeg codifica 1080p **y** 480p (`uploadFfmpegArgs`), Chromium decodifica y compone todas
las cámaras y la pantalla, y x264 va en `veryfast`. En vivo: carga 3.5, ffmpeg 133 % de CPU, YouTube con búfer y
Facebook «caído, reintentando» cada segundo. Las ramas RTMP no cuestan CPU (medido el 12-nov,
`ARQUITECTURA-GRABACION.md`): lo que no cabe es componer + dos encodes en 3 núcleos. A las 19:21 se apagaron los
transmisores y la caja de salas (8 vCPU) lo sacó bien.

**Arreglo.**
- Sitio (`live-transmitters.server.ts`, `club-recording.server.ts`): `txFits()` — 1080p al aire sólo va a un
  transmisor con ≥ 6 vCPU (sólo grabar 1080p: ≥ 4; 720p: cualquiera). El transmisor que no reporta sus núcleos
  (plantilla de hoy) se toma por 3. Sin transmisor que alcance → `reason: "capacity"`: si la caja de salas está
  libre sale por ella (lo que se hizo a mano el 10-dic); si está ocupada, usa el transmisor chico de todos modos
  (`allowSmall`) en vez de no grabar. Con `capacity` ya no se levanta otro transmisor igual de chico.
  Perillas: `LIVE_TX_MIN_VCPU_1080`, `LIVE_TX_MIN_VCPU_REC_1080`, `LIVE_TX_DEFAULT_VCPU`.
- Caja (`server.mjs`): con menos de 6 núcleos el encode baja a `superfast` (principal) y `ultrafast` (480p);
  `REC_PRESET`/`REC_PRESET_SMALL`/`REC_FULL_CPUS` lo fuerzan. `/rec/state` publica `cpus`.
- Señal de salud: ffmpeg corre con `-progress pipe:1 -stats_period 5`; `rec.encoder` = `{speed, dupPct, slow}`.
  «Lento» = `speed < 0.95x` o > 10 % de cuadros duplicados dos ventanas seguidas (con x11grab la velocidad sola
  engaña: la marca de tiempo sigue al reloj y lo que se pierde son cuadros). Sale en `/rec/state.encoder`, en el
  journal («el encode NO alcanza el tiempo real») y como aviso fijo al anfitrión en la sala.

**Efecto inmediato (ya en prod).** Con los transmisores de hoy (3 vCPU, sin `cpus`), una grabación 1080p del club
o de Pro/Taller sale por la caja de salas cuando está libre. Si se quieren de vuelta en transmisores: crearlos de
≥ 6 vCPU (la plantilla nueva reporta `cpus` sola) o subir `LIVE_TX_DEFAULT_VCPU` bajo su propio riesgo.

**Verificar.** Antes del vivo: `curl https://<tx>/rec/state | jq .cpus` (tras el rollout). En el vivo:
`/rec/state?room=<sala>` → `encoder.slow` en `false` y `speed` ≈ 1.0; journal sin «NO alcanza».

## 2. Letrero de destinos

**Causa.** La caja ya sabía el estado por destino (`liveHealth`), pero la sala armaba
`"YouTube" + " + " + "Facebook: sin señal, reintentando"` → «YouTube + Facebook: no signal, retrying», que se lee
como si los dos estuvieran caídos (sólo Facebook lo estaba; YouTube con búfer).

**Arreglo (room.html).** Un estado por destino: `AL AIRE · YouTube ✓ · Facebook ✗ sin señal`; todos caídos:
`SIN SEÑAL · …`; sin saber cuál: `? sin confirmar`. El tooltip dice cuál no recibe y cuál sí. Traducido al inglés.
`test/rec-notices.mjs` actualizado (pasa).

**Verificar.** En el próximo vivo con dos destinos, el letrero lista cada uno con su marca.

## 3. El grabador no recibe la primera publicación

**Causa (hipótesis, no medida).** El recuadro aparecía (hubo `TrackSubscribed`) pero sin cuadros, y volver a
compartir lo arreglaba siempre. Con `dynacast` el publicador sólo enciende las capas que alguien pide; si el pedido
del grabador (que entra con `adaptiveStream: false`) se pierde en la carrera del primer publish, la capa nunca se
enciende. Volver a publicar repite el pedido. Falta confirmarlo con los `rec-heal` del próximo vivo.

**Arreglo (room.html, `recorderMain`).** Vigía cada 3 s: un video suscrito y en el compuesto que no ha pintado un
solo cuadro en 6 s (o una cámara quieta 9 s) se re-engancha; si sigue, se re-suscribe (`setSubscribed`
false → true, = pedido nuevo), hasta 5 veces, cada 8 s como mucho. A las pantallas sólo se les exige el primer
cuadro (una ventana quieta no manda cuadros nuevos). Cada intento queda en `/admin/diag` como `rec-heal`.

**Verificar.** Compartir pantalla y cámara por primera vez con el grabador ya dentro: debe verse en ≤ 10 s.
`/admin/diag` de la caja que graba: buscar `rec-heal` (si aparece, la hipótesis se confirma y el vigía lo arregló).

## 4. Cámara congelada

**Causa.** La misma del cuadro negro de la pantalla (13-nov): `LocalTrack` de livekit-client 2.21.0 escucha el
`mute` de la pista de captura y a los 5 s pausa la subida (`pauseUpstream` → `replaceTrack(null)`); comprobado en el
SDK horneado (`debouncedTrackMuteHandler … pauseUpstream`, 5e3). Con Chrome ocupado (pestañas nuevas, ghosty-browser
tomando capturas) la cámara deja de entregar cuadros un momento → `mute` → subida pausada → cuadro congelado.

**Arreglo (room.html).** `hardenCamTrack` + `startCamUpWatch`: se le quitan al SDK esos oyentes y cada 2 s se reanuda
la subida si quedó pausada, se vuelve a blindar si el SDK cambió la pista y se reinicia (`restartTrack`, sin gesto) si
terminó sola. Apagar la cámara con el botón no se toca. Rastro: `camera-muted`, `camera-upstream-paused`, `camera-ended`.

**Verificar.** Con la cámara prendida, abrir 5–10 pestañas en el Chrome que transmite y volver: la cámara sigue viva
en la sala y en la grabación. En `/admin/diag`, si hubo `camera-upstream-paused` es que el vigía la rescató.

## 5. Grabación partida en dos

**Causa.** No fue reiniciar los destinos: a las 19:21 se apagaron los transmisores y a las 19:23 se volvió a dar
«Grabar» por la caja de salas. Son DOS máquinas, dos ffmpeg y dos filas; un corte así no se puede evitar dentro de
un proceso. (Agregar o quitar un destino a media grabación tampoco se puede: es el mismo `tee`; por eso «En vivo» se
bloquea mientras se graba.)

**Estado.** Las partes ya salen juntas en una tarjeta de Grabaciones con su fila de partes (`5fac8c4`, en prod).
Con el arreglo 1 el club ya no empieza en un transmisor chico, que fue lo que obligó a cambiar de máquina.

**Propuesta (no hecha).** «Unir partes» en el admin: una fila nueva cuyo `hls/` tiene playlists que encadenan los
segmentos de las partes con `#EXT-X-DISCONTINUITY` (por calidad común: 1080p y 480p; la parte de caja de salas trae
además 720p) y el transcript concatenado con el desfase de cada parte. Hay que confirmar antes que el proxy HLS
(`~/.server/hls`) firma rutas fuera de la carpeta de la fila (`../<id>/hls/…`); si no, copiar los `.ts` en Tigris
(sin egreso, es el mismo bucket).

## 6. HLS de la parte 1 sin audio en las orillas

**Causa.** En modo subida cada `.ts` se sube en cuanto cierra, sin revisarlo. Con el transmisor saturado el audio
llegó tarde al principio (primer segmento con 0.55 s de audio) y dejó de llegar al final (segmentos 190–201, el audio
acaba 67 s antes): `aresample=async` sólo rellena huecos cuando llega audio nuevo, no cuando deja de llegar (pulse
sin CPU, o la cola de audio que se tira al parar). El reproductor del navegador se quedaba esperando audio.
Reproducido en laptop: un segmento con audio de 6.89 a 7.41 s contra video de 1.47 a 7.47 s, idéntico al del vivo.

**Arreglo (server.mjs, `ensureSegmentAV`).** Antes de subir, cada `.ts` se mide por paquetes (`ffprobe`). Si al
audio le falta > 0.5 s al principio o al final (o no hay), se rehace SÓLO su audio: el existente recorrido a su lugar
(`aresample=first_pts`) y completado con silencio (`apad`) hasta donde llega el video; sin audio, `anullsrc`. Video
copiado con sus marcas (`-copyts`), la playlist no cambia. Contadores `avRepaired`/`avBad` en `/rec/state.upload`, en
el estado de la publicación y en el journal. Prueba nueva en `test/rec-upload.mjs` (audio que se acaba a los 8 s:
los 10 segmentos suben con audio de punta a punta). La parte 1 ya la reparó bliss a mano.

**Verificar.** Tras el vivo: journal de la caja sin «no pude rehacer su audio»; si dice «N segmentos con audio
rellenado», la grabación se reproduce igual de punta a punta (probar en Safari y Chrome adelantando al final).

## 7. Audio de Brenda adelantado

**Causa probable (sin medir).** En el compuesto el video llega a ffmpeg más tarde que el audio por construcción:
Chromium decodifica, compone y pinta en Xvfb antes de que x11grab capture; el audio va directo del sink de pulse.
Ese retraso (~100–300 ms en caja holgada, más en una saturada — la parte 1 iba en una) adelanta el audio. Además,
en la sala cada pista se pinta en su propio `<video>`/`<audio>` y el jitter buffer del video de alguien con red
inestable crece sin que el audio lo espere.

**Arreglo.** Caja: perilla `REC_AV_OFFSET_MS` (retrasa el audio en el compuesto; 0 = como hoy).
**Propuesta**: medirlo con una palmada a cámara en el ensayo (grabar 30 s, ver el desfase en el HLS) y fijarlo en el
env de la caja de salas; con el arreglo 1 la caja ya no va saturada, que era lo que lo agrandaba.

**Verificar.** Palmada a cámara al inicio del próximo vivo y revisar el cuadro contra la onda en la grabación.

## 8. Aviso «You stopped sharing your screen (the capture was cut) · Share again»

**Causa del inglés.** La sala toma el idioma de la cookie `fx_lang` (un año) que dejó la prueba del App Review de
Meta (5-dic) en el navegador de bliss: sala Y grabador salieron en inglés. **Arreglo (sitio, desplegado):** en el
club la cookie ya no cuenta; sólo un `?lang=en` explícito. En `/en-vivo` sigue igual.

**Causa del texto.** Decía «Dejaste de compartir» cuando lo cortó el navegador, y no decía qué hacer. **Arreglo
(room.html):** «Tu pantalla ya no llega a la sala: el navegador cortó la captura (se cerró o se ocultó lo que
compartías, o se pulsó «Dejar de compartir» en la barra de Chrome). Vuelve a compartirla.» (y su versión en inglés).

**Por qué se cortó sola.** No se sabe: el SDK despublica cuando la pista de captura termina (cerrar la ventana o
pestaña capturada, el botón nativo de Chrome, o macOS cortando la captura). Ahora `screenshare-lost` en
`/admin/diag` lleva `surface=` (monitor/window/browser), `hidden=`, `secs=` y `muted=`. **Para la sesión de fixter:**
leer `/admin/diag` de `call-espera-prueba` alrededor de las 02:25 UTC del 11-dic (`screenshare-stopped` /
`screenshare-lost` de bliss) — es lo único que puede decir qué pasó.

## 9. Momentos sin generarse una hora

**Causa.** La parte 2 (89 min) se transcribía con whisper `small` en la caja de salas usando 4 hilos (el default de
whisper.cpp, sin `-t`) de 8; tardó más de una hora. Mientras, `transcript-json` contestaba `not_found` y el admin
decía «todavía no está listo» sin decir si avanzaba.

**Arreglo.**
- Caja: whisper con todos los núcleos si no se graba (con grabación en curso, la cuarta parte) y prioridad baja
  (`nice 10`, el en vivo gana); `-pp` da el avance y `transcript-json` contesta `{status: "transcribing", progress,
  etaSec, audioSec}` en vez de `not_found`.
- Sitio (`club-moments.ts`, desplegado): el admin dice «La transcripción va en 45 %; faltan ~25 min» y, con la caja
  de hoy (sin avance), lo estima por la duración: «una llamada de 89 min tarda ~62 min y lleva 20; faltan ~42 min».
  Si pasó el doble de lo esperado o falló, lo dice como problema. Test nuevo `club-moments-pending.test.ts`.
- **Propuesta**: transcribir con Parakeet en `whisper-svc` (7 s contra 34 s por 55 s de audio, medido 25-oct);
  pide llegar a esa caja desde el fierro B y mandar el audio por tramos.

**Verificar.** Pulsar «Momentos» justo al terminar el próximo vivo: el mensaje debe dar porcentaje (tras el rollout)
o estimado. Tiempo real de whisper en el journal (desde «transcribing» hasta el `.json`).

## 10. Vista de la transmisión: «Quien habla | Cuadrícula» (pedido de bliss)

**Lo que había.** El compuesto ya sabía pintar un mosaico (`layout: "grid"` en la metadata de la sala,
`/host/on-air` con `kind: "grid"`, y el grabador lo obedece en cualquier modo), pero el botón «▦ Mosaico de
cámaras para todos» sólo salía en salas de evento (webinar); en el club (taller) no había control.

**Arreglo (room.html).** En el panel del anfitrión, siempre: «Vista de la transmisión: [Quien habla] [Cuadrícula]».
Cuadrícula = todas las cámaras con video en cuadros iguales con nombre (quien no tiene cámara no ocupa cuadro en el
video), acomodo 2 → 2×1, 3 → 3×1, 4 → 2×2, 5–6 → 3×2. Si alguien comparte pantalla manda la pantalla con su
burbuja de cámara, elija lo que elija. En taller la vista de cada participante no cambia: sólo lo que se transmite y
se graba. `test/run.mjs` actualizado al control nuevo.

**Verificar.** En el ensayo: anfitrión → Participantes → «Cuadrícula» con 3+ cámaras; YouTube muestra la cuadrícula;
compartir pantalla → pantalla + burbuja; dejar de compartir → cuadrícula otra vez; «Quien habla» regresa a la cámara
de quien habla.

---

## Rollout de la caja (para la sesión de `~/fixter2025`)

Nada de esto se ha instalado. La sesión de fixter decide cuándo (nunca el día de un vivo).

1. `cd ~/sandbox-host && git fetch && git log -1 origin/main` debe incluir `9fcb1ca`. Trabajar desde un worktree de
   `origin/main` (lo local puede ir atrás).
2. Pruebas en laptop (pasan en `9fcb1ca`): `node test/rec-upload.mjs`, `node test/rec-pipeline.mjs`,
   `PUPPETEER_CORE=… node test/rec-notices.mjs`, `PUPPETEER_CORE=… node test/run.mjs`, `… test/lang.mjs`.
3. Hornear la plantilla como siempre (`DEPLOY.md`: copiar TODOS los archivos del template, `docker build`,
   `build_template.sh`, verificar el marcador dentro de la imagen: `grep -n ensureSegmentAV server.mjs` y
   `grep -n hpView room.html`) y replicar a B.
4. Cajas vivas (en caliente, con la sala vacía y sin grabación en curso): `server.mjs` y `room.html` a
   `/opt/fixter-call-svc/` de `call-espera-prueba` y de cada `call-tx-*`, respaldo `.bak-20261211`, reiniciar el unit.
   Comprobar: `/rec/state` trae `cpus`; con una grabación de 1 min, `encoder.speed` ≈ 1.
5. Opcional: `REC_AV_OFFSET_MS` en el env de la caja de salas tras medir la palmada (punto 7).
6. Si se quieren transmisores para 1080p: crearlos de ≥ 6 vCPU; los de 3 vCPU quedan para 720p (Indi, prueba).
7. Ensayo antes del próximo vivo: los «Verificar» de arriba, en especial 3 (primera publicación), 4 (pestañas),
   10 (cuadrícula) y el letrero por destino.

## Rollout 11-dic (hecho, ~22:30–22:45 CDMX del 10-dic, sin usuarios)

- **Pruebas** desde un worktree de `origin/main` en `9fcb1ca`: `rec-upload`, `rec-pipeline`, `rec-notices`,
  `run` (82/82) y `lang`, todas en verde.
- **Horneado** `fixter-call-svc` en A. La base `localhost/desktop-ghosty` ya no existe en A, así que el `docker build`
  normal falla; como `Dockerfile` y `livekit-start` no cambian desde el 13-nov, se horneó por capa encima de la imagen
  anterior (`localhost/fixter-call-svc:rollback-20261210-2234`, del 9-dic) copiando `server.mjs`, `room.html`,
  `panel.html`, `invite.html`, `plans.json` y `livekit-start` (`/root/templates/fixter-call-svc/Dockerfile.overlay`).
  Dentro de la imagen: `ensureSegmentAV` (server.mjs:1540) y `hpView` (room.html:458); md5 igual al repo
  (`server.mjs` bd3ffab9…, `room.html` e872a071…). ⚠️ Antes del próximo cambio de Dockerfile hay que reponer
  `desktop-ghosty` en A.
- **Replicado a B**: `fixter-call-svc.ext4` md5 41831c78… igual en A y B; el anterior de B quedó como
  `fixter-call-svc.ext4.bak-20261211`. La copia de A se borró (A no ofrece el template). Sin tocar `templates.yaml`
  ni reiniciar daemons.
- **Cajas vivas (B, dueño `fixter-calls`)**: `call-espera-prueba` (`sb_35536b99`, 8 vCPU) y `call-tx-1/2/3`
  (`sb_de4ee500`, `sb_0acb209d`, `sb_ebe386cc`, 3 vCPU). Las cuatro estaban dormidas y al despertarlas `/busy` dio libre
  (0 personas, sin grabar ni publicar). Respaldo `/opt/fixter-call-svc/{server.mjs,room.html}.bak-20261211`, archivos
  nuevos con md5 comprobado, `livekit-runtime` reiniciado, `/health` ok y `/rec/state` trae `cpus` (8 y 3).
- **Grabación de 1 min** en `call-espera-prueba`, sala `prueba-rollout-1211`, sin destinos en vivo (`liveTargets` vacío)
  y sin `hlsPrefix`: `encoder.speed` 0.66 → 0.86 → 0.90 (preset `veryfast`, `slow: true` al arranque, 0 % de cuadros
  duplicados); MP4 de 32 MB (`mxihz714-212ab3.mp4`) que se queda en la caja y se puede borrar desde el panel.
- **Falta para el ensayo**: los «Verificar» de arriba (3, 4, 10 y el letrero por destino), mirar `encoder.speed` con
  gente real (en la prueba con sala vacía no llegó a 1) y, si se quiere 1080p en transmisores, crearlos de ≥ 6 vCPU.

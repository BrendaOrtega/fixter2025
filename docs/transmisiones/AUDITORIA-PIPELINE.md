# Auditoría: cómo transmitimos y si depender de ffmpeg es correcto

8-dic-2026. Sólo lectura de `~/sandbox-host/templates/fixter-call-svc/server.mjs` (la caja real; `livekit-svc` es la
plantilla vieja y no trae el sobre firmado). Nada se midió ni se probó en la caja. Complementa a
`docs/club-rediseno/ARQUITECTURA-GRABACION.md` (12-nov), que ya compara contra la industria y mide el encode.

## Veredicto

- **ffmpeg es la pieza correcta y no hay que cambiarla.** Jitsi (Jibri) graba y transmite idéntico: Chrome sobre un
  framebuffer virtual + ffmpeg. LiveKit Egress hace lo mismo con GStreamer en el lugar de ffmpeg.
- **No dependemos «100 % de ffmpeg».** La cadena es Chromium (compone la sala) → Xvfb + PulseAudio (pantalla y audio
  virtuales) → ffmpeg (codifica una vez y reparte con `tee` a MP4, HLS y YouTube). Si cualquiera de las cuatro falla,
  se cae la transmisión.
- **El riesgo real es que nadie vigila a ffmpeg mientras corre.** Eso sí hay que arreglarlo antes de vender.

## Cómo funciona hoy (`recStart`)

1. El sitio crea el evento en YouTube y manda a la caja la URL de ingesta en un sobre firmado de un solo uso.
2. La caja abre un Chromium en `:0` a 1920×1080 con la misma página de la sala en modo grabador.
3. Espera 3.5 s fijos y lanza **un** ffmpeg: `x11grab` + `pulse` → `libx264 veryfast`, 4000k, 30 fps, GOP 60, AAC 160k.
4. Ese único encode sale por `tee` a tres lados: MP4 maestro, HLS 1080p y un FLV por destino RTMP.
5. Al parar: `q` + SIGINT a ffmpeg, se cierra el MP4, se generan 720p/480p y se sube el HLS a Tigris.

Bien resuelto y hay que conservarlo: un solo encode para todo (transmitir no cuesta CPU extra), las llaves de stream
nunca vienen del navegador, se revisa el disco antes de grabar, sincronía de audio y video con reloj común (arreglo del
3-dic), tope de minutos por plan y freno de la grabación huérfana.

## Hallazgos, del más grave al menor

| # | Hallazgo | Evidencia en el código | Qué pasa en un evento |
|---|---|---|---|
| 1 | **Nadie se entera si ffmpeg muere.** | `stdio: ["pipe", "ignore", "ignore"]` y el único `ff.on("exit")` está dentro de `recStop`. | Si ffmpeg truena a media transmisión, `rec` sigue puesto y la sala dice «EN VIVO» y «grabando» hasta que alguien pulsa detener. |
| 2 | **Un corte de red con YouTube mata ese destino el resto del evento.** | Cada rama RTMP va con `onfail=ignore` y sin reintento. | YouTube se queda sin señal y el anfitrión sigue viendo «YouTube» en el testigo. |
| 3 | **El testigo de destinos no mide salud.** | `rec.live = destinos.map(nombreDestino)` se fija al arrancar y no se actualiza. | El comentario del código dice que `rec.live` deja el fallo a la vista; no es así, es una lista estática. |
| 4 | **Una transmisión a la vez por caja.** | Un Xvfb, un sink de audio, `maxRecordings: 1`. | Dos clientes de la caja compartida a la misma hora: el segundo recibe error. Es el tope de venta más cercano. |
| 5 | **El compositor vive en la misma VM que la sala.** | Chromium y x264 comparten vCPU con el SFU. | Con la caja cargada, el encode le quita CPU a la llamada. Ya analizado el 12-nov (opción B2). |
| 6 | **No se puede agregar ni quitar un destino a media sesión.** | Los destinos son ramas del `tee`, fijas al lanzar ffmpeg. | Cuando llegue Facebook, olvidar encenderlo obliga a cortar y reiniciar. |
| 7 | **Bitrate sin techo.** | `-b:v 4000k` sin `-maxrate` ni `-bufsize`. | Picos en escenas con mucho movimiento; YouTube pide flujo parejo. Menor. |
| 8 | **Espera fija de 3.5 s a Chromium.** | `setTimeout(3500)` antes de capturar. | En una caja lenta el primer cuadro puede salir con la sala a medio pintar. Menor. |

## Qué arreglar antes de vender (todo dentro de ffmpeg, sin cambiar de arquitectura)

1. **Vigilar el proceso** (hallazgo 1): `ff.on("exit")` durante la grabación → marcar `lastAutoStop` con el motivo, soltar
   `rec` y avisar a la sala. Guardar la cola de `stderr` para saber por qué murió.
2. **Reconexión por destino** (hallazgo 2): envolver cada rama RTMP en el muxer `fifo` de ffmpeg
   (`attempt_recovery=1`, `recover_any_error=1`, `drop_pkts_on_overflow=1`, `restart_with_keyframe=1`). Un YouTube
   caído reintenta solo y no frena al MP4. **Sin probar aquí**: validar las opciones con la versión de ffmpeg de la caja.
3. **Salud real de cada destino** (hallazgo 3): leer `-progress` o el `stderr` de ffmpeg y publicar en `/rec/state` si
   cada destino está enviando; el testigo de la sala se pone rojo cuando no.
4. **Techo de bitrate** (hallazgo 7): `-maxrate` y `-bufsize` junto al `-b:v`.

El arnés `test/run.mjs` con `REC_TEST_SOURCE=1` ya corre el camino real del `tee` sin Chromium: ahí se prueban 1, 2 y 4.

## Qué no cambiar ahora

- **Migrar a LiveKit Egress**: su única ventaja concreta es agregar o quitar destinos sin cortar (hallazgo 6). Cuesta
  Redis, imagen nueva y rehacer marcas de hablantes, HLS y límites. Se reevalúa cuando haya dos destinos y clientes
  que lo pidan.
- **Separar la grabadora de la sala (B2)**: sigue siendo la dirección correcta para crecer (hallazgos 4 y 5), pero pide
  las tres mediciones en el fierro del doc del 12-nov. No bloquea a los primeros clientes.

## Sobre el plan de 720p

Con un solo encode, 720p a YouTube significa que **todo** sale en 720p (también el MP4). Para el plan chico es
aceptable y gasta menos CPU y disco. Cambios:

- El sobre firmado lleva `height: 720`; la caja agrega `scale=1280:720` al `-vf` que ya existe y baja a ~2500k.
- **Lo que sí es trabajo:** «sin reproductor HLS». La carpeta `hls/1080p` y el `RESOLUTION=1920x1080` del master están
  escritos a mano, y el sitio marca una grabación como lista cuando aparece el `master.m3u8`. Sin HLS hace falta un
  camino nuevo: subir el MP4 a Tigris y marcar «lista» por ese archivo, más la liga de descarga en el panel.
- Mandar 1080p a la grabación y 720p a YouTube pediría un segundo encode (más CPU); no vale la pena en el plan barato.

## En producción desde el 8-dic-2026

Commit `61f6c00` de sandbox-host, instalado en caliente en la caja de FixterGeek (`llamadas.fixtergeek.com`; respaldo
`/opt/fixter-call-svc/{server.mjs,room.html}.bak-20261208-en-vivo`) y horneado en la plantilla:

- **Vigilancia de ffmpeg**: si el codificador muere, la caja suelta la grabación, `lastStop.reason = "encoder_died"` y
  el anfitrión ve «La transmisión se cortó. Vuelve a dar clic en Grabar para reanudarla». El motivo (cola de stderr
  sin claves) sale sólo en `GET /limits` con token.
- **Reconexión por destino**: cada rama RTMP va en el muxer `fifo`; `/rec/state` trae `liveHealth` por destino y la
  sala marca «YouTube: sin señal, reintentando».
- **720p** (`height: 720` en el sobre firmado): `scale=1280:720`, 2500k, sin rama HLS. Al parar, la publicación
  contesta `skipped` y el MP4 se borra al empezar la siguiente grabación. El sitio no cambió: su fila queda
  «subiendo» 12 h y luego «fallida», pero ese plan no lista grabaciones.
- Techo de bitrate (`-maxrate`/`-bufsize`) también en 1080p.

Probado en la caja real, con Chromium y ffmpeg 5.1.9, hacia un receptor RTMP interno (nada salió de la caja): MP4 y
destino en 1280×720, destino tirado → `ok:false`, destino de vuelta → `ok:true` y volvió a recibir video; grabación
1080p normal; dos navegadores en una sala recibiendo video. Pruebas automáticas: `test/rec-pipeline.mjs` (33
comprobaciones, ffmpeg 9 y 5.1.9) y `test/rec-notices.mjs` (avisos a 375 y 1280 px).

Trampa del día: la copia local de sandbox-host iba 11 commits atrás y no traía el modo inglés de la sala (5-dic).
Antes de instalar en una caja, comparar el md5 de lo que corre con `origin/main`, no con el árbol local.

## Pendiente que sigue abierto

Falta ver los avisos con un corte real de YouTube y dentro de la página del club (sala embebida).

Ninguna transmisión de un cliente de pago se ha probado de punta a punta (ver `OFERTA.md`). Los hallazgos 1 a 3 son
justo los que esa prueba no detecta si todo sale bien: hay que provocarlos (matar ffmpeg, cortar la red al destino).

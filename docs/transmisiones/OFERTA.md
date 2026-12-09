# Oferta: transmite tu evento a YouTube (8-dic-2026)

## Oferta final (decidida con bliss el 8-dic)

- Marca y URL: FixterGeek, `fixtergeek.com/en-vivo`.
- **Cambio del 8-dic (tarde):** la oferta abre el home como hero y se venden cuatro planes, todos a YouTube:
  - **Por llamada $49** (pago único): 1080p, 4 participantes. Quien compra elige día y hora en su panel; la sala
    abre 60 min antes y cierra 3 h después. Se puede mover mientras no haya abierto.
  - **Solo $99/mes**: 720p, 6 participantes.
  - **Pro $249/mes** (antes $199; 9-dic-2026): 1080p, 10 participantes + 30 espectadores con liga, marca propia, grabación en el panel.
  - **Taller $599/mes** (antes $449): 1080p, 30 participantes + 70 espectadores, marca propia, grabación en el panel.
  - En $49 y $99 no hay liga de público, la sala sale con marca FixterGeek y la grabación queda sólo en el canal
    de YouTube del cliente. Desde el 8-dic la caja no publica en HLS lo grabado a 720p y borra ese MP4 al empezar la
    siguiente grabación. El pase de $49 (1080p) sí se sigue subiendo a Tigris; sólo no se lista.
  - Evento ($990) queda sin venta hasta tener más destinos. 4K pospuesto hasta validar el producto.
  - La puerta cuenta participantes y espectadores aparte con `canPublish` de la lista de la caja.
  - El 720p viaja firmado en el sobre (`height`) y la caja lo cumple desde el 8-dic (sandbox-host `61f6c00`,
    instalado en caliente en `llamadas.fixtergeek.com`). Detalle y pruebas en `AUDITORIA-PIPELINE.md`.
  - Referencia: StreamYard Essential $18.99 USD trae 2 destinos. Planes en `app/lib/live-plans.ts`.
- (Antes) Dos planes mensuales, los de `callBoxes` que ya transmiten a YouTube: **Taller $449 MXN** (30 en sala) y
  **Evento $990 MXN** (100 en sala, quiz en vivo). Los dos: 1080p, tu marca, grabación, sin marca de agua.
  Referencia: StreamYard Core $44.99 USD y Advanced $88.99 USD (captura de su página, 8-dic).
- Autoservicio: pagar con Stripe → se crea el espacio → nombre y color → conectar YouTube → abrir la sala.
- Facebook y ventas en vivo (catálogo de productos): «muy pronto», sin detalles.

### Construido (sin desplegar)

- Landing `app/routes/en-vivo.tsx`; panel `app/routes/en-vivo.empezar.tsx`; puerta de la sala
  `app/routes/en-vivo.sala.$slug.tsx`; servicio `app/.server/services/live-plan.server.ts`; planes en
  `app/lib/live-plans.ts`; campos `live*` en `Community`; webhook de Stripe con `type: "live-plan"`.
- El espacio es una `Community` fuera del directorio con slug `vivo-…`. Elige si YouTube sale pública u oculta.
- Liga de público (ve y chatea) y liga de ponente (`?k=`, habla y comparte pantalla). Las dos piden sesión.

### Amarrado el 8-dic (segunda pasada)

- Destinos fijos de la caja: revisados con `live.sh status`, vacíos (`count: 0`).
- Cupo por plan (30 / 100): se cuenta la sala en la puerta antes de firmar el ticket; el anfitrión entra siempre.
- Logo del cliente: lo sube en su panel (PNG o JPG, 1 MB) y se sirve desde `/en-vivo/logo/:slug`.
- Caja ocupada: si un cliente no puede salir porque la caja graba otra sala, llega correo a brenda@fixter.org.
- Grabaciones: se listan y se ven en `/en-vivo/empezar`; ya no se manda al panel de comunidad.
- Home: las cajas Taller y Evento mandan a `/en-vivo#precios`; Asesoría sigue por correo.
- Logo oficial de YouTube del kit de `brand.youtube` en `public/youtube-logo.png`, sin alterar.
- En local, levantar con `DISABLE_CRON=true` para no correr los procesos programados contra la base.

### En el home (8-dic, decisión de bliss)

- La oferta completa es la segunda sección de `fixtergeek.com` (`LiveHomeSection` en
  `app/components/live/LiveBlocks.tsx`): promesa, sala al aire y los dos planes con cobro directo.
- Reemplaza a la sección de cajas del home; la Caja Asesoría queda como una línea con correo.
- `/en-vivo` sigue viva: recibe el cobro, y tiene los tres pasos y las preguntas («Cómo funciona»).

### Falta antes de anunciar

1. Prueba de punta a punta con bliss: comprar el pase de $49 y un plan mensual (Stripe con llaves reales), conectar
   un canal y 5 min al aire en «oculta». Ningún cobro ni transmisión a YouTube de un cliente se ha probado.
2. La caja compartida transmite una sala a la vez; con el primer cliente, su propia caja.
3. Toma real de la sala para el hero (hoy es una sala armada en HTML) e imagen OG 1200×630 propia.
4. Leer las reglas escritas del kit en `brand.youtube/youtube-logo` (la página no se dejó leer como texto).

---

# Historial: cómo se llegó a la oferta

Producto simplificado: en vez de vender toda la comunidad, se vende **«transmite tu webinar o evento a tu
canal de YouTube, con tu marca, desde el navegador»**. Facebook entra cuando Meta apruebe el App Review.

## Contra quién se compara

Precios en USD al mes, pago mensual. Salen de sitios de terceros (oct–nov 2026), **no de la página oficial
de cada uno: confirmarlos antes de citarlos en la landing**.

| | Gratis | Entrada | Medio | Alto |
|---|---|---|---|---|
| **StreamYard** | con su marca de agua | Essential ~$19 | Core ~$45 | Advanced ~$89 · Business ~$299 |
| **Restream** | con su marca | Standard $19 (3 canales) | Professional $49 (1080p, 5 canales) | Business $239 |

- Los dos venden **estudio en el navegador + multidestino**. Su escalera cobra por: quitar la marca de agua,
  1080p, más destinos, más invitados en pantalla y horas de grabación.
- A quien copiarle: **StreamYard**. Su promesa es la misma que la nuestra («en vivo desde el navegador, sin
  instalar nada») y su página de precios se entiende en 10 segundos. Restream se vende por multidestino, que
  hoy no tenemos (un solo destino listo).
- Lo que ninguno de los dos da: precio en pesos con factura, soporte en español, alguien que te lo deje
  montado y probado, y **público dentro de la sala** (hasta 100 personas con chat, mesas y quiz), además del
  que mira en YouTube.

## Qué tenemos de verdad hoy (verificado en el código y docs)

- Sala en el navegador, 1080p30 a 4 Mbps, cámara + pantalla compartida.
- YouTube por OAuth al canal del cliente: título, descripción, pública / no listada / privada, programada.
- Marca en la sala: colores y logo (`callSkin` de la comunidad). No hay editor: se configura a mano.
- Grabación que queda lista para ver después (HLS 1080/720/480).
- Quiz en vivo, mesas con voz, roles (anfitrión, orador, espectador).
- Sala en español o inglés.

## Propuesta de oferta

Recomendación: **vender por evento con fecha reservada**, no suscripción de autoservicio todavía. Razón: hoy
la caja graba una sola sala a la vez, así que el producto real es «tu fecha apartada».

| Plan | Precio (MXN) | Incluye |
|---|---|---|
| **Un evento** | $690 por evento | 1 transmisión de hasta 2 h a tu canal de YouTube, 1080p, tu logo y colores, hasta 30 personas en la sala, grabación |
| **Mensual** | $990 al mes | 4 eventos al mes, hasta 100 personas en la sala, quiz en vivo, grabación |
| **Te lo montamos** | $2,900 por evento | Todo lo anterior + lo conectamos a tu canal, prueba un día antes y una persona nuestra cuidando el vivo |

- Referencia: StreamYard Core y Restream Professional rondan los $45–49 USD al mes; el Mensual queda cerca
  y por encima de sus planes de entrada porque incluye sala con público y quiz.
- «Te lo montamos» es el plan con margen y el que los gringos no ofrecen. Además cubre nuestras fallas
  conocidas con una prueba previa, que ya es regla de la casa.
- Sin plan gratis: cada vivo ocupa la caja completa.
- Los montos son propuesta; falta el **costo real por caja y por hora** (pendiente en
  `docs/comunidad/comunidades-de-pago-independizar.md`) para confirmar margen.

## Lo que hay que resolver antes de cobrar

1. **Verificación de Google del alcance `youtube`.** Hoy el cliente ve «app no verificada» al conectar su
   canal y Google limita a 100 usuarios. Sin esto no hay autoservicio; con «Te lo montamos» se puede arrancar.
2. **Caja compartida**: sala principal `fx-<día>` sin slug, una grabación a la vez y la llave de Facebook de
   FixterGeek en el env. A un cliente de pago le toca su propia caja (ya propuesto el 12-nov).
3. **Fallas del 1-dic** (`docs/club-rediseno/en-vivo-taller-1dic.md`): franja café abajo del cuadro y la
   cámara que dejó de grabarse. Confirmar que el 3-dic salió limpio.
4. **Editor de marca**: hoy el logo y los colores los ponemos nosotros.
5. Cobro: Stripe por evento (pago único) y mensual.

## Notas para la landing

- Logo de YouTube: el oficial, sin recolorear ni deformar, más chico que nuestra marca, con su espacio libre;
  texto «Transmite a YouTube». No sugerir alianza ni patrocinio. Bajar el kit de `youtube.com/howyoutubeworks`
  (brand resources) y leer sus reglas antes de maquetar.
- Facebook se anuncia como «muy pronto», sin detalles.
- Promesa candidata: «Tu webinar en vivo en tu canal de YouTube, con tu marca, sin instalar nada».

## Referencia de landing: restream.io/home-next (vista el 8-dic-2026)

Una sola pantalla y pie de página. Nada más:

- Titular: «One live stream. 30+ destinations.»
- Bajada: «Multistream & reach your audience, wherever they are.»
- Dos botones: «Sign up for free» y «Continue with Google».
- Menú: Products, About, Customers, Pricing. Los precios viven en otra página.

Los «30+ destinos» (de `restream.io/integrations`, que lista unos 29 más RTMP propio): YouTube, Facebook,
Twitch, LinkedIn, X, TikTok, Instagram, Kick, Rumble, Telegram, Vimeo, Steam, Slack, Substack, Patreon,
Amazon Live, Dailymotion, Mixcloud, y una cola de plataformas de nicho o asiáticas (Bilibili, Douyu, Huya,
Naver TV, KakaoTV, SOOP, Nimo TV, FC2 Live, Picarto, Vaughn Live, Breakers.TV). Varios con asterisco:
Páginas y Grupos de Facebook piden plan de pago, X pide Premium, TikTok pide aprobación.

La nuestra, igual de corta: un titular con un solo destino dicho con todas sus letras, una bajada, un
botón y el logo de YouTube. Candidato: «Tu evento en vivo, en tu canal de YouTube.» + «Con tu marca y
desde el navegador.» + botón «Aparta tu fecha».

## Referencia de landing: StreamYard (captura de bliss del 8-dic)

- Fondo a pantalla completa: video de una persona real a cuadro, con micrófono, oscurecido para leer encima.
- Titular: «The easiest way to live stream and record». Promete facilidad, no funciones.
- Una frase que dice qué es: estudio profesional en tu navegador; graba o transmite a Facebook, YouTube y más.
- Un solo botón.

Lo que se toma: la persona real al aire como prueba (la sala nuestra, con marca de cliente, tomada de una
transmisión real del club), la promesa de facilidad y la frase que explica qué es. De Restream, lo corto y
el destino dicho en el titular.

Hero propuesto:
- Fondo: toma real de la sala al aire (bliss o Brenda a cuadro), con el indicador «EN VIVO».
- Titular: «La forma más fácil de transmitir tu evento a YouTube».
- Frase: «Una sala en tu navegador, con tu logo y tus colores. Invitas a tu público, das clic en En vivo y
  sale en tu canal.»
- Botón: «Aparta tu fecha». Logo de YouTube oficial junto a la frase.
- Abajo: pastillas de casos de uso.

## Casos de uso (del menú de Restream, captura de bliss del 8-dic)

Restream lista: lanzamientos de producto, webinars, Q&A/AMA, town halls, deportes, noticias, entrevistas,
estrenos de música; y por industria: gaming, live shopping, fitness, podcasts.

Los nuestros, en orden de fuerza (lo que la sala ya resuelve hoy):

1. **Webinars y talleres** — pantalla compartida, quiz en vivo, grabación para después. Es lo que ya hacemos.
2. **Lanzamientos de producto** — la sala con tu logo y colores; el público pregunta por chat.
3. **Preguntas y respuestas** — subes a un asistente a hablar con el rol de orador.
4. **Juntas generales de empresa** — YouTube en «No listada» o «Privada»; hasta 100 personas en la sala.
5. **Entrevistas y podcasts** — dos o tres personas a cuadro, grabación lista al terminar.

Fuera: gaming, deportes, música y live shopping (piden baja latencia, audio estéreo o catálogo de productos).

En la landing van como una fila de 4–5 pastillas bajo el titular, no como menú. Página propia por caso sólo
si después se quiere tráfico de búsqueda («cómo transmitir un webinar a YouTube»).

## Decisiones de bliss

1. ¿Por evento + mensual + montado, o suscripción tipo StreamYard desde el día uno?
2. Montos.
3. Marca y URL: ¿`fixtergeek.com/en-vivo`, o producto de Ghosty Studio / EasyBits?

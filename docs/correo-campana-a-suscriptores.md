# Correo de campaña a los suscriptores (plantilla)

Correo suelto de FixterGeek a la lista. El ejemplo vivo es el del webinar Ghosty Anti-Factory:
`scripts/send-anti-factory-webinar-hoy.mts` (preparado el 17-nov-2026 para mandarse el 18-nov a las 11 am).
Para otro correo, se copia ese archivo y se cambian las constantes y el cuerpo.

> **⚠️ Pendiente (anotado 1-dic-2026, pedido por bliss): baja automática en los correos de campaña.**
> Hoy «Cancelar suscripción» es un `mailto:brenda@fixter.org` y alguien tiene que sacar a la persona a mano.
> Los correos tampoco llevan `List-Unsubscribe`, así que Gmail no muestra su botón de baja. La baja automática
> (`/s/baja`, token firmado) sólo cubre secuencias. Falta:
> 1. Una liga de baja firmada por correo para campañas, que meta la dirección a `EmailBlacklist` con
>    `reason: "unsubscribe"`. Todos los scripts de campaña ya excluyen esa lista.
> 2. Los encabezados `List-Unsubscribe` y `List-Unsubscribe-Post` (un clic) en `sendCampaignEmail`.
>
> Caso que lo motivó: el correo «Hoy 7 pm» del taller Anti-Factory salió a 107 personas el 1-dic con el mailto.
> Mientras no esté, una baja que llegue a Brenda se agrega a mano a `EmailBlacklist`.

## A quién le llega

Sólo al modelo `Subscriber`: la lista de correos. No entran los `User` que nunca se suscribieron.
Para mandarle también a los usuarios y a los miembros del club, el patrón es `scripts/send-club-presentacion.ts`.

Se quitan siempre:

| Filtro | De dónde sale |
|---|---|
| Lista negra | `db.emailBlacklist` |
| Se dio de baja | `sequenceEnrollment.pausedReason = "unsubscribe"` |
| Cuenta propia | `OWN` (fixtergeek@gmail.com, blissitos@gmail.com, contacto@ y brenda@fixter.org) y `fixtergeek+…` |
| Alta automatizada o desechable | `checkSignupEmail()` de `app/.server/anti-bot` |

Los correos repetidos (mayúsculas o espacios) se cuentan una vez.

Conteo del 17-nov-2026: 73 en la base y 68 a enviar (57 confirmados). Los 5 descartados eran cuentas propias.
El dry-run separa los confirmados; si se quiere mandar sólo a ellos, se filtra `recipients` por `confirmed`.

## Cómo se corre

```bash
npx tsx --env-file=.env scripts/send-anti-factory-webinar-hoy.mts                      # dry-run: cuántos y por qué se descartan
npx tsx --env-file=.env scripts/send-anti-factory-webinar-hoy.mts --preview out.html   # sólo el HTML, para revisarlo
npx tsx --env-file=.env scripts/send-anti-factory-webinar-hoy.mts --prueba --send      # una copia a fixtergeek@gmail.com
npx tsx --env-file=.env scripts/send-anti-factory-webinar-hoy.mts --send               # a toda la lista
```

`--send` sólo con el ok de bliss. Primero se ve el `--preview` y, si hay dudas, la `--prueba`.

## Lo que mide

`startCampaign()` crea una fila `Newsletter`. Cada envío pasa por `sendCampaignEmail()` con el
configuration set de rastreo y `withUtm(html, CAMPAIGN)`. Al final, `campaignStats()` imprime enviados,
aperturas y clics. Todo vive en `app/.server/email-campaign.server.ts`.

`CAMPAIGN` va con fecha (`anti-factory-webinar-hoy-2026-11-18`): con ese nombre se ven sus visitas en las
estadísticas de UTM. La prueba crea su propia campaña (`…-prueba`) para no ensuciar los números.

## Anatomía del correo

- **Remitente:** `Héctorbliss de FixterGeek <noreply@fixtergeek.com>`. Es un dominio verificado en SES;
  mandar como `@gmail.com` rompe DMARC.
- **Cascarón:** `wrapEmailHtml(inner, { preheader, promoFooter: false })` de `app/utils/emailShell`.
  El `{{unsubscribe}}` se cambia por un `mailto:` a brenda@fixter.org.
- **Saludo:** «Hola, {primer nombre}:», o «Hola:» si no hay nombre. Usa `firstName` y si no hay, `name`,
  siempre con `escapeHtml`.
- **Apertura:** una pregunta directa sobre la situación de quien lee («¿Ya viste que todo el mundo está
  armando una fábrica de agentes de IA?»).
- **Imagen:** PNG o JPG con URL pública y estable, a 560 px de ancho y con `border-radius:12px`. Gmail no
  muestra SVG. Para una imagen nueva se usa `scripts/upload-email-asset.ts` (bucket público de Tigris) o
  `public/` del sitio ya desplegado.
- **Recuadro del evento:** borde menta `#85DDCB` y una etiqueta en mayúsculas `#3F8F7F` con día, hora y
  precio («HOY · 7:00 PM (CDMX) · GRATIS»). Debajo va el título y una lista de lo que se lleva quien asiste.
- **Botón:** `emailButton(texto, url)` con un verbo. Lleva a donde ocurre la acción. En el webinar es la sala
  del club (`/comunidad/club-de-agentes`), donde entra gratis cualquiera con sesión iniciada. No va a la
  landing ni a los slides de `ghosty.studio/anti-factory/`: ese error se corrigió el 17-nov.
- **Nota bajo el botón:** cómo se entra, por ejemplo «inicia sesión en FixterGeek y el botón “Entrar a la
  llamada” se enciende 15 minutos antes».
- **Siguiente paso de paga:** un renglón al final (el taller del 1 y 3 de diciembre en
  `fixtergeek.com/anti-factory`).
- **Firma:** «Abrazo. @blissito».
- **Copy:** las reglas del `CLAUDE.md`, sin voseo, sin «no es X, es Y» y sin remates del tipo «eso es todo».
  Cada frase se entiende sola.

## Antes de `--send`

1. El `--preview` abierto en el navegador: links, imagen y nombre.
2. Cada link apunta a donde debe (`grep -o 'href="[^"]*"' out.html`).
3. El dry-run da el número esperado de destinatarios.
4. La fecha del asunto («Hoy 7 pm…») coincide con el día del envío.

# FixterGeek

**Respuestas siempre cortas y simples en este repo**: lo que se hizo, dónde está, qué falta. Sin secciones largas ni desarrollo que no se pidió.

React Router v7 (NUNCA Remix ni imports de remix) sobre Vite, MongoDB con Prisma, Tailwind CSS, Stripe, Amazon SES, Motion (motion/react), deploy en Fly.io con Docker (HOST=0.0.0.0, PORT=3000). **PROHIBIDO ejecutar `prisma db push --force-reset`, `prisma migrate reset`, `db.dropDatabase()` o `db.collection.drop()`; ante conflictos de Prisma, investigar y preguntar, NUNCA usar `--force-reset` ni `--accept-data-loss`.** Rutas en `app/routes.ts`, utilidades backend en archivos `.server.tsx`, preferir componentes existentes sobre crear nuevos. Posts del blog: **ser creativo y versátil con la estructura — NO forzar el molde Problema/Solución/Resultado/Conclusión.** Elegir la forma que mejor sirva al contenido: ensayo, hook + mecanismo + ejemplos + cierre, narrativa cronológica, dialogada, lista comentada, manifiesto, etc. El molde caso-de-estudio queda disponible solo cuando el post realmente narra "tuvimos X problema y así lo resolvimos"; en posts conceptuales, explicativos, de opinión o guías prácticas, ese molde se siente artificial y debilita el texto. Reglas que SÍ se mantienen siempre: storytelling con arco narrativo, NO listas de tips secas, NUNCA inventar anécdotas/amigos ficticios/aventuras falsas (si no hay historia real, usar el tema mismo como narrativa), incluir datos duros y cifras cuando existan, citas textuales destacadas si hay protagonistas, separar secciones visualmente, 4 imágenes o más en posts nuevos, NUNCA usar clichés retóricos de fórmula "X fue el detonante, Y fue el mecanismo", "no es X, es Y", "X no cambió A, cambió B" ni ninguna variante de estructura simétrica de contraste — si el contraste existe en los hechos, dejarlo respirar sin subrayarlo con muletillas. **PROHIBIDAS también las muletillas que anuncian lo que sigue en vez de decirlo**: "y aquí está lo que sorprende", "y aquí está lo incómodo", "ahora la parte incómoda", "y aquí viene lo bueno", "lo interesante es esto" y cualquier variante de "y aquí está X". El dato se suelta directo; si de verdad sorprende, no necesita que le pongan letrero. **PROHIBIDA la anáfora de negación** — el remate en cadena tipo "Nadie investigó esas cuentas. Nadie redactó esos correos.", "Sin X. Sin Y.", "Ningún A, ningún B" — es muletilla de texto generado y describe el hueco en vez del hecho. Decir quién hizo qué, en positivo y con sujeto: "El agente ya investigó la cuenta y mandó el correo." **PROHIBIDO también el remate deíctico que resume lo ya dicho**: "Eso es el trabajo", "Eso es un GTM Engineer", "Eso es todo", "A eso se dedica", "Ese es el puesto" y cualquier "eso/ese es X" al cerrar una sección. Si las escenas ya se explicaron solas, el remate sobra; y si hace falta cerrar, el cierre aporta información nueva, no una etiqueta a lo anterior. Aplica igual en posts, correos, guiones de video y encabezados. Tono: español mexicano profesional e internacional (NUNCA voseo argentino — nada de "tenés", "querés", "dejá", "pensalo"; usar "tienes", "quieres", "deja", "piénsalo"), directo y cercano sin ser informal en exceso, puede usar "tú" o formas impersonales. Firma oficial "Abrazo. Blissmo. 🤓" (solo para Héctorbliss), incluir CTA al canal de YouTube en transiciones naturales. Libros: leer prólogo primero, ejemplos en español. AI SDK v6: usar `DefaultChatTransport`, `sendMessage({ text })`, `message.parts`, `status` (no `isLoading`). Contacto: brenda@fixter.org.

## Shorts (verticales de webinars y cursos)

**Código en inglés, comentarios en español** — como en todo el proyecto. Los identificadores en
español están prohibidos, incluidos los de scripts de video.

**Estructura fija**: intro (4 s) → clip con subtítulos → outro (6 s), 1080×1920, y cama musical de
fondo agachada bajo la voz. Nunca cortes secos ni crossfades: el fundido es la salida fácil y se
siente prestado de cualquier otro video. La transición sale del lenguaje de la pieza — en estos
shorts, la malla del fondo se cierra en cascada diagonal, tapa el corte y se abre del otro lado.
El sonido dura lo que dura el movimiento: riser mientras cierra, golpe grave en el impacto; un
whoosh corto contra un barrido de un segundo se siente adelantado.

**Nunca un fotograma negro ni vacío, en ningún punto del video** — ni de portada ni dentro de una
transición. Si aparece uno es un bug de composición, no una decisión estética; el montaje debe
verificarlo con `blackdetect` y fallar si lo encuentra. Ojo con los overlays: un render sin canal
alfa pinta negro donde debería ser transparente (usar MOV ProRes 4444, no WebM).

**El fotograma 0 en particular nunca va vacío.** Las tarjetas abren completas y lo que se anima es
movimiento sobre lo que ya está, no aparición desde la nada. Ese cuadro es la miniatura. Verificar
siempre en el **archivo entregado** (`ffprobe stream=start_time` debe dar 0 y el frame 0 debe traer
la tarjeta), no en los snapshots del renderizador.

**Subtítulos literales.** Palabra por palabra lo que se dijo, con las marcas del transcript.
Parafrasear distrae: el ojo lee una cosa y el oído escucha otra. Lo único que se corrige son los
errores de oído de whisper ("la gente" → "el agente", "actitud" → "latitud", "Ibal" → "eval").

**El copy dice qué es y qué hacer.** Un título no es un CTA. La intro explica de dónde salió el
fragmento y dónde está lo completo; el outro lleva fecha, tema, verbo ("Regístrate en"), URL y logo.

**Vocabulario técnico correcto en pantalla**, aunque en vivo se diga coloquial: en las tarjetas van
**sandboxes**, no "cajas".

**Nunca fondo negro plano**: patrón animado con la paleta de la casa (morado `#7c3aed`,
ámbar `#fbbf24`, fondo `#0b0b0f`), en bucle que cierre sin salto.

**La música sale de Openverse** (el buscador de Creative Commons, catálogo de Jamendo; API pública
sin key). Mixkit se agotó — sus cinco pistas ya se usaron y repetir está prohibido. Flujo completo,
scripts y reglas en **`scripts/bgm/README.md`**; leerlo antes de elegir cama musical:

```sh
node scripts/bgm/fetch-bgm.mjs "upbeat energetic techno" /tmp/bgm --n 30
node scripts/bgm/medir-bgm.mjs /tmp/bgm
```

**Ahora hay que dar crédito**: lo aprovechable de Jamendo es CC BY, así que el artista y la
licencia van en la descripción del short (`creditos.json` los deja listos). El script filtra solo
pistas **instrumentales** — una canción cantada compite con la narración y el medidor no la
distingue, porque mide energía y no voz. **Pistas nuevas cada
video**, nunca reciclar la del anterior, y el mp3 no va al repo público. Se eligen midiendo, no de
oído: BPM (autocorrelación sobre el flujo de onsets), RMS y punch; se busca movida —BPM alto y
punch alto— con RMS moderado (~0.12) para que quepa debajo de la voz. Luego se normaliza a −20 LUFS
y se mete con `sidechaincompress` para que se agache al hablar. Precedente de documentación en
`videos/hooks-deterministas/assets/BGM.md`.

Herramientas: HyperFrames para las tarjetas (SVG animado o imágenes generadas con IA, permitidas desde el 20-oct-2026; Ghosty y los logos oficiales nunca se repintan), ffmpeg
para el montaje. Ver `docs/webinar-sistemas-agenticos/SHORTS.md`.

**Biblioteca de animaciones (desde el 14 sep 2026): revisarla ANTES de escribir un efecto a mano.**
Vive en `videos/_shared/recipes/motion-anything/` (Apache-2.0, créditos en su `ATTRIBUTION.md`,
leer su `README.md`): 85 recetas `web/` (texto cinético: `kinetic-headline`, `text-scramble`,
`decrypted-text`, `falling-text`, `count-up`, `glitch-text`; entradas: `bounce-cards`,
`stagger-list`; fondos: `dot-grid`, `pixel-transition`), 20 `slides/` para tarjetas
(`fx-word-cascade`, `fx-letter-explode`, `fx-confetti`, `fx-shockwave`) y 94 clases `css/`
tipo animate.css. Cada receta trae `SKILL.md` con cuándo usarla, `preview.html` y el archivo que
se copia. Estrenada en `easybits/docs/mockups/motion-ui/mobile-agent.html` (kinetic-headline +
text-scramble + confetti). Reglas: lo que anima con CSS/WAAPI es seek-safe y entra directo a
HyperFrames; lo que corre con `requestAnimationFrame` o WebGL con reloj propio (shaders, canvas)
no es determinista frame a frame — sólo en grabaciones de pantalla en tiempo real, o exponerle
`seek(t)`. Y siguen mandando las reglas de la casa: paleta por marca, caricatura plana sin
gradientes ni glow en FixterGeek, bucles finitos, SFX en cada animación (catálogo CC0 en
`docs/shorts-taller/sfx/`, montado con ffmpeg fuera del render).

**Traspaso de un video a otro agente (desde el 7 oct 2026)**: formato `handoff/v1` en
`videos/_shared/handoff/` (README + plantilla). Un `HANDOFF.yaml` en la carpeta del video + `AGENTS.md`/`CLAUDE.md`
que mandan leerlo; se entrega en zip. Ejemplo: `videos/ghosty-identidad/HANDOFF.yaml`.

**motion-lab (desde el 17 sep 2026; 30 recetas desde el 28 oct; fuente de verdad: `~/ghosty-reel/skills/motion-lab/`)**: `videos/_shared/recipes/motion-lab/` — mecánicas medidas
cuadro a cuadro al replicar un video real (ventana retro con typewriter, lista inclinada,
cortinilla que muestrea la escena, partículas que colapsan a una letra, malla de barril, cubos
isométricos, barras/tabla/scatter, árbol de nodos, reloj de arena, rayos con contador, karaoke por
palabra, cajas apiladas, dither). Cada una es una composición HyperFrames + GSAP con un bloque
`PARAMS`, determinista y en las dos paletas; su `README.md` lista las trampas del renderizador
(`data-duration` estático, `tl.set` en vez de `gsap.set`, typewriter por `display`). Galería con
previews: <https://blissito.github.io/ghosty-reel/motion-lab/>. El laboratorio de origen está en
`videos/replica-typesafe/README.md`.

**HyperFrames 0.8.212 (28-oct-2026)**: demos y veredictos de lo nuevo en `videos/hyperframes-0812/README.md`
(`beats`/`audio --band` para medir música, echo-smear, filmed-screen, ProRes 4444, `check --range`). Con ffmpeg 9 el
`alimiter` va siempre con `:level=disabled` o sube la ganancia solo.

### Shorts 3D de Ghosty (cuartito low-poly, aprobados 27-oct-2026)
Receta, look aprobado (sin contorno ni toon, ojos planos) y pipeline Blender → three.js → render → mezcla:
`videos/_shared/ghosty-3d/RECETA-SHORTS-3D.md`. Para uno nuevo, copiar `videos/ghosty-3d-inicia-sesion/`.

## Blog — Sistema de posts

**Tres formatos**: `markdown` (default), `html` (full HTML), `tiptap` (JSON AST). El campo `contentFormat` en el modelo `Post` determina el renderizado.

### Crear un post

Los posts se guardan en MongoDB (modelo `Post` en Prisma), NO como archivos markdown. Para crear un post programáticamente:

```typescript
// Via Prisma directamente (en .server.tsx o script)
import { db } from "~/utils/db.server";

await db.post.create({
  data: {
    title: "Título del post",
    slug: "slug-del-post",
    body: "contenido markdown o HTML completo",
    contentFormat: "markdown", // o "html"
    authorName: "Héctorbliss",
    authorAt: "@hectorbliss",
    photoUrl: "https://i.imgur.com/TaDTihr.png",
    authorAtLink: "https://www.hectorbliss.com",
    mainTag: "ai",
    tags: ["ai", "claude", "agentes"],
    metaImage: "/url-imagen-og.png", // 1200x630
    published: true,
  },
});
```

**Via API**: `POST /api/blog.save-post` con JSON body (usa el blog editor en `/admin/blog-editor/new`).

**Desde la terminal, con fecha de salida** (1-ene-2027): `npm run blog` muestra los comandos (`ls`, `add`, `at`, `cancel`, `now`, `rm`). Escribe en producción. Las fechas son hora de México y el post sale solo, con hasta 5 min de margen (`publishAt` + cron `publish_due_posts`). El editor web todavía no programa: ahí, guardar publica de inmediato.

**Autores válidos**: bliss (@hectorbliss), brendi (@brendago), david (@DeividZavala).

**Tags disponibles**: react, typescript, javascript, css, tailwind, node, prisma, nextjs, remix, vite, ai, claude, openai, agentes, tutorial, opinion, carrera.

### Formato HTML

Posts con `contentFormat: "html"` se renderizan con `dangerouslySetInnerHTML` directo — sin Streamdown, sin markdown processing. El HTML debe ser **auto-contenido con estilos inline o Tailwind** porque no hereda estilos del layout de markdown. Incluir estructura completa: navegación, tipografía, spacing, responsive.

### Formato Markdown

Posts con `contentFormat: "markdown"` se renderizan con **Streamdown** + Shiki (tema dracula). Incluyen automáticamente: barra de progreso, modo lectura, botón de audio, botones de compartir, tabla de contenidos, info del autor.

### Lecciones de posts anteriores

- **NO repetir el título como h1 en el cuerpo** — Streamdown ya renderiza el título. El primer `# Título` en el body se ve duplicado. Arrancar directo con contenido.
- **Imágenes con Pexels**: la API key está en `.env` (`PEXELS_API_KEY`). El endpoint `/v1/search` está roto (401), pero `/v1/photos/:id` sí funciona. Buscar fotos por ID o usar IDs conocidos (546819, 1181244, 577585). Como fallback, `placehold.co` genera placeholders con colores.
- **EasyBits image_generate falló** por créditos agotados en fal.ai. `create_or_edit_image` (OpenAI) y `edit_image` (Gemini) también fallaron con error de decodificación. Si toca generar imágenes para un post, verificar créditos primero con `get_usage_stats`.
- **Subir imágenes propias**: `upload_file` con `access: public` → PUT al `putUrl` con curl → usar `file.url` en el cuerpo. La URL pública tiene el formato `https://easybits-public.fly.storage.tigris.dev/{ownerId}/{storageKey}`.
- **GhostyCode**: instalación vía `npm install -g ghostycode`, comando `ghosty`, config en `~/.ghosty/config.toml`. README en [github.com/blissito/ghostycode](https://github.com/blissito/ghostycode).

### Archivos clave

| Archivo | Propósito |
|---------|-----------|
| `app/routes/post.tsx` | Renderizado (3 paths: html, markdown, tiptap) |
| `app/routes/admin/blog-editor.tsx` | Editor moderno (markdown/html) |
| `app/routes/api/blog.save-post.ts` | API de guardado |
| `app/components/blog/MetadataPanel.tsx` | Panel de metadatos |
| `prisma/schema.prisma` (modelo Post) | Esquema de datos |

## MentorIA — Voice Coaching Architecture

**Ruta**: `/coach` — Coach de programación + entrevistas con Formmy STS (speech-to-speech).

**Modelos de datos**: `LearnerProfile` (programación, 5 dims), `InterviewProfile` (entrevistas, 5 dims STAR), `SessionCredit` (paquetes de sesiones), `CoachingSession` (con campo `mode`: programming | interview).

**Créditos**: Anónimos: 2 sesiones gratis por día (sin login, sin registro). Autenticados: 1 sesión gratis, luego paquetes Stripe MXN (5/$149, 15/$399, 50/$999). Se consume al terminar sesión >5 min. **Fase beta**: MentorIA es gratuito y anónimo para beta testers — el límite diario existe para controlar abuso, no para monetizar aún.

**Principios de diseño de prompts para voice coaching** (aplicar siempre que se editen prompts de MentorIA):
1. **Primer turno específico, no genérico** — "¿Qué construiste que te dio problemas?" > "¿En qué te ayudo?". El 40% de usuarios abandonan en los primeros 2 min si el agent no engancha con algo concreto.
2. **Instrucciones de comportamiento temporal, no de personalidad** — No decir "sé socrático". Decir "haz 1 pregunta, no agregues explicación después, espera". Los modelos STS procesan en chunks; instrucciones cortas y de acción funcionan mejor que descripciones de personalidad.
3. **El silencio es coaching** — Después de una pregunta difícil, el prompt debe indicar explícitamente NO llenar el silencio. El "generation effect" (cognitive science) dice que la gente retiene mejor lo que genera con esfuerzo. Un coach que explica todo está saboteando el aprendizaje.
4. **Respuestas cortas por default** — Máximo 3 oraciones fuera de debriefs. En voz, una respuesta de 2 párrafos se siente como un monólogo de 45 segundos. 1 observación + 1 pregunta es el formato ideal.
5. **70/30 rule** — 70% challenge, 30% encouragement. Más aliento que eso baja los outcomes reales aunque suba la satisfacción percibida.

## URGENTE — Libro corto: A2A v1.0

**Hueco editorial verificado el 18 ago 2026: no existe ningún libro sobre el protocolo A2A**
(Agent2Agent, Linux Foundation). Ni de v0.3 ni de v1.0. Se revisó O'Reilly, Manning/MEAP, Packt,
Apress, Amazon y Leanpub. Lo más cercano son libros de agentes con un capítulo dedicado, escritos
antes del release de v1.0.

**Por qué es urgente y no sólo interesante:**

1. **La literatura existente enseña la versión equivocada.** La v1.0 (abril 2026) rompió con
   v0.3. El curso de DeepLearning.AI —hecho con Google Cloud e IBM, enero 2026— es anterior al
   release, igual que casi todos los codelabs de Google y todo lo de Udemy. Quien estudie hoy por
   esos materiales aprende un dialecto muerto.
2. **El tema no es de nicho.** Linux Foundation reportó en abril 150+ organizaciones y un TSC con
   AWS, Cisco, Google, IBM, Microsoft, Salesforce, SAP y ServiceNow.
3. **La ventana se cierra sola.** El ciclo de un libro técnico es de 12 a 18 meses. Cuando
   O'Reilly o Manning publiquen el suyo, la oportunidad se acabó.

**El ángulo que nadie más tiene.** No es "qué dice la spec" —eso está en la doc oficial y es
gratis— sino **qué pasa cuando la implementas de verdad**: el mapeo de un dialecto propio al cable
A2A, las dos contradicciones internas de la spec (`securityRequirements` vs `security`;
`SubscribeToTask` como GET vs POST), qué NO tiene equivalente en el protocolo (consumo/facturación,
inyección en un turno vivo) y cómo se resuelve sin inventar campos, y por qué el AgentCard puede
vivir en otro origen que el endpoint. Todo eso sale de la implementación real en sandbox-host,
hecha contra el `a2a.proto` normativo del tag v1.0.1.

**Qué cambia respecto a los diferenciadores 0.3 → 1.0** (para no escribir lo obsoleto):
métodos PascalCase (`SendMessage`, no `message/send`), AgentCard sin `url` en la raíz sino
`supportedInterfaces[]`, sin discriminador `kind`, Part aplanado a un oneof `{text|raw|url|data}`,
TaskState en SCREAMING_SNAKE, eventos de stream sin `final`, ruta `/.well-known/agent-card.json`.

- Referencia técnica ya publicada (esqueleto del libro): https://claude.ai/code/artifact/a413ce56-a063-4849-bf6d-fb217c98d75b
- Implementación de referencia: `~/sandbox-host/templates/claude-worker/src/a2a/`
- Fuente normativa: `github.com/a2aproject/A2A`, tag `v1.0.1`, `specification/a2a.proto`
- Recordatorio de estilo del proyecto: leer el prólogo primero, ejemplos en español.

## ⏰ Explorar el martes 6-oct-2026: OpenEdit de VEED

Es un agente de edición de video que se instala como skill en Claude Code, Codex o Gemini CLI: se le
describe la edición en palabras y él transcribe, arma cada capa en HTML/CSS y renderiza el MP4. El
proyecto se abre en VEED para mover cada capa a mano. Es el mismo enfoque que nuestro pipeline de
HyperFrames.

- **Licencia:** el pipeline es Apache-2.0. El render son binarios cerrados (PolyForm Shield 1.0.0);
  son gratis y lo que hagas se puede vender, pero no se pueden ver ni modificar.
- **Qué mirar:**
  1. Cómo estructura el proyecto editable, porque podríamos entregar los shorts con un proyecto que
     se pueda corregir y no sólo el MP4.
  2. Su transcripción y subtítulos contra `npx hyperframes transcribe`.
  3. Si el render cerrado ata el resultado a VEED.
  4. Qué recetas suyas (títulos con colores de marca, cortar pausas) le faltan a `_shared/recipes/`.
- **Fuentes:** https://github.com/veedstudio/open-edit · https://www.veed.io/newsroom/openedit-by-veed
- **Formato editable (decidido el 5-oct): no construir un editor de video.**
  1. Junto al MP4 entregar un `.otio` (OpenTimelineIO, Apache-2.0) para que quien quiera lo edite en
     DaVinci, Premiere o Final Cut.
  2. Si hace falta, una pantalla chica de correcciones (texto de un subtítulo o título, color de
     marca → volver a renderizar) sobre el HTML de HyperFrames, no sobre OTIO.
  - Visores web: Raven (OTIO) sólo muestra la línea de tiempo y no edita. Omniclip y Twick usan su
    propio JSON. Verificar ambos con fuentes antes de decidir algo con ellos.

## Quiz en vivo del club (en producción desde el 12-nov-2026)

Quiz tipo Kahoot dentro de la llamada del club: panel junto a la sala, tablero en `quiz.fixtergeek.com` (Razzia, MIT,
fork `blissito/Razzia` rama `fixtergeek`, copia en `~/razzia`). **Antes de tocarlo, leer `docs/comunidad/quiz-en-vivo.md`**
(piezas, flujos, reglas que no se rompen, cómo probar). La operación de la caja está en
`~/sandbox-host/docs/runbook-quiz-razzia.md` y los scripts de prueba en `~/sandbox-host/scripts/quiz-razzia/`.
- Código: `app/.server/services/club-quiz.server.ts`, `app/routes/comunidad.$slug.quiz.ts`,
  `app/components/community/QuizPanel.tsx`. Sin `QUIZ_API_URL` todo queda apagado.
- El iframe de la sala nunca se remonta y el panel no usa el `useFetcher` de la llamada.
- Desplegar el fork reinicia el quiz y tira las partidas en curso: sólo fuera de llamadas, y volver a poner `APP_PIN=1`.

## Llamadas → salas de Ghosty Studio (switch `CLUB_CALLS=salas`, 13-dic-2026)

Las llamadas del club, las comunidades y `/en-vivo` se mudan a **salas** (célula de llamadas de Ghosty Studio,
https://salas.ghosty.page, tenant `fixtergeek`). Ficha del lado de gs: `~/ghosty-studio/docs/claude/salas-llamadas-en-durable-objects-dic13.md`.
- **APAGADO otra vez (13-dic-2026 ~18:40 CDMX).** Estuvo prendido ~10 min y se apagó porque la sala de salas aún no es la
  del Club (falta su diseño: sala de espera, pantallas laterales, al aire, chat `fx-*`, barra del anfitrión). gs porta el
  `room.html` del Club a salas y se vuelve a prender en la prueba con bliss antes del jueves 17-dic. `SALAS_KEY` se quedó puesta.
- Cliente: `app/.server/services/salas.server.ts`. Variables en `/app/secrets.env` de la caja app-host `fixter2025-prod`
  (`sb_4d480396…`, fierro A): `CLUB_CALLS=salas` + `SALAS_KEY` (llave del tenant, copia en `~/.config/ghosty/salas-tenant-fixtergeek`;
  nunca en el repo ni en el log). Opcionales: `SALAS_BASE`, `SALAS_TENANT`. Sin el switch (o sin llave) todo sigue por la caja `CLUB_CALL_BOX_URL`.
- **Vuelta atrás** (reinicia la web ~10–30 s): en esa caja, `cp /app/secrets.env.bak-salas-20261213 /app/secrets.env && systemctl restart app`
  (procedimiento de escritura: `docs/club-rediseno/PIEL-LLAMADA-DIAGNOSTICO.md`, paso B), o quitar sólo la línea `CLUB_CALLS=salas`.
- Las cajas `call-espera-prueba` y `call-tx-*` siguen vivas; gs propone retirarlas el 21-dic si no hubo fallas (antes le avisa a esta sesión).
- Con el switch: el pase sale de salas (`getCallLink`), el cupo de la puerta de su foto de la sala (`roomCount`), y grabar/transmitir
  va SIEMPRE por un transmisor `call-tx-*` con `upload` que entra con el pase de `/recorder` (sala del SFU `fixtergeek--<sala>`).
  El estado se empuja con la meta de la sala (`recording`/`live`); ya no hay `/admin/recorder/remote` ni proxy `/rec/state`.
- Siguen en la caja vieja (no migrados): voz en mesas (`club-voice`), TURN (`call-turn`), destinos fijos (`/admin/live/targets`) y momentos/transcript de MP4 viejos.

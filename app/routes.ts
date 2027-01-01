import {
  type RouteConfig,
  index,
  prefix,
  route,
} from "@react-router/dev/routes";

export default [
  index("routes/home.tsx"),
  route("login", "routes/login.tsx"),
  route("logout", "routes/logout.tsx"),
  route("perfil", "routes/perfil.tsx"),
  route("faq", "routes/faq.tsx"),
  route("mis-cursos", "routes/mis-cursos.tsx"),
  route("subscribe", "routes/subscribe.tsx"),
  route("secuencias", "routes/secuencias.tsx"),
  // La gestión del dueño se mete un nivel adentro para que `/secuencias/:slug`
  // sea la puerta pública: el nombre del producto y el de su URL deben ser el
  // mismo, y el alta es lo que ve más gente.
  route("secuencias/gestion/:id", "routes/secuencias.$id.tsx"),
  route("e", "routes/e.tsx"), // entrada desde un correo: siembra identidad y redirige
  // Las series, con nombre. `/s/*` sigue vivo como 301 porque viaja en correos
  // ya enviados —incluido el link de baja, que nunca puede romperse.
  route("secuencias/confirmar", "routes/s.confirmar.tsx"), // confirmación doble opt-in
  route("secuencias/video", "routes/s.video.tsx"), // reproductor con desbloqueo por avance
  route("secuencias/baja", "routes/s.baja.tsx"), // cancelar suscripción (unsubscribe)
  route("secuencias/:id", "routes/s.$id.tsx"), // alta pública a una secuencia
  route("s/*", "routes/s.legacy.tsx"), // alias viejo → /secuencias/*
  route("c/confirmar", "routes/c.confirmar.tsx"), // doble opt-in de comunidad (antes que c/:slug)
  route("c/:slug", "routes/c.$slug.tsx"), // alta pública a una comunidad
  route("comunidad", "routes/comunidad.tsx"), // → el club, mientras haya una sola
  route("comunidad/:slug", "routes/comunidad.$slug.tsx"), // comunidad de pago (membresía)
  route("comunidad/:slug/grabacion/:id", "routes/comunidad.$slug.grabacion.$id.ts"), // video de una llamada, sólo miembros
  route("comunidad/:slug/llamada", "routes/comunidad.$slug.llamada.tsx"), // la sala en iframe, con Grabar/Detener como en Teams
  route("comunidad/:slug/admin", "routes/comunidad.$slug.admin.tsx"), // panel del anfitrión
  route("comunidad/:slug/transmision", "routes/comunidad.$slug.transmision.ts"), // conectar YouTube (o `?provider=facebook`) para transmitir
  route("comunidad/live/facebook/callback", "routes/comunidad.live.facebook.callback.tsx"), // vuelta del login de Meta: elegir página
  route("comunidad/:slug/mundo", "routes/comunidad.$slug.mundo.ts"), // «Mundo»: presencia de las naves en memoria (recurso, sin UI)
  route("comunidad/:slug/voz", "routes/comunidad.$slug.voz.ts"), // voz en las mesas del Mundo: interruptor y token de LiveKit (recurso, sin UI)
  route("comunidad/:slug/quiz", "routes/comunidad.$slug.quiz.ts"), // quiz en vivo: estado y controles (recurso, sin UI)
  route("comunidad/:slug/actividad", "routes/comunidad.$slug.actividad.ts"), // latidos de actividad: grabaciones vistas y asistencia a la llamada (recurso, sin UI)
  route("comunidad/:slug/quiz/lanzar", "routes/comunidad.$slug.quiz-lanzar.tsx"), // lanzar un quiz fuera de una llamada
  route("comunidad/:slug/evento/:file", "routes/comunidad.$slug.evento.$file.ts"), // .ics de un evento
  route("comunidad/:slug/invitacion/:eventId", "routes/comunidad.$slug.invitacion.$eventId.tsx"), // invitación pública a un evento (para WhatsApp y redes)
  // Videopodcasts (2-dic-2026): hosting propio tipo Omny/Acast con feed RSS en video. Cada show vive
  // dentro de su comunidad; `/podcast` es el directorio público y sus URLs viejas responden 301.
  ...prefix("comunidad/:slug/podcast", [
    route("nuevo", "routes/comunidad.$slug.podcast.nuevo.tsx"), // el anfitrión crea un show del club
    route(":show", "routes/comunidad.$slug.podcast.$show.tsx"),
    route(":show/feed.xml", "routes/comunidad.$slug.podcast.$show.feed.ts"),
    route(":show/cover.jpg", "routes/comunidad.$slug.podcast.$show.cover.ts", { id: "podcast-cover" }), // 200 directo
    route(":show/og.jpg", "routes/comunidad.$slug.podcast.$show.cover.ts", { id: "podcast-og" }), // 1200×630, 200 directo
    route(":show/admin", "routes/comunidad.$slug.podcast.$show.admin.tsx"), // panel del anfitrión
    route(":show/admin/upload", "routes/comunidad.$slug.podcast.$show.admin.upload.ts"), // PUT firmado a Tigris
    route(":show/:ep", "routes/comunidad.$slug.podcast.$show.$ep.tsx"),
    route(":show/:ep/media.mp4", "routes/comunidad.$slug.podcast.$show.$ep.media.ts"), // enclosure: 302 firmado
    route(":show/:ep/:asset", "routes/comunidad.$slug.podcast.$show.$ep.asset.ts"), // thumb.jpg, chapters.json, transcript.vtt
  ]),
  route("podcast", "routes/podcast.tsx"), // directorio de los podcasts de todas las comunidades
  route("podcast/*", "routes/podcast.legacy.ts"), // `/podcast/:show/…` de antes → 301 a la comunidad
  route("newsletters", "routes/newsletters.tsx"), // redirect → /secuencias
  route("newsletter", "routes/newsletter.tsx"), // redirect → /secuencias
  route("guides", "routes/guides.tsx"),
  route("guides/videopodcast", "routes/guides.videopodcast.tsx"), // guía: publica tu videopodcast
  route("tutoriales", "routes/tutoriales.tsx"),
  route("tutoriales/*", "routes/tutoriales.$.tsx"), // redirect legacy → /tutoriales
  route("audio-demo", "routes/audio-demo.tsx"),
  route("excalidraw-demo", "routes/excalidraw-demo.tsx"),
  route("api/excalidraw-scene", "routes/api.excalidraw-scene.ts"),
  route("api/partners/youtube", "routes/api.partners.youtube.ts"), // Yivi publica en YouTube (firmado por Studio)
  route("yivi", "routes/yivi.tsx"), // escaparate de Yivi (video.ghosty.studio)
  route("integraciones", "routes/integraciones.tsx"), // guía retirada → /yivi
  route("integraciones.html", "routes/integraciones.tsx", { id: "integraciones-html" }),
  route("aviso-de-privacidad", "routes/aviso.tsx"),
  route("terminos-y-condiciones", "routes/terms.tsx"),
  route("sitemap.xml", "routes/sitemap.tsx"),
  // Se genera desde la base: el estático de `public/` decía "Diciembre 2025" y no
  // listaba ni un vídeo. Ver `app/routes/llms.txt.tsx`.
  route("llms.txt", "routes/llms.txt.tsx"),
  route("sitemap", "routes/sitemap.redirect.tsx"), // redirect → /sitemap.xml
  // Video streaming endpoint (legacy format)
  route("videos", "routes/videos.tsx"),
  // Playlist routes for animaciones course (HLS streaming)
  route("playlist/:storageKey.m3u8", "routes/playlist.$storageKey.m3u8.tsx"),
  route("playlist/:storageKey/:segment", "routes/playlist.$storageKey.$segment.tsx"),
  //stripe webhook
  route("stripe/webhook", "routes/stripeWebhook.ts"),
  // Coach de programación
  route("coach", "routes/coach.tsx"),
  route("coach/result/:sessionId", "routes/coach.result.$sessionId.tsx"),
  route("coach/history", "routes/coach.history.tsx"),
  route("coach/stories", "routes/coach.stories.tsx"),
  // xmas
  route("feliz_2025/:nombre?", "routes/feliz_2025.tsx"),
  // Claude Code Workshop
  route("claude", "routes/claude.tsx"),
  // Agentes IA No-Code Course
  route("agentes", "routes/agentes.tsx"),
  // AI SDK TypeScript Course
  route("ai-sdk", "routes/ai-sdk.tsx"),
  // Code Mode — infraestructura para agentes con EasyBits Sandbox
  route("code-mode", "routes/code-mode.tsx"),
  // Taller: Diseño de sistemas agénticos
  route("sistemas-agenticos", "routes/sistemas-agenticos.tsx"),
  // «Ghosty Anti-Factory»: webinar gratis → taller en vivo (dic-2026). La misma página se sirve en
  // /software-factory, donde apunta el anuncio de Meta; canonical en /anti-factory.
  route("anti-factory", "routes/software-factory.tsx", { id: "anti-factory" }),
  route("animaciones-ai", "routes/animaciones-ai.tsx"), // lista de espera del curso
  // Certificación Ghosty Studio (entrenamiento en vivo feb-2027): lista de interesados con contador en vivo.
  route("certificacion", "routes/certificacion.tsx"),
  // Hackatón de creación de videos con IA: registro de participantes + patrocinadores (datos en app/constants/hackaton-videos.ts).
  route("hackaton-videos", "routes/hackaton-videos.tsx"),
  // Transmisión a YouTube vendida sola (8-dic-2026): landing, panel de quien pagó y puerta de su sala.
  route("en-vivo", "routes/en-vivo.tsx"),
  route("en-vivo/empezar", "routes/en-vivo.empezar.tsx"),
  route("en-vivo/probar", "routes/en-vivo.probar.ts"), // prueba gratis de 10 minutos
  route("en-vivo/sala/:slug", "routes/en-vivo.sala.$slug.tsx"),
  route("en-vivo/v/:id/:key", "routes/en-vivo.v.$id.$key.tsx"), // liga pública de una grabación (sin cuenta)
  route("en-vivo/embed/:id/:key", "routes/en-vivo.embed.$id.$key.tsx"), // la misma, para insertar con iframe
  route("en-vivo/logo/:slug", "routes/en-vivo.logo.$slug.ts"), // logo del espacio: 200 directo + subida del dueño
  // Geek Studio, la app de Mac para grabar ventanas: venta, clave, portal de pago y oferta anual.
  route("geekstudio", "routes/geekstudio.tsx"),
  route("grec", "routes/grec.tsx"), // dirección anterior
  route("geekstudio/testers", "routes/geekstudio.testers.tsx"), // descarga con código
  route("geekstudio/descargar", "routes/geekstudio.descargar.ts"), // instalador de venta
  route("geekstudio/gracias", "routes/geekstudio.gracias.tsx"),
  route("geekstudio/cuenta", "routes/geekstudio.cuenta.tsx"),
  route("geekstudio/oferta", "routes/geekstudio.oferta.tsx"),
  route("software-factory", "routes/software-factory.tsx", { id: "software-factory" }), // mismo componente que /anti-factory
  route("seis-piezas", "routes/seis-piezas.tsx"), // regalo del webinar → PDF en EasyBits
  route("webinar-1/slides", "routes/webinar-1.slides.tsx"), // ruta vieja ya compartida → canónica
  route("sandboxing/slides", "routes/sandboxing.slides.tsx"), // corta, para pegar en el chat del webinar
  route("memoria/slides", "routes/memoria.slides.tsx"), // corta, para la entrega 4
  // Sala del webinar (redirige a WEBINAR_ROOM_URL cuando está configurada)
  route("webinar-en-vivo", "routes/webinar-en-vivo.tsx"),
  // Pong con Vanilla JS - Classic Course
  route("pong", "routes/pong.tsx"),
  route("pong/viewer", "routes/pong-viewer.tsx"),
  // Testing con Jest - Redirect to course detail
  route("testing", "routes/testing.tsx"),
  // Libros
  route("libros", "routes/libros.tsx"),
  // Libro interactivo
  route("libros/domina_claude_code", "routes/libros/domina_claude_code.tsx"),
  // Libro LlamaIndex Agent Workflows
  route("libros/llamaindex", "routes/libros/llamaindex.tsx"),
  // Libro IA aplicada con React y TypeScript
  route("libros/ai_sdk", "routes/libros/ai_sdk.tsx"),
  // Libro Agent Client Protocol
  route("libros/acp", "routes/libros/acp.tsx"),
  // Lead Magnets
  route("descarga/:slug", "routes/descarga.$slug.tsx"),
  route("descarga/:slug/gracias", "routes/descarga.$slug.gracias.tsx"),
  // Redirect corto para moltbot
  route("moltbot", "routes/moltbot.tsx"),
  // groups
  ...prefix("admin", [
    index("routes/admin/dash.tsx"),
    route("cursos", "routes/admin/courses.tsx"),
    route("posts", "routes/admin/postList.tsx"),
    route("blog-editor/:postId", "routes/admin/blog-editor.tsx"),
    route("talleres", "routes/admin/talleres.tsx"),
    route("programas", "routes/admin/programas.tsx"),
    route("programas/:courseSlug", "routes/admin/programas.$courseSlug.tsx"),
    route("suscriptores", "routes/admin/suscriptores.tsx"),
    route("webinar", "routes/admin/webinar.tsx"), // → /admin/suscriptores
    route("sequences", "routes/admin/sequences.tsx"),
    route("motor", "routes/admin/motor.tsx"), // corridas del cron y envíos fallidos
    route("ajustes", "routes/admin/ajustes.tsx"), // interruptores en la DB y transmisores de /en-vivo
    route("productos", "routes/admin/productos.tsx"),
    route("magnetos", "routes/admin/magnetos.tsx"),
    route("libros", "routes/admin/libros.tsx"),
    route("newsletter", "routes/admin/newsletter.tsx"),
    route("analytics", "routes/admin/analytics.tsx"),
    route("heatmap/:postId", "routes/admin/heatmap.$postId.tsx"),
    route("ratings", "routes/admin/ratings.tsx"),
    route("send", "routes/admin/send.tsx"),
    route("backups", "routes/admin/backups.tsx"),
    route("404s", "routes/admin/404s.tsx"),
    route("mentoria", "routes/admin/mentoria.tsx"),
    route("hackaton", "routes/admin/hackaton.tsx"), // solicitudes al hackatón de videos: aceptar/rechazar
  ]),
  // Analytics moved to admin section
  // testing WebRTC
  route("live_session", "routes/talleres/live_session.tsx"),
  ...prefix("cursos", [
    index("routes/cursos.tsx"),
    route("pong-vanilla-js", "routes/cursos.pong-vanilla-js._index.tsx"),
    route(":courseSlug/detail", "routes/cursos.$courseSlug.detail.tsx"),
    route(":courseSlug/viewer", "routes/courseViewer.tsx"),
    route(":courseSlug/detalle", "routes/courseDetail.tsx"),
    route(":courseSlug/rating", "routes/cursos.$courseSlug.rating.tsx"),
    // Canónicas de una pieza del programa y de sus materiales. Van al final:
    // las rutas estáticas de arriba (detail, viewer, detalle, rating) ganan.
    route(":courseSlug/:videoSlug", "routes/cursos.$courseSlug.$videoSlug.tsx"),
    route(
      ":courseSlug/:videoSlug/:resourceSlug",
      "routes/cursos.$courseSlug.$videoSlug.$resourceSlug.tsx",
    ),
  ]),
  ...prefix("blog", [
    index("routes/blog.tsx"),
    // La serie va ANTES del :postSlug o la ruta dinámica se la come.
    route("serie/:serie", "routes/blog.serie.tsx"),
    route(
      "aws-ses-features-ocultos",
      "routes/blog.aws-ses-features-ocultos.tsx"
    ),
    route(":postSlug", "routes/post.tsx"),
  ]),
  ...prefix("api", [
    route("user", "routes/api/user.tsx"),
    route("course", "routes/api/course.tsx"),
    route("stripe", "routes/api/stripe.tsx"),
    route("file", "routes/api/file.tsx"),
    route("avatar/:userId", "routes/api/avatar.ts"), // avatar de un miembro, sin exponer su correo
    route("sockets", "routes/api/sockets.tsx"),
    route("audio", "routes/api/audio.tsx"),
    route("analytics", "routes/api.analytics.tsx"),
    route("click", "routes/api/click.ts"), // clics de los botones que se miden
    route("heatmap/:postId", "routes/api/heatmap.$postId.ts"),
    route("video-analytics", "routes/api/video-analytics.ts"),
    route("sequences/start", "routes/api.sequences.start.ts"),
    route("sequences/process", "routes/api.sequences.process.ts"),
    route("video-preview-dynamic", "routes/api/video-preview-dynamic.tsx"),
    route("hls-proxy", "routes/api/hls-proxy.tsx"),
    route("transcript/:videoSlug", "routes/api/transcript.$videoSlug.tsx"),
    route("storyboard/:videoSlug", "routes/api/storyboard.$videoSlug.tsx"),
    // Ghosty Teams publica aquí las grabaciones de sus webinars. Firmado con HMAC.
    route("ingest/recording", "routes/api/ingest.recording.tsx"),
    // acme.sh del fierro A sube aquí el cert de turn.fixtergeek.com (Bearer propio).
    route("call-turn", "routes/api/call-turn.ts"),
    route("course-search", "routes/api/course-search.ts"),
    route("book-epub", "routes/api/book-epub.tsx"),
    route("ratings", "routes/api/ratings.ts"),
    route("backup-download", "routes/api/backup-download.tsx"),
    route("blog.save-post", "routes/api/blog.save-post.ts"),
    route("ai.text-command", "routes/api/ai.text-command.ts"),
    route("ai.email", "routes/api/ai.email.ts"),
    route("email-image", "routes/api/email-image.ts"),
    route("wall-image", "routes/api/wall-image.ts"),
    route("extract-text", "routes/api/extract-text.ts"),
    route("sequence-video", "routes/api/sequence-video.ts"),
    route("leadmagnets", "routes/api/leadmagnets.ts"),
    route("waitlist", "routes/api/waitlist.ts"),
    route("geekstudio/publish", "routes/api/geekstudio.publish.ts"), // la app Geek Studio publica en YouTube y Facebook
    route("geekstudio/license", "routes/api/geekstudio.license.ts"), // la app Geek Studio valida su clave
    route("coach", "routes/api/coach.tsx"),
    route("coach/checkout", "routes/api/coach.checkout.tsx"),
    // route("clean", "routes/api/cleaun_up.tsx"), // dev only
  ]),
  // @todo remove?
  route("courses/*", "routes/courses.tsx"),
  // AWS sns, ses
  route("/sns", "routes/api/sns.tsx"),
  route("/api/send-stream", "routes/api/send-stream.tsx"),
  // 404 & marketing
  route("*", "routes/404.tsx"),
] satisfies RouteConfig;

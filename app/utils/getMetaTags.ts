export type GetBasicMetaTagsPros = {
  title?: string;
  description?: string;
  image?: string;
  /** `null` = no se conocen: no se declaran (mejor nada que medidas falsas). */
  imageWidth?: number | null;
  imageHeight?: number | null;
  /** Describe la imagen; sin él se repite el título. */
  imageAlt?: string;
  url?: string;
  twitterCard?: "summary" | "summary_large_image";
  type?: "website" | "article" | "book" | "video.other" | "video.episode";
  /** Duración en segundos: Open Graph y los buscadores la usan para las tarjetas de vídeo. */
  videoDuration?: number;
  /** URL del vídeo en sí, cuando la página ES un vídeo. */
  videoUrl?: string;
  /** `video.episode`: el MP4 directo (`og:video:type` video/mp4) y sus medidas. */
  videoWidth?: number;
  videoHeight?: number;
  fbAppId?: string;
  keywords?: string;
  author?: string;
  locale?: string;
  publishedTime?: string;
  modifiedTime?: string;
};

function inferImageMime(url: string): string {
  // `/api/wall-image?key=…jpg`: la extensión viene en la llave, no en la ruta.
  const full = url.split("#")[0].toLowerCase();
  const lower = /\.(jpe?g|webp|gif|svg|png)$/.test(full) ? full : url.split("?")[0].toLowerCase();
  if (lower.endsWith(".jpg") || lower.endsWith(".jpeg")) return "image/jpeg";
  if (lower.endsWith(".webp")) return "image/webp";
  if (lower.endsWith(".gif")) return "image/gif";
  if (lower.endsWith(".svg")) return "image/svg+xml";
  return "image/png";
}

export default function getMetaTags({
  title,
  description = "Cursos de IA, Claude Code, AI SDK y programación en español. Plataforma educativa mexicana con más de 2,000 estudiantes.",
  image = "https://www.fixtergeek.com/cover.png",
  // Deben coincidir con el archivo real: WhatsApp compara lo declarado contra
  // la imagen que descarga y descarta la miniatura si no cuadra. cover.png
  // mide 700x467; las páginas con og propio pasan sus medidas reales.
  imageWidth = 700,
  imageHeight = 467,
  url = "https://www.fixtergeek.com",
  twitterCard = "summary_large_image",
  type = "website",
  // Sin app real de Facebook no se declara: el «1234567890» de antes Facebook lo marcaba como error.
  fbAppId,
  keywords,
  author = "Héctor Bliss",
  locale = "es_MX",
  publishedTime,
  modifiedTime,
  videoDuration,
  videoUrl,
  videoWidth,
  videoHeight,
  imageAlt,
}: GetBasicMetaTagsPros) {
  const fbApp = fbAppId ? [{ property: "fb:app_id", content: fbAppId }] : [];
  if (!title) {
    return [
      {
        title: "FixterGeek | Cursos de IA y Programación en Español",
      },
      {
        name: "description",
        content: description,
      },
      ...fbApp,
      {
        property: "og:locale",
        content: locale,
      },
      {
        name: "author",
        content: author,
      },
      ...(keywords
        ? [
            {
              name: "keywords",
              content: keywords,
            },
          ]
        : []),
    ];
  }
  return [
    { title },
    {
      name: "description",
      content: description,
    },
    // Author meta (importante para GEO)
    {
      name: "author",
      content: author,
    },
    ...(keywords
      ? [
          {
            name: "keywords",
            content: keywords,
          },
        ]
      : []),
    {
      // ⚠️ `tagName: "link"`. Sin él React Router pinta `<meta rel="canonical">`, que
      // ningún buscador lee: la página quedaba SIN canónica y, como el default de este
      // helper es la home, cada página que no pasara `url` se declaraba duplicada de
      // la portada. Eso basta para que no se indexe.
      tagName: "link",
      rel: "canonical",
      href: url,
    },
    // Open Graph
    {
      property: "og:title",
      content: title,
    },
    {
      property: "og:description",
      content: description,
    },
    {
      property: "og:image",
      content: image,
    },
    {
      property: "og:image:secure_url",
      content: image,
    },
    {
      property: "og:image:type",
      content: inferImageMime(image),
    },
    ...(imageWidth && imageHeight
      ? [
          { property: "og:image:width", content: String(imageWidth) },
          { property: "og:image:height", content: String(imageHeight) },
        ]
      : []),
    {
      property: "og:image:alt",
      content: imageAlt ?? title,
    },
    {
      property: "og:type",
      content: type,
    },
    {
      property: "og:url",
      content: url,
    },
    {
      property: "og:site_name",
      content: "FixterGeek",
    },
    // Vídeo: sin estas etiquetas la página se comparte como un enlace cualquiera y los
    // buscadores no la reconocen como una pieza de vídeo.
    ...(type === "video.other"
      ? [
          ...(videoUrl
            ? [
                { property: "og:video", content: videoUrl },
                { property: "og:video:secure_url", content: videoUrl },
                { property: "og:video:type", content: "text/html" },
              ]
            : []),
          ...(videoDuration
            ? [{ property: "og:video:duration", content: String(videoDuration) }]
            : []),
          { name: "twitter:card", content: "player" },
        ]
      : []),
    // Episodio de un videopodcast: el MP4 directo, que Facebook y LinkedIn reproducen en la tarjeta.
    ...(type === "video.episode" && videoUrl
      ? [
          { property: "og:video", content: videoUrl },
          { property: "og:video:secure_url", content: videoUrl },
          { property: "og:video:type", content: "video/mp4" },
          ...(videoWidth && videoHeight
            ? [
                { property: "og:video:width", content: String(videoWidth) },
                { property: "og:video:height", content: String(videoHeight) },
              ]
            : []),
          ...(videoDuration ? [{ property: "video:duration", content: String(Math.round(videoDuration)) }] : []),
        ]
      : []),
    // Locale (importante para GEO - indica idioma y región)
    {
      property: "og:locale",
      content: locale,
    },
    // Facebook App ID (sólo si hay uno real)
    ...fbApp,
    // Article timestamps (si aplica)
    ...(publishedTime
      ? [
          {
            property: "article:published_time",
            content: publishedTime,
          },
        ]
      : []),
    ...(modifiedTime
      ? [
          {
            property: "article:modified_time",
            content: modifiedTime,
          },
        ]
      : []),
    ...(type === "article"
      ? [
          {
            property: "article:author",
            content: author,
          },
        ]
      : []),
    // Twitter
    {
      name: "twitter:card",
      content: twitterCard,
    },
    {
      name: "twitter:site",
      content: "@FixterGeek",
    },
    {
      name: "twitter:creator",
      content: "@HectorBlisS",
    },
    {
      name: "twitter:title",
      content: title,
    },
    {
      name: "twitter:description",
      content: description,
    },
    {
      name: "twitter:image",
      content: image,
    },
    {
      name: "twitter:image:alt",
      content: imageAlt ?? title,
    },
    // Robots meta (asegura indexación)
    {
      name: "robots",
      content:
        "index, follow, max-image-preview:large, max-snippet:-1, max-video-preview:-1",
    },
  ];
}

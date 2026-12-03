// SEO de los videopodcasts: meta description que no se corta a media palabra y el JSON-LD de
// schema.org (PodcastSeries, PodcastEpisode, VideoObject, BreadcrumbList e ItemList). Núcleo puro:
// recibe datos y URLs ya armadas, no importa nada de la app.

export const SITE = "https://www.fixtergeek.com";

/** Medidas reales de las imágenes que se declaran en `og:image` (el panel las valida al subir). */
export const OG_IMAGE_SIZE = { width: 1200, height: 630 };
export const THUMB_SIZE = { width: 1280, height: 720 };

/**
 * Texto plano → meta description de hasta `max` caracteres. Si no cabe, corta en el último espacio
 * antes del tope y cierra con «…», nunca a media palabra.
 */
export function metaDescription(text: string, max = 155): string {
  const flat = text.replace(/\s+/g, " ").trim();
  if (flat.length <= max) return flat;
  const room = flat.slice(0, max - 1);
  const cut = room.lastIndexOf(" ");
  const head = (cut > max / 2 ? room.slice(0, cut) : room).replace(/[\s,;:.\-–—(«"]+$/u, "");
  return `${head}…`;
}

/** Segundos → duración ISO 8601 (`PT1H2M3S`), la que piden schema.org y Google. */
export function isoDuration(totalSec: number): string {
  const s = Math.max(0, Math.round(totalSec));
  const h = Math.floor(s / 3600);
  const m = Math.floor((s % 3600) / 60);
  const sec = s % 60;
  return `PT${h ? `${h}H` : ""}${m ? `${m}M` : ""}${sec || (!h && !m) ? `${sec}S` : ""}`;
}

/** FixterGeek aloja y publica todos los shows; el autor es el anfitrión de cada club. */
export const PUBLISHER = {
  "@type": "Organization",
  "@id": `${SITE}/#organization`,
  name: "FixterGeek",
  url: SITE,
  logo: { "@type": "ImageObject", url: `${SITE}/logo.png` },
} as const;

/** Sólo ligas públicas de escucha: la de Spotify for Creators es el panel del dueño, no del oyente. */
export function listenLinks(...urls: (string | null | undefined)[]): string[] {
  return urls.filter((u): u is string => !!u && /^https:\/\//.test(u) && !u.includes("creators.spotify.com"));
}

export type Crumb = { name: string; url: string };

export function breadcrumbJsonLd(crumbs: Crumb[]) {
  return {
    "@context": "https://schema.org",
    "@type": "BreadcrumbList",
    itemListElement: crumbs.map((c, i) => ({ "@type": "ListItem", position: i + 1, name: c.name, item: c.url })),
  };
}

export type SeriesInput = {
  name: string;
  description: string;
  url: string;
  feed: string;
  image: string;
  author: string;
  genre: string;
  language: string;
  sameAs: string[];
  episodes: { name: string; url: string; datePublished: string }[];
};

export function seriesJsonLd(s: SeriesInput) {
  return {
    "@context": "https://schema.org",
    "@type": "PodcastSeries",
    "@id": `${s.url}#series`,
    name: s.name,
    description: s.description,
    url: s.url,
    webFeed: s.feed,
    image: s.image,
    genre: s.genre,
    inLanguage: s.language,
    author: { "@type": "Person", name: s.author },
    publisher: PUBLISHER,
    ...(s.sameAs.length ? { sameAs: s.sameAs } : {}),
    ...(s.episodes.length
      ? { episode: s.episodes.map((e) => ({ "@type": "PodcastEpisode", name: e.name, url: e.url, datePublished: e.datePublished })) }
      : {}),
  };
}

export type EpisodeInput = {
  name: string;
  description: string;
  url: string;
  mediaUrl: string;
  thumbnailUrl: string | null;
  datePublished: string;
  durationSec: number;
  episodeNumber: number | null;
  series: { name: string; url: string };
  author: string;
};

/** `PodcastEpisode` para el podcast y un `VideoObject` completo para los resultados de video de Google. */
export function episodeJsonLd(e: EpisodeInput) {
  const duration = isoDuration(e.durationSec);
  const media = {
    "@type": "VideoObject",
    "@id": `${e.url}#video`,
    name: e.name,
    description: e.description,
    ...(e.thumbnailUrl ? { thumbnailUrl: e.thumbnailUrl } : {}),
    uploadDate: e.datePublished,
    duration,
    contentUrl: e.mediaUrl,
    embedUrl: e.url,
    encodingFormat: "video/mp4",
    inLanguage: "es-MX",
    publisher: PUBLISHER,
  };
  return [
    {
      "@context": "https://schema.org",
      "@type": "PodcastEpisode",
      "@id": `${e.url}#episode`,
      name: e.name,
      description: e.description,
      url: e.url,
      datePublished: e.datePublished,
      duration,
      timeRequired: duration,
      ...(e.episodeNumber ? { episodeNumber: e.episodeNumber } : {}),
      ...(e.thumbnailUrl ? { image: e.thumbnailUrl } : {}),
      author: { "@type": "Person", name: e.author },
      publisher: PUBLISHER,
      associatedMedia: { "@id": `${e.url}#video` },
      partOfSeries: { "@type": "PodcastSeries", "@id": `${e.series.url}#series`, name: e.series.name, url: e.series.url },
    },
    { "@context": "https://schema.org", ...media },
  ];
}

/** `/podcast`: la lista de shows como `ItemList`. */
export function directoryJsonLd(shows: { name: string; url: string; image: string | null }[]) {
  return {
    "@context": "https://schema.org",
    "@type": "ItemList",
    name: "Videopodcasts de las comunidades de FixterGeek",
    itemListElement: shows.map((s, i) => ({
      "@type": "ListItem",
      position: i + 1,
      item: { "@type": "PodcastSeries", name: s.name, url: s.url, ...(s.image ? { image: s.image } : {}) },
    })),
  };
}

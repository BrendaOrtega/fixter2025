// Feed RSS 2.0 de un videopodcast, con las etiquetas de Apple (`itunes:`) y de Podcasting 2.0
// (`podcast:`). Es lo que Apple Podcasts, Spotify y las demás apps leen directo, como con
// Omny o Acast. Núcleo puro: recibe datos y URLs ya armadas, no importa nada de la app.

/** Escapa texto para XML (contenido y atributos). Lo usa también `sitemap.xml`. */
export const escapeXml = (text: string) =>
  text
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&apos;");

export type FeedShow = {
  title: string;
  description: string;
  author: string;
  ownerName?: string;
  ownerEmail: string;
  /** `es-MX` */
  language: string;
  /** Categoría de Apple, p. ej. «Technology» o «Business/Entrepreneurship». */
  category: string;
  explicit: boolean;
  podcastGuid: string;
  /** `podcast:locked`: «yes» impide que otro host importe el feed sin el dueño. */
  locked?: boolean;
  copyright?: string;
};

export type FeedEpisode = {
  guid: string;
  title: string;
  description: string;
  mediaBytes: number;
  durationSec: number;
  publishAt: Date;
  status: string;
  season?: number | null;
  number?: number | null;
  /** Tipo MIME del enclosure; los nuestros son video/mp4. */
  mediaType?: string;
};

export type FeedUrls<E> = {
  /** Página del show. */
  show: string;
  /** El propio feed (`atom:link rel=self`). */
  feed: string;
  cover: string;
  episodePage: (ep: E) => string;
  media: (ep: E) => string;
  thumb?: (ep: E) => string | null;
  chapters?: (ep: E) => string | null;
  transcript?: (ep: E) => string | null;
};

/** Sólo sale lo que está listo y ya llegó a su hora: así se programa un episodio. */
export function isPublished(ep: Pick<FeedEpisode, "status" | "publishAt">, now: Date): boolean {
  return ep.status === "ready" && ep.publishAt.getTime() <= now.getTime();
}

/** Ordena de más nuevo a más viejo, como lo esperan las apps. */
export function publishedEpisodes<E extends Pick<FeedEpisode, "status" | "publishAt">>(episodes: E[], now: Date): E[] {
  return episodes.filter((ep) => isPublished(ep, now)).sort((a, b) => b.publishAt.getTime() - a.publishAt.getTime());
}

const cdata = (html: string) => `<![CDATA[${html.replace(/]]>/g, "]]]]><![CDATA[>")}]]>`;

/** Texto plano → HTML sencillo: párrafos y ligas clicables (Apple las muestra así). */
export function descriptionHtml(text: string): string {
  return text
    .trim()
    .split(/\n{2,}/)
    .map((p) => {
      const safe = p
        .replace(/&/g, "&amp;")
        .replace(/</g, "&lt;")
        .replace(/>/g, "&gt;")
        .replace(/(https?:\/\/[^\s<]+)/g, '<a href="$1">$1</a>')
        .replace(/\n/g, "<br/>");
      return `<p>${safe}</p>`;
    })
    .join("");
}

const tag = (name: string, value: string | number) => `<${name}>${escapeXml(String(value))}</${name}>`;

function categoryXml(category: string) {
  const [main, sub] = category.split("/").map((s) => s.trim());
  if (!sub) return `<itunes:category text="${escapeXml(main)}"/>`;
  return `<itunes:category text="${escapeXml(main)}"><itunes:category text="${escapeXml(sub)}"/></itunes:category>`;
}

export function buildPodcastFeed<E extends FeedEpisode>(
  show: FeedShow,
  episodes: E[],
  urls: FeedUrls<E>,
  now: Date = new Date()
): string {
  const items = publishedEpisodes(episodes, now);
  const explicit = show.explicit ? "true" : "false";
  const lastBuild = items[0]?.publishAt ?? now;

  const itemXml = items.map((ep) => {
    const thumb = urls.thumb?.(ep);
    const chapters = urls.chapters?.(ep);
    const transcript = urls.transcript?.(ep);
    return [
      "<item>",
      tag("title", ep.title),
      tag("itunes:title", ep.title),
      `<description>${cdata(descriptionHtml(ep.description))}</description>`,
      `<content:encoded>${cdata(descriptionHtml(ep.description))}</content:encoded>`,
      tag("link", urls.episodePage(ep)),
      `<guid isPermaLink="false">${escapeXml(ep.guid)}</guid>`,
      tag("pubDate", ep.publishAt.toUTCString()),
      `<enclosure url="${escapeXml(urls.media(ep))}" length="${Math.round(ep.mediaBytes)}" type="${escapeXml(ep.mediaType ?? "video/mp4")}"/>`,
      tag("itunes:duration", Math.round(ep.durationSec)),
      tag("itunes:episodeType", "full"),
      ...(ep.season ? [tag("itunes:season", ep.season), `<podcast:season>${ep.season}</podcast:season>`] : []),
      ...(ep.number ? [tag("itunes:episode", ep.number), `<podcast:episode>${ep.number}</podcast:episode>`] : []),
      tag("itunes:explicit", explicit),
      ...(thumb ? [`<itunes:image href="${escapeXml(thumb)}"/>`] : []),
      ...(transcript ? [`<podcast:transcript url="${escapeXml(transcript)}" type="text/vtt" language="${escapeXml(show.language)}"/>`] : []),
      ...(chapters ? [`<podcast:chapters url="${escapeXml(chapters)}" type="application/json+chapters"/>`] : []),
      "</item>",
    ].join("");
  });

  return [
    `<?xml version="1.0" encoding="UTF-8"?>`,
    `<rss version="2.0" xmlns:itunes="http://www.itunes.com/dtds/podcast-1.0.dtd" xmlns:podcast="https://podcastindex.org/namespace/1.0" xmlns:atom="http://www.w3.org/2005/Atom" xmlns:content="http://purl.org/rss/1.0/modules/content/">`,
    "<channel>",
    tag("title", show.title),
    tag("link", urls.show),
    `<atom:link href="${escapeXml(urls.feed)}" rel="self" type="application/rss+xml"/>`,
    `<description>${cdata(descriptionHtml(show.description))}</description>`,
    tag("language", show.language),
    ...(show.copyright ? [tag("copyright", show.copyright)] : []),
    tag("lastBuildDate", lastBuild.toUTCString()),
    tag("generator", "FixterGeek Podcasts"),
    `<image>${tag("url", urls.cover)}${tag("title", show.title)}${tag("link", urls.show)}</image>`,
    tag("itunes:author", show.author),
    `<itunes:owner>${tag("itunes:name", show.ownerName ?? show.author)}${tag("itunes:email", show.ownerEmail)}</itunes:owner>`,
    `<itunes:image href="${escapeXml(urls.cover)}"/>`,
    categoryXml(show.category),
    tag("itunes:explicit", explicit),
    tag("itunes:type", "episodic"),
    `<podcast:guid>${escapeXml(show.podcastGuid)}</podcast:guid>`,
    `<podcast:locked owner="${escapeXml(show.ownerEmail)}">${show.locked ? "yes" : "no"}</podcast:locked>`,
    `<podcast:medium>podcast</podcast:medium>`,
    ...itemXml,
    "</channel>",
    "</rss>",
  ].join("\n");
}

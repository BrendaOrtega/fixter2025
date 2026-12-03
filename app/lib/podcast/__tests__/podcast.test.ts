// Núcleo del hosting de podcasts: feed, capítulos, apps y conteo de descargas.
import { describe, expect, it } from "vitest";
import { buildPodcastFeed, escapeXml, publishedEpisodes, type FeedEpisode, type FeedShow } from "../feed";
import { chaptersJson, parseChapters, parseTimestamp } from "../chapters";
import { podcastAppFrom } from "../user-agent";
import { clientIpFrom, countsAsDownload, downloadDay } from "../downloads";
import { podcastGuidFor } from "../guid";

const show: FeedShow = {
  title: "Usando Ghosty IA",
  description: "Videopodcast de <agentes> & software.\n\nMás en https://ghosty.studio",
  author: "FixterGeek",
  ownerEmail: "brenda@fixter.org",
  language: "es-MX",
  category: "Technology",
  explicit: false,
  podcastGuid: "abc",
};

type Ep = FeedEpisode & { slug: string };
const ep = (slug: string, publishAt: string, extra: Partial<Ep> = {}): Ep => ({
  slug,
  guid: `guid-${slug}`,
  title: `Episodio ${slug}`,
  description: "Capítulos\n00:00 Inicio\n03:04 Lo siguiente",
  mediaBytes: 777092872,
  durationSec: 1600.4,
  publishAt: new Date(publishAt),
  status: "ready",
  number: Number(slug),
  season: 1,
  ...extra,
});

const urls = {
  show: "https://www.fixtergeek.com/podcast/usando-ghosty-ia",
  feed: "https://www.fixtergeek.com/podcast/usando-ghosty-ia/feed.xml",
  cover: "https://www.fixtergeek.com/podcast/usando-ghosty-ia/cover.jpg",
  episodePage: (e: Ep) => `https://www.fixtergeek.com/podcast/usando-ghosty-ia/${e.slug}`,
  media: (e: Ep) => `https://www.fixtergeek.com/podcast/usando-ghosty-ia/${e.slug}/media.mp4?a=1&b=2`,
  chapters: (e: Ep) => `https://www.fixtergeek.com/podcast/usando-ghosty-ia/${e.slug}/chapters.json`,
};

describe("buildPodcastFeed", () => {
  const now = new Date("2026-12-04T00:00:00Z");
  const episodes = [
    ep("1", "2026-12-03T16:00:00Z"),
    ep("2", "2026-12-06T16:00:00Z"),
    ep("3", "2026-12-01T16:00:00Z", { status: "draft" }),
  ];
  const xml = buildPodcastFeed(show, episodes, urls, now);

  it("sólo publica lo listo y ya llegado a su hora", () => {
    expect(xml).toContain("guid-1");
    expect(xml).not.toContain("guid-2");
    expect(xml).not.toContain("guid-3");
    expect(publishedEpisodes(episodes, new Date("2026-12-07T00:00:00Z")).map((e) => e.slug)).toEqual(["2", "1"]);
  });

  it("lleva las etiquetas de Apple y de Podcasting 2.0", () => {
    expect(xml).toContain('<itunes:image href="https://www.fixtergeek.com/podcast/usando-ghosty-ia/cover.jpg"/>');
    expect(xml).toContain('<itunes:category text="Technology"/>');
    expect(xml).toContain("<itunes:explicit>false</itunes:explicit>");
    expect(xml).toContain("<itunes:duration>1600</itunes:duration>");
    expect(xml).toContain("<itunes:episode>1</itunes:episode>");
    expect(xml).toContain("<podcast:guid>abc</podcast:guid>");
    expect(xml).toContain('<podcast:locked owner="brenda@fixter.org">no</podcast:locked>');
    expect(xml).toContain('type="application/json+chapters"');
    expect(xml).toContain('<atom:link href="https://www.fixtergeek.com/podcast/usando-ghosty-ia/feed.xml" rel="self"');
  });

  it("el enclosure es video/mp4 con su tamaño y la URL escapada", () => {
    expect(xml).toContain(
      '<enclosure url="https://www.fixtergeek.com/podcast/usando-ghosty-ia/1/media.mp4?a=1&amp;b=2" length="777092872" type="video/mp4"/>'
    );
  });

  it("escapa el texto y deja la descripción en CDATA con ligas", () => {
    expect(xml).toContain("&lt;agentes&gt; &amp; software");
    expect(xml).toContain('<a href="https://ghosty.studio">https://ghosty.studio</a>');
    expect(xml).toContain("<pubDate>Thu, 03 Dec 2026 16:00:00 GMT</pubDate>");
  });

  it("subcategoría anidada", () => {
    const x = buildPodcastFeed({ ...show, category: "Business/Entrepreneurship" }, [], urls, now);
    expect(x).toContain('<itunes:category text="Business"><itunes:category text="Entrepreneurship"/></itunes:category>');
  });

  it("escapeXml cubre comillas", () => {
    expect(escapeXml(`"a" & 'b' <c>`)).toBe("&quot;a&quot; &amp; &apos;b&apos; &lt;c&gt;");
  });
});

describe("capítulos", () => {
  it("lee las líneas mm:ss y h:mm:ss en orden", () => {
    const text = "Intro\n\nCapítulos\n00:00 El plan\n03:04 De Factory a Anti-Factory\n1:02:03 Cierre\nGrabado a las 7:00 pm";
    expect(parseChapters(text)).toEqual([
      { startTime: 0, title: "El plan" },
      { startTime: 184, title: "De Factory a Anti-Factory" },
      { startTime: 3723, title: "Cierre" },
    ]);
  });

  it("sin capítulo en 0 no hay capítulos", () => {
    expect(parseChapters("03:04 Algo\n05:00 Otro")).toEqual([]);
  });

  it("formato JSON 1.2.0", () => {
    expect(chaptersJson([{ startTime: 0, title: "A" }])).toEqual({ version: "1.2.0", chapters: [{ startTime: 0, title: "A" }] });
    expect(parseTimestamp("12:28")).toBe(748);
    expect(parseTimestamp("12:61")).toBeNull();
  });
});

describe("podcastAppFrom", () => {
  it.each([
    ["AppleCoreMedia/1.0.0.21C62 (iPhone; U; CPU OS 17_2 like Mac OS X; es_mx)", "apple"],
    ["Podcasts/1650.20 CFNetwork/1474 Darwin/23.0.0", "apple"],
    ["Spotify/8.9.10 iOS/17.2 (iPhone15,2)", "spotify"],
    ["Overcast/3.0 (+http://overcast.fm/; iOS podcast app)", "overcast"],
    ["PocketCasts/1.0 (Pocket Casts Feed Parser; +http://pocketcasts.com/)", "pocketcasts"],
    ["Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 Chrome/120.0 Safari/537.36", "browser"],
    ["Mozilla/5.0 (compatible; Googlebot/2.1; +http://www.google.com/bot.html)", "bot"],
    ["curl/8.4.0", "bot"],
    ["", "other"],
    [null, "other"],
  ])("%s → %s", (ua, app) => {
    expect(podcastAppFrom(ua)).toBe(app);
  });
});

describe("descargas", () => {
  it("cuenta sin Range o con Range desde 0", () => {
    expect(countsAsDownload(null)).toBe(true);
    expect(countsAsDownload("bytes=0-1")).toBe(true);
    expect(countsAsDownload("bytes=0-")).toBe(true);
    expect(countsAsDownload("bytes=1000-2000")).toBe(false);
    expect(countsAsDownload("bytes=-500")).toBe(false);
  });

  it("día UTC y la IP del proxy", () => {
    expect(downloadDay(new Date("2026-12-03T23:59:59Z"))).toBe("2026-12-03");
    const h = new Headers({ "x-forwarded-for": "1.2.3.4, 10.0.0.1" });
    expect(clientIpFrom((n) => h.get(n))).toBe("1.2.3.4");
    expect(clientIpFrom(() => null)).toBeNull();
  });
});

describe("podcastGuidFor", () => {
  it("coincide con el ejemplo de la especificación de Podcasting 2.0", () => {
    expect(podcastGuidFor("https://mp3s.nashownotes.com/pc20rss.xml")).toBe("917393e3-1b1e-5cef-ace4-edaa54e1f810");
    expect(podcastGuidFor("podnews.net/rss/")).toBe("9b024349-ccf0-5f69-a609-6b82873eab3c");
  });
});

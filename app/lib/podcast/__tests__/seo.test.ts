// SEO de los videopodcasts: recorte de la meta description, JSON-LD y medidas de imagen.
import { describe, expect, it } from "vitest";
import {
  breadcrumbJsonLd,
  directoryJsonLd,
  episodeJsonLd,
  isoDuration,
  listenLinks,
  metaDescription,
  seriesJsonLd,
} from "../seo";
import { imageSize } from "../image-size";

const LONG =
  "Videopodcast de FixterGeek sobre cómo trabajar con agentes de IA en la vida real: Héctor «bliss» y Brenda construyen software, lanzan anuncios y atienden clientes con Ghosty, y te enseñan el método paso a paso.";

describe("metaDescription", () => {
  it("corta en el último espacio antes de 155 y nunca a media palabra", () => {
    const d = metaDescription(LONG);
    expect(d.length).toBeLessThanOrEqual(155);
    expect(d.endsWith("…")).toBe(true);
    const words = d.slice(0, -1).split(" ");
    // Cada palabra del recorte existe completa en el original.
    for (const w of words) expect(LONG.split(/\s+/)).toContain(w);
    expect(d).not.toMatch(/client…$/);
  });

  it("deja igual un texto corto y aplana los saltos de línea", () => {
    expect(metaDescription("Hola\n\nmundo  ")).toBe("Hola mundo");
  });

  it("no deja una coma colgando antes de los puntos suspensivos", () => {
    const d = metaDescription(`${"palabra ".repeat(18)}uno, dos tres cuatro cinco seis siete`, 155);
    expect(d).not.toMatch(/[,\s]…$/);
  });
});

describe("isoDuration", () => {
  it("arma ISO 8601", () => {
    expect(isoDuration(1600.4)).toBe("PT26M40S");
    expect(isoDuration(3600)).toBe("PT1H");
    expect(isoDuration(3725)).toBe("PT1H2M5S");
    expect(isoDuration(0)).toBe("PT0S");
  });
});

describe("JSON-LD", () => {
  const seriesUrl = "https://www.fixtergeek.com/comunidad/club/podcast/show";

  it("PodcastSeries con publisher, author, sameAs, genre e image estable", () => {
    const ld = JSON.parse(
      JSON.stringify(
        seriesJsonLd({
          name: "Show",
          description: "De qué trata",
          url: seriesUrl,
          feed: `${seriesUrl}/feed.xml`,
          image: `${seriesUrl}/og.jpg?v=1`,
          author: "Héctor Bliss",
          genre: "Technology",
          language: "es-MX",
          sameAs: listenLinks("https://open.spotify.com/show/x", "https://creators.spotify.com/home/show/x", null),
          episodes: [],
        })
      )
    );
    expect(ld["@type"]).toBe("PodcastSeries");
    expect(ld.publisher).toMatchObject({ "@type": "Organization", name: "FixterGeek" });
    expect(ld.publisher.logo.url).toMatch(/^https:\/\//);
    expect(ld.author).toEqual({ "@type": "Person", name: "Héctor Bliss" });
    expect(ld.sameAs).toEqual(["https://open.spotify.com/show/x"]);
    expect(ld.genre).toBe("Technology");
    expect(ld.image).toContain("/og.jpg");
    expect(ld.episode).toBeUndefined();
  });

  it("PodcastEpisode + VideoObject completo", () => {
    const [episode, video] = episodeJsonLd({
      name: "Ep 1",
      description: "Resumen",
      url: `${seriesUrl}/ep-1`,
      mediaUrl: `${seriesUrl}/ep-1/media.mp4`,
      thumbnailUrl: `${seriesUrl}/ep-1/thumb.jpg`,
      datePublished: "2026-12-03T16:00:00.000Z",
      durationSec: 1600,
      episodeNumber: 1,
      series: { name: "Show", url: seriesUrl },
      author: "Héctor Bliss",
    });
    expect(episode).toMatchObject({
      "@type": "PodcastEpisode",
      datePublished: "2026-12-03T16:00:00.000Z",
      duration: "PT26M40S",
      timeRequired: "PT26M40S",
      partOfSeries: { "@type": "PodcastSeries", url: seriesUrl },
      associatedMedia: { "@id": `${seriesUrl}/ep-1#video` },
    });
    for (const k of ["name", "description", "thumbnailUrl", "uploadDate", "duration", "contentUrl", "embedUrl"]) {
      expect(video).toHaveProperty(k);
    }
    expect(video).toMatchObject({ "@type": "VideoObject", embedUrl: `${seriesUrl}/ep-1`, contentUrl: `${seriesUrl}/ep-1/media.mp4` });
  });

  it("BreadcrumbList e ItemList numerados desde 1", () => {
    const bc = breadcrumbJsonLd([
      { name: "Inicio", url: "https://www.fixtergeek.com" },
      { name: "Podcast", url: "https://www.fixtergeek.com/podcast" },
    ]);
    expect(bc.itemListElement.map((i) => i.position)).toEqual([1, 2]);
    const list = directoryJsonLd([{ name: "Show", url: seriesUrl, image: null }]);
    expect(list.itemListElement[0]).toMatchObject({ position: 1, item: { "@type": "PodcastSeries", url: seriesUrl } });
  });
});

describe("imageSize", () => {
  it("lee PNG", () => {
    const png = new Uint8Array(24);
    png.set([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]);
    new DataView(png.buffer).setUint32(16, 1200);
    new DataView(png.buffer).setUint32(20, 630);
    expect(imageSize(png)).toEqual({ width: 1200, height: 630, type: "png" });
  });

  it("lee JPEG saltando APP0 hasta el SOF", () => {
    const jpg = new Uint8Array([
      0xff, 0xd8, 0xff, 0xe0, 0x00, 0x04, 0x00, 0x00, 0xff, 0xc0, 0x00, 0x11, 0x08, 0x02, 0xd0, 0x05, 0x00, 0x03, 0, 0, 0,
    ]);
    expect(imageSize(jpg)).toEqual({ width: 1280, height: 720, type: "jpeg" });
  });

  it("regresa null si no es imagen", () => {
    expect(imageSize(new Uint8Array([1, 2, 3, 4]))).toBeNull();
  });
});

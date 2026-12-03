// Lado del servidor del hosting de podcasts: datos de Prisma, URLs públicas, ligas firmadas de
// Tigris y el conteo de descargas. El feed en sí lo arma el núcleo puro `~/lib/podcast/feed`.
import { createHash } from "node:crypto";
import { data, redirect } from "react-router";
import { db } from "~/.server/db";
import { getUserOrNull } from "~/.server/dbGetters";
import { getReadURL } from "~/.server/tigrs";
import { buildPodcastFeed, publishedEpisodes } from "~/lib/podcast/feed";
import { parseChapters } from "~/lib/podcast/chapters";
import { podcastAppFrom } from "~/lib/podcast/user-agent";
import { clientIpFrom, countsAsDownload, downloadDay } from "~/lib/podcast/downloads";
import type { PodcastEpisode, PodcastShow } from "@prisma/client";

export const SITE = "https://www.fixtergeek.com";

/** Las ligas firmadas del enclosure viven 6 h: alcanza para bajar un episodio largo. */
export const MEDIA_URL_TTL = 6 * 3600;

export const showUrl = (slug: string) => `${SITE}/podcast/${slug}`;
export const feedUrl = (slug: string) => `${SITE}/podcast/${slug}/feed.xml`;
export const coverUrl = (show: Pick<PodcastShow, "slug" | "updatedAt">) =>
  `${SITE}/podcast/${show.slug}/cover.jpg?v=${show.updatedAt.getTime().toString(36)}`;
export const episodeUrl = (showSlug: string, epSlug: string) => `${SITE}/podcast/${showSlug}/${epSlug}`;
export const mediaUrl = (showSlug: string, epSlug: string) => `${SITE}/podcast/${showSlug}/${epSlug}/media.mp4`;

/** Llaves en Tigris (sin el prefijo `fixtergeek/` que pone `getReadURL`). */
export const podcastKeys = {
  cover: (showSlug: string) => `podcast/${showSlug}/cover.jpg`,
  media: (showSlug: string, epSlug: string) => `podcast/${showSlug}/${epSlug}/media.mp4`,
  thumb: (showSlug: string, epSlug: string) => `podcast/${showSlug}/${epSlug}/thumb.jpg`,
  transcript: (showSlug: string, epSlug: string) => `podcast/${showSlug}/${epSlug}/transcript.vtt`,
};

export const signedRead = (key: string, ttl = MEDIA_URL_TTL) => getReadURL(key, ttl);

export async function getShow(slug: string) {
  return db.podcastShow.findUnique({ where: { slug } });
}

export async function getShowWithEpisodes(slug: string) {
  return db.podcastShow.findUnique({
    where: { slug },
    include: { episodes: { orderBy: { publishAt: "desc" } } },
  });
}

/** Episodios que ya se ven en público (listos y con la hora cumplida). */
export function visibleEpisodes(episodes: PodcastEpisode[], now = new Date()) {
  return publishedEpisodes(
    episodes.filter((e) => e.mediaKey && e.mediaBytes && e.durationSec),
    now
  );
}

export function renderFeed(show: PodcastShow & { episodes: PodcastEpisode[] }, now = new Date()) {
  const eps = visibleEpisodes(show.episodes, now).map((e) => ({
    ...e,
    mediaBytes: e.mediaBytes ?? 0,
    durationSec: e.durationSec ?? 0,
  }));
  return buildPodcastFeed(
    {
      title: show.title,
      description: show.description,
      author: show.author,
      ownerEmail: show.ownerEmail,
      language: show.language,
      category: show.category,
      explicit: show.explicit,
      podcastGuid: show.podcastGuid,
      copyright: `© ${now.getUTCFullYear()} ${show.author}`,
    },
    eps,
    {
      show: showUrl(show.slug),
      feed: feedUrl(show.slug),
      cover: coverUrl(show),
      episodePage: (e) => episodeUrl(show.slug, e.slug),
      media: (e) => mediaUrl(show.slug, e.slug),
      thumb: (e) => (e.thumbnailKey ? `${episodeUrl(show.slug, e.slug)}/thumb.jpg` : null),
      chapters: (e) => (parseChapters(e.description).length ? `${episodeUrl(show.slug, e.slug)}/chapters.json` : null),
      transcript: (e) => (e.transcriptKey ? `${episodeUrl(show.slug, e.slug)}/transcript.vtt` : null),
    },
    now
  );
}

/** Quién administra un show: su dueño, el dueño de su comunidad o un ADMIN. */
export async function canManageShow(
  user: { id: string; role?: string | null } | null,
  show: Pick<PodcastShow, "ownerId" | "communityId">
) {
  if (!user) return false;
  if (user.role === "ADMIN" || user.id === show.ownerId) return true;
  if (!show.communityId) return false;
  const community = await db.community.findUnique({ where: { id: show.communityId }, select: { ownerId: true } });
  return community?.ownerId === user.id;
}

/** Guardia del panel: redirige al login o corta con 403 si no administra el show. */
export async function requireShowManager(request: Request, slug: string) {
  const user = await getUserOrNull(request);
  if (!user) throw redirect(`/login?next=/podcast/${slug}/admin`);
  const show = await getShowWithEpisodes(slug);
  if (!show) throw data("Podcast no encontrado", { status: 404 });
  if (!(await canManageShow(user, show))) throw data("Sólo el anfitrión administra este podcast.", { status: 403 });
  return { user, show };
}

/** Bytes reales de un objeto en Tigris: se pide el byte 0 y se lee el total de `Content-Range`. */
export async function objectBytes(key: string, attempts = 3): Promise<number> {
  // Tras una subida larga, la conexión que reusa `fetch` puede venir cerrada: se reintenta.
  const res = await fetch(await signedRead(key, 300), { headers: { Range: "bytes=0-0" } }).catch((e) => {
    if (attempts > 1) return null;
    throw e;
  });
  if (!res) return objectBytes(key, attempts - 1);
  const total = res.headers.get("content-range")?.split("/")[1];
  await res.body?.cancel();
  if (!res.ok) return 0;
  return total ? Number(total) : Number(res.headers.get("content-length") ?? 0);
}

const hashIp = (ip: string) =>
  createHash("sha256")
    .update(`${process.env.SECRET ?? "fixtergeek-podcast"}:${ip}`)
    .digest("hex");

/**
 * Anota una descarga sin hacer esperar la respuesta. Sólo cuenta la petición que arranca en el
 * byte 0, y una vez por IP y día (índice único); el duplicado se ignora.
 */
export function recordDownload(episodeId: string, request: Request) {
  if (request.method !== "GET") return;
  if (!countsAsDownload(request.headers.get("range"))) return;
  const ip = clientIpFrom((n) => request.headers.get(n)) ?? "unknown";
  const country = request.headers.get("cf-ipcountry") ?? request.headers.get("x-country") ?? null;
  db.podcastDownload
    .create({
      data: {
        episodeId,
        day: downloadDay(new Date()),
        app: podcastAppFrom(request.headers.get("user-agent")),
        country,
        ipHash: hashIp(ip),
      },
    })
    .catch((e: { code?: string }) => {
      if (e?.code !== "P2002") console.error("[podcast] descarga:", e);
    });
}

/** Descargas de los últimos `days` días, por episodio y por app. */
export async function downloadStats(episodeIds: string[], days = 30) {
  const since = new Date(Date.now() - days * 86400e3);
  const rows = await db.podcastDownload.findMany({
    where: { episodeId: { in: episodeIds }, createdAt: { gte: since }, app: { not: "bot" } },
    select: { episodeId: true, app: true },
  });
  const byEpisode: Record<string, number> = {};
  const byApp: Record<string, number> = {};
  for (const r of rows) {
    byEpisode[r.episodeId] = (byEpisode[r.episodeId] ?? 0) + 1;
    byApp[r.app] = (byApp[r.app] ?? 0) + 1;
  }
  return { total: rows.length, byEpisode, byApp };
}

export const formatDuration = (sec: number | null | undefined) => {
  if (!sec) return "";
  const h = Math.floor(sec / 3600);
  const m = Math.floor((sec % 3600) / 60);
  return h ? `${h} h ${m} min` : `${m} min`;
};

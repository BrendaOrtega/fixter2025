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
import { imageSize } from "~/lib/podcast/image-size";
import { canModerate } from "~/.server/services/wall.server";
import type { PodcastEpisode, PodcastShow } from "@prisma/client";

export const SITE = "https://www.fixtergeek.com";

/** Las ligas firmadas del enclosure viven 6 h: alcanza para bajar un episodio largo. */
export const MEDIA_URL_TTL = 6 * 3600;

/**
 * Un show vive dentro de su comunidad (2-dic-2026): `/comunidad/:club/podcast/:show`. El slug del
 * show sigue siendo único en todo el sitio, así las URLs viejas `/podcast/:show/…` saben a dónde ir.
 */
export type ShowRef = { club: string; slug: string };

export const showPath = (r: ShowRef) => `/comunidad/${r.club}/podcast/${r.slug}`;
export const episodePath = (r: ShowRef, epSlug: string) => `${showPath(r)}/${epSlug}`;
export const showUrl = (r: ShowRef) => `${SITE}${showPath(r)}`;
export const feedUrl = (r: ShowRef) => `${showUrl(r)}/feed.xml`;
/** `?v=` cambia con cada edición del show: así las apps y las redes vuelven a pedir la imagen. */
const version = (updatedAt: Date) => updatedAt.getTime().toString(36);
export const coverUrl = (r: ShowRef, show: Pick<PodcastShow, "updatedAt">) =>
  `${showUrl(r)}/cover.jpg?v=${version(show.updatedAt)}`;
export const ogImageUrl = (r: ShowRef, show: Pick<PodcastShow, "updatedAt">) =>
  `${showUrl(r)}/og.jpg?v=${version(show.updatedAt)}`;
export const episodeUrl = (r: ShowRef, epSlug: string) => `${SITE}${episodePath(r, epSlug)}`;
export const mediaUrl = (r: ShowRef, epSlug: string) => `${episodeUrl(r, epSlug)}/media.mp4`;
export const thumbPath = (r: ShowRef, epSlug: string) => `${episodePath(r, epSlug)}/thumb.jpg`;

/** Llaves en Tigris (sin el prefijo `fixtergeek/` que pone `getReadURL`). */
export const podcastKeys = {
  cover: (showSlug: string) => `podcast/${showSlug}/cover.jpg`,
  og: (showSlug: string) => `podcast/${showSlug}/og.jpg`,
  media: (showSlug: string, epSlug: string) => `podcast/${showSlug}/${epSlug}/media.mp4`,
  thumb: (showSlug: string, epSlug: string) => `podcast/${showSlug}/${epSlug}/thumb.jpg`,
  transcript: (showSlug: string, epSlug: string) => `podcast/${showSlug}/${epSlug}/transcript.vtt`,
};

export const signedRead = (key: string, ttl = MEDIA_URL_TTL) => getReadURL(key, ttl);

/**
 * El show `showSlug` de la comunidad `clubSlug`, con sus episodios (del más nuevo al más viejo).
 * `null` si la comunidad no existe, está apagada o el show es de otra comunidad.
 */
export async function getClubShow(clubSlug: string, showSlug: string) {
  const community = await db.community.findFirst({
    where: { slug: clubSlug, isActive: true },
    select: { id: true, slug: true, name: true, ownerId: true },
  });
  if (!community) return null;
  const show = await db.podcastShow.findUnique({
    where: { slug: showSlug },
    include: { episodes: { orderBy: { publishAt: "desc" } } },
  });
  if (!show || show.communityId !== community.id) return null;
  return { community, show, ref: { club: community.slug, slug: show.slug } satisfies ShowRef };
}

/** Lo mismo que `getClubShow`, pero corta con 404 si no existe. */
export async function requireClubShow(clubSlug: string, showSlug: string) {
  const found = await getClubShow(clubSlug, showSlug);
  if (!found) throw new Response("Podcast no encontrado", { status: 404 });
  return found;
}

/** El slug de la comunidad de cada show, para armar sus URLs en listas (sitemap, llms.txt, /podcast). */
export async function clubSlugsFor(shows: Pick<PodcastShow, "communityId">[]) {
  const ids = [...new Set(shows.map((s) => s.communityId))];
  const communities = await db.community.findMany({
    where: { id: { in: ids }, isActive: true },
    select: { id: true, slug: true, name: true, unlisted: true },
  });
  return new Map(communities.map((c) => [c.id, c]));
}

/** Los shows de una comunidad con su último episodio publicado, para la página del club. */
export async function listClubShows(communityId: string) {
  const shows = await db.podcastShow.findMany({
    where: { communityId },
    include: { episodes: true },
    orderBy: { createdAt: "asc" },
  });
  return shows;
}

/** Episodios que ya se ven en público (listos y con la hora cumplida). */
export function visibleEpisodes(episodes: PodcastEpisode[], now = new Date()) {
  return publishedEpisodes(
    episodes.filter((e) => e.mediaKey && e.mediaBytes && e.durationSec),
    now
  );
}

export function renderFeed(ref: ShowRef, show: PodcastShow & { episodes: PodcastEpisode[] }, now = new Date()) {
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
      show: showUrl(ref),
      feed: feedUrl(ref),
      cover: coverUrl(ref, show),
      episodePage: (e) => episodeUrl(ref, e.slug),
      media: (e) => mediaUrl(ref, e.slug),
      thumb: (e) => (e.thumbnailKey ? `${episodeUrl(ref, e.slug)}/thumb.jpg` : null),
      chapters: (e) => (parseChapters(e.description).length ? `${episodeUrl(ref, e.slug)}/chapters.json` : null),
      transcript: (e) => (e.transcriptKey ? `${episodeUrl(ref, e.slug)}/transcript.vtt` : null),
    },
    now
  );
}

/**
 * Quién administra los podcasts de un club: el dueño de la comunidad o un ADMIN. La guardia es por
 * comunidad, no por show: cualquier anfitrión crea y administra los suyos sin pedírnoslo.
 */
export function canManageClubPodcasts(
  user: { id: string; role?: string | null } | null,
  community: { ownerId: string }
) {
  return canModerate(user, community);
}

/** Guardia del panel: redirige al login o corta con 403 si no administra el club. */
export async function requireShowManager(request: Request, clubSlug: string, showSlug: string) {
  const user = await getUserOrNull(request);
  if (!user) throw redirect(`/login?next=${encodeURIComponent(`/comunidad/${clubSlug}/podcast/${showSlug}/admin`)}`);
  const found = await getClubShow(clubSlug, showSlug);
  if (!found) throw data("Podcast no encontrado", { status: 404 });
  if (!canManageClubPodcasts(user, found.community)) {
    throw data("Sólo el anfitrión de la comunidad administra este podcast.", { status: 403 });
  }
  return { user, ...found };
}

/**
 * Sirve una imagen de Tigris con 200 y los bytes directos (sin redirect a una liga que caduca):
 * Facebook, WhatsApp, X, Apple y los crawlers guardan la URL estable de FixterGeek.
 */
export async function streamImage(key: string, request: Request) {
  const upstream = await fetch(await signedRead(key, 300));
  if (!upstream.ok || !upstream.body) {
    await upstream.body?.cancel();
    throw new Response("Imagen no encontrada", { status: 404 });
  }
  const headers = new Headers({
    "Content-Type": upstream.headers.get("content-type") || (key.endsWith(".png") ? "image/png" : "image/jpeg"),
    "Cache-Control": "public, max-age=86400",
    "x-content-type-options": "nosniff",
  });
  const length = upstream.headers.get("content-length");
  if (length) headers.set("Content-Length", length);
  if (request.method === "HEAD") {
    await upstream.body.cancel();
    return new Response(null, { status: 200, headers });
  }
  return new Response(upstream.body, { status: 200, headers });
}

/** Ancho y alto de una imagen que ya está en Tigris (sólo baja los primeros 256 KB). */
export async function objectImageSize(key: string) {
  const res = await fetch(await signedRead(key, 300), { headers: { Range: "bytes=0-262143" } });
  if (!res.ok) return null;
  return imageSize(new Uint8Array(await res.arrayBuffer()));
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

/** Quien conduce el show (el `author` Person del JSON-LD): el del show o el dueño del club. */
export async function hostNameFor(show: Pick<PodcastShow, "hostName" | "author">, ownerId: string) {
  if (show.hostName?.trim()) return show.hostName.trim();
  const fallback = show.author;
  const owner = await db.user.findUnique({ where: { id: ownerId }, select: { displayName: true, username: true } });
  return owner?.displayName?.trim() || owner?.username?.trim() || fallback;
}

/**
 * Alta del primer videopodcast alojado en FixterGeek: «Usando Ghosty IA» (2-dic-2026).
 * Sube a Tigris la portada, la imagen para compartir (1200×630), los MP4 de los segmentos 1 y 3 del taller Anti-Factory y sus
 * miniaturas, y crea el show y los 2 episodios programados (3 y 6 de diciembre, 10:00 CDMX).
 *
 *   npx tsx --env-file=.env scripts/podcast-seed-usando-ghosty.mts --dry-run   # sólo muestra
 *   npx tsx --env-file=.env scripts/podcast-seed-usando-ghosty.mts             # sube y escribe
 *
 * Es idempotente: si un archivo ya está en Tigris con el mismo tamaño, no lo vuelve a subir.
 *
 * El show vive en la comunidad del Club de Agentes de IA: /comunidad/club-de-agentes/podcast/usando-ghosty-ia.
 * La imagen OG sale de `videopodcast/arte/og/og.html` (el arte de la portada en horizontal):
 *   chrome --headless --window-size=1200,630 --force-device-scale-factor=1 --screenshot=og.png og.html
 */
import { execFileSync } from "node:child_process";
import { existsSync, mkdtempSync, readFileSync, statSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { db } from "../app/.server/db";
import { getPutFileUrl } from "../app/.server/tigrs";
import { feedUrl, objectBytes, podcastKeys } from "../app/.server/podcast.server";
import { imageSize } from "../app/lib/podcast/image-size";
import { OG_IMAGE_SIZE } from "../app/lib/podcast/seo";
import { podcastGuidFor } from "../app/lib/podcast/guid";

const dryRun = process.argv.includes("--dry-run");
const ROOT = new URL("../videos/taller-anti-factory-1dic/", import.meta.url).pathname;
const SHOW_SLUG = "usando-ghosty-ia";
const CLUB_SLUG = "club-de-agentes";

const SHOW = {
  slug: SHOW_SLUG,
  title: "Usando Ghosty IA",
  description:
    "Videopodcast de FixterGeek sobre cómo trabajar con agentes de IA en la vida real: Héctor «bliss» y Brenda construyen software, lanzan anuncios y atienden clientes con Ghosty, y te enseñan el método paso a paso. Cada episodio sale de una sesión en vivo del Club de Agentes de IA.",
  author: "FixterGeek",
  hostName: "Héctor Bliss",
  category: "Technology",
  spotifyUrl: "https://creators.spotify.com/home/show/7E7hJcl2Ql3xwADzuYwS3F",
};

const EPISODES = [
  {
    slug: "anti-factory",
    number: 1,
    publishAt: new Date("2026-12-03T16:00:00Z"), // 10:00 CDMX
    media: "segmentos/seg1/renders/segmento-1-anti-factory.mp4",
    text: "segmentos/seg1/renders/youtube.txt",
    thumb: "videopodcast/arte/thumbs/seg1.png",
  },
  {
    slug: "anuncio-de-meta-con-un-agente",
    number: 2,
    publishAt: new Date("2026-12-06T16:00:00Z"), // 10:00 CDMX
    media: "segmentos/seg3/renders/segmento-3-anuncio-meta.mp4",
    text: "segmentos/seg3/renders/youtube.txt",
    thumb: "videopodcast/arte/thumbs/seg3.png",
  },
];

/** Título y descripción salen del `youtube.txt` (bloques TÍTULO y DESCRIPCIÓN). */
function readYoutubeTxt(path: string) {
  const raw = readFileSync(path, "utf8");
  const title = raw.match(/TÍTULO\n([^\n]+)/)?.[1]?.trim();
  const description = raw.match(/DESCRIPCIÓN\n([\s\S]*?)\n\s*ETIQUETAS/)?.[1]?.trim();
  if (!title || !description) throw new Error(`No pude leer título y descripción de ${path}`);
  return { title, description };
}

const durationOf = (file: string) =>
  Math.round(
    Number(
      execFileSync("ffprobe", ["-v", "error", "-show_entries", "format=duration", "-of", "csv=p=0", file]).toString().trim()
    )
  );

/** Ancho y alto del video (para `og:video:width/height`). */
const sizeOf = (file: string) => {
  const [width, height] = execFileSync("ffprobe", [
    "-v", "error", "-select_streams", "v:0", "-show_entries", "stream=width,height", "-of", "csv=p=0", file,
  ])
    .toString()
    .trim()
    .split(",")
    .map(Number);
  return { mediaWidth: width || null, mediaHeight: height || null };
};

const tmp = mkdtempSync(join(tmpdir(), "podcast-seed-"));
/** PNG → JPG con sips (Apple y las apps prefieren JPG; la portada queda de 3000 px). */
function toJpeg(png: string, name: string) {
  const out = join(tmp, name);
  execFileSync("sips", ["-s", "format", "jpeg", "-s", "formatOptions", "88", png, "--out", out], { stdio: "ignore" });
  return out;
}

/**
 * Las apps y los navegadores empiezan a reproducir sin bajar todo sólo si el `moov` va al inicio
 * (faststart). Si el MP4 lo trae al final, se remuxea a una copia temporal sin recodificar.
 */
function faststart(file: string, name: string) {
  // Sólo los primeros 256 KB: ahí está el `moov` cuando el MP4 ya viene con faststart.
  const head = execFileSync("head", ["-c", "262144", file]);
  const moov = head.indexOf("moov");
  const mdat = head.indexOf("mdat");
  if (moov !== -1 && (mdat === -1 || moov < mdat)) return file;
  const out = join(tmp, name);
  console.log(`  ⟳ faststart: remuxeo ${name} (sin recodificar)`);
  execFileSync("ffmpeg", ["-v", "error", "-y", "-i", file, "-c", "copy", "-movflags", "+faststart", out]);
  return out;
}

/** Sube con PUT firmado (curl hace streaming: el MP4 de 777 MB no pasa por memoria). */
async function upload(file: string, key: string, contentType: string) {
  const size = statSync(file).size;
  const current = await objectBytes(key).catch(() => 0);
  if (current === size) {
    console.log(`  = ya está en Tigris: ${key} (${(size / 1e6).toFixed(1)} MB)`);
    return size;
  }
  console.log(`  ↑ ${key} (${(size / 1e6).toFixed(1)} MB)${dryRun ? " [dry-run]" : ""}`);
  if (dryRun) return size;
  const url = await getPutFileUrl(key);
  execFileSync("curl", ["--fail", "-sS", "-X", "PUT", "-H", `Content-Type: ${contentType}`, "-T", file, url], {
    stdio: ["ignore", "ignore", "inherit"],
  });
  const uploaded = await objectBytes(key);
  if (uploaded !== size) throw new Error(`Tigris reporta ${uploaded} bytes para ${key}; se esperaban ${size}`);
  return size;
}

// `club` es la comunidad (su id va a `communityId`); el dueño del show es el dueño del club.
const club = await db.community.findUnique({
  where: { slug: CLUB_SLUG },
  select: { id: true, ownerId: true, owner: { select: { email: true } } },
});
if (!club) throw new Error("No existe el Club de Agentes de IA");
const ref = { club: CLUB_SLUG, slug: SHOW_SLUG };

console.log(`${dryRun ? "DRY-RUN · " : ""}Show ${SHOW.title} → ${feedUrl(ref)}`);
const cover = toJpeg(join(ROOT, "videopodcast/arte/spotify/cover.png"), "cover.jpg");
await upload(cover, podcastKeys.cover(SHOW_SLUG), "image/jpeg");
const og = toJpeg(join(ROOT, "videopodcast/arte/og/og.png"), "og.jpg");
const ogSize = imageSize(readFileSync(og));
if (ogSize?.width !== OG_IMAGE_SIZE.width || ogSize?.height !== OG_IMAGE_SIZE.height) {
  throw new Error(`La imagen OG mide ${ogSize?.width}×${ogSize?.height}; debe medir 1200×630`);
}
await upload(og, podcastKeys.og(SHOW_SLUG), "image/jpeg");

const showData = {
  ...SHOW,
  ownerEmail: club.owner.email,
  ownerId: club.ownerId,
  communityId: club.id,
  coverKey: podcastKeys.cover(SHOW_SLUG),
  ogImageKey: podcastKeys.og(SHOW_SLUG),
};
// `podcast:guid` se fija al crear y no cambia nunca, aunque el feed se mude de URL.
const show = dryRun
  ? null
  : await db.podcastShow.upsert({
      where: { slug: SHOW_SLUG },
      create: { ...showData, podcastGuid: podcastGuidFor(feedUrl(ref)) },
      update: showData,
    });

for (const ep of EPISODES) {
  const source = join(ROOT, ep.media);
  if (!existsSync(source)) throw new Error(`Falta ${source}`);
  const media = faststart(source, `${ep.slug}.mp4`);
  const { title, description } = readYoutubeTxt(join(ROOT, ep.text));
  const durationSec = durationOf(media);
  console.log(`\nEpisodio ${ep.number}: ${title}\n  ${ep.publishAt.toISOString()} · ${durationSec} s`);
  const mediaBytes = await upload(media, podcastKeys.media(SHOW_SLUG, ep.slug), "video/mp4");
  await upload(toJpeg(join(ROOT, ep.thumb), `${ep.slug}.jpg`), podcastKeys.thumb(SHOW_SLUG, ep.slug), "image/jpeg");
  if (!show) continue;
  const data = {
    title,
    description,
    mediaKey: podcastKeys.media(SHOW_SLUG, ep.slug),
    mediaBytes,
    durationSec,
    ...sizeOf(media),
    thumbnailKey: podcastKeys.thumb(SHOW_SLUG, ep.slug),
    season: 1,
    number: ep.number,
    publishAt: ep.publishAt,
    status: "ready",
  };
  await db.podcastEpisode.upsert({
    where: { showId_slug: { showId: show.id, slug: ep.slug } },
    create: { ...data, showId: show.id, slug: ep.slug, guid: `fixtergeek-${SHOW_SLUG}-${ep.slug}` },
    update: data,
  });
  console.log("  ✓ episodio guardado");
}

console.log(dryRun ? "\nDry-run: no se subió ni se escribió nada." : `\n✓ Listo. Feed: ${feedUrl(ref)}`);
await db.$disconnect();

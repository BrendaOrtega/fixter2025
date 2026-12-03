// `/comunidad/:slug/podcast/:show/admin/upload`: el panel pide aquí la liga firmada (PUT directo a Tigris, hasta
// 5 GB) y avisa cuando terminó de subir. Responde JSON; sólo para quien administra el show.
import type { Route } from "./+types/comunidad.$slug.podcast.$show.admin.upload";
import { db } from "~/.server/db";
import { getPutFileUrl } from "~/.server/tigrs";
import { objectBytes, objectImageSize, podcastKeys, requireShowManager } from "~/.server/podcast.server";
import { OG_IMAGE_SIZE, THUMB_SIZE } from "~/lib/podcast/seo";

type Kind = "media" | "thumb" | "transcript" | "cover" | "og";
const KINDS: Kind[] = ["media", "thumb", "transcript", "cover", "og"];
const SHOW_LEVEL: Kind[] = ["cover", "og"];

export const action = async ({ request, params }: Route.ActionArgs) => {
  const { show } = await requireShowManager(request, params.slug, params.show);
  const form = await request.formData();
  const kind = String(form.get("kind")) as Kind;
  if (!KINDS.includes(kind)) return Response.json({ error: "Tipo de archivo desconocido." }, { status: 400 });
  const ep = SHOW_LEVEL.includes(kind) ? null : show.episodes.find((e) => e.id === String(form.get("episodeId")));
  if (!SHOW_LEVEL.includes(kind) && !ep) return Response.json({ error: "No encontré el episodio." }, { status: 404 });

  const key =
    kind === "cover"
      ? podcastKeys.cover(show.slug)
      : kind === "og"
        ? podcastKeys.og(show.slug)
        : kind === "media"
        ? podcastKeys.media(show.slug, ep!.slug)
        : kind === "thumb"
          ? podcastKeys.thumb(show.slug, ep!.slug)
          : podcastKeys.transcript(show.slug, ep!.slug);

  if (form.get("intent") === "upload-url") return Response.json({ putUrl: await getPutFileUrl(key) });
  if (form.get("intent") !== "upload-done") return Response.json({ error: "Acción desconocida." }, { status: 400 });

  // El navegador terminó de subir: se guarda la llave y, para el video, los bytes y la duración.
  // `og:image:width/height` declaran medidas fijas: se revisa la imagen real que llegó a Tigris.
  const exact = kind === "og" ? OG_IMAGE_SIZE : kind === "thumb" ? THUMB_SIZE : null;
  if (exact) {
    const size = await objectImageSize(key);
    if (!size || size.width !== exact.width || size.height !== exact.height) {
      const got = size ? `${size.width}×${size.height}` : "un formato que no es JPEG ni PNG";
      return Response.json({ error: `La imagen mide ${got}; súbela de ${exact.width}×${exact.height} px.` });
    }
  }
  if (kind === "og") {
    await db.podcastShow.update({ where: { id: show.id }, data: { ogImageKey: key } });
    return Response.json({ ok: "La imagen para compartir quedó guardada." });
  }
  if (kind === "cover") {
    await db.podcastShow.update({ where: { id: show.id }, data: { coverKey: key } });
    return Response.json({ ok: "La portada quedó guardada." });
  }
  if (kind === "media") {
    const bytes = await objectBytes(key);
    if (!bytes) return Response.json({ error: "El video no llegó a Tigris; vuelve a subirlo." });
    const durationSec = Math.round(Number(form.get("durationSec") ?? 0));
    await db.podcastEpisode.update({
      where: { id: ep!.id },
      data: {
        mediaKey: key,
        mediaBytes: bytes,
        durationSec: durationSec || ep!.durationSec,
        mediaWidth: Math.round(Number(form.get("width") ?? 0)) || null,
        mediaHeight: Math.round(Number(form.get("height") ?? 0)) || null,
      },
    });
    return Response.json({ ok: `El video quedó arriba (${Math.round(bytes / 1e6)} MB).` });
  }
  await db.podcastEpisode.update({
    where: { id: ep!.id },
    data: kind === "thumb" ? { thumbnailKey: key } : { transcriptKey: key },
  });
  return Response.json({ ok: kind === "thumb" ? "La miniatura quedó guardada." : "La transcripción quedó guardada." });
};

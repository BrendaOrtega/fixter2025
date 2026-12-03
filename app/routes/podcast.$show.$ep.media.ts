// `/podcast/:show/:ep/media.mp4`: el enclosure del feed. Anota la descarga (sin esperar) y
// redirige con 302 a una liga firmada de Tigris por 6 h; Tigris contesta el `Range` con 206.
// Un HEAD se contesta aquí mismo: la liga firmada sólo vale para GET.
import type { Route } from "./+types/podcast.$show.$ep.media";
import { db } from "~/.server/db";
import { recordDownload, signedRead } from "~/.server/podcast.server";
import { isPublished } from "~/lib/podcast/feed";

export const loader = async ({ params, request }: Route.LoaderArgs) => {
  const show = await db.podcastShow.findUnique({ where: { slug: params.show }, select: { id: true } });
  const ep = show
    ? await db.podcastEpisode.findUnique({ where: { showId_slug: { showId: show.id, slug: params.ep } } })
    : null;
  if (!ep?.mediaKey || !isPublished(ep, new Date())) throw new Response("Episodio no encontrado", { status: 404 });

  if (request.method === "HEAD") {
    return new Response(null, {
      status: 200,
      headers: {
        "Content-Type": "video/mp4",
        "Content-Length": String(Math.round(ep.mediaBytes ?? 0)),
        "Accept-Ranges": "bytes",
      },
    });
  }

  recordDownload(ep.id, request);
  return new Response(null, {
    status: 302,
    headers: { Location: await signedRead(ep.mediaKey), "Cache-Control": "no-store" },
  });
};

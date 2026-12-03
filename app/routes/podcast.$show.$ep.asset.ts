// Archivos de apoyo de un episodio: `thumb.jpg` (302 firmado), `transcript.vtt` (302 firmado) y
// `chapters.json` (JSON de Podcasting 2.0 a partir de la descripción).
import type { Route } from "./+types/podcast.$show.$ep.asset";
import { db } from "~/.server/db";
import { signedRead } from "~/.server/podcast.server";
import { isPublished } from "~/lib/podcast/feed";
import { chaptersJson, parseChapters } from "~/lib/podcast/chapters";

export const loader = async ({ params }: Route.LoaderArgs) => {
  const show = await db.podcastShow.findUnique({ where: { slug: params.show }, select: { id: true } });
  const ep = show
    ? await db.podcastEpisode.findUnique({ where: { showId_slug: { showId: show.id, slug: params.ep } } })
    : null;
  if (!ep || !isPublished(ep, new Date())) throw new Response("Episodio no encontrado", { status: 404 });

  const redirectTo = async (key: string | null) => {
    if (!key) throw new Response("No existe", { status: 404 });
    return new Response(null, {
      status: 302,
      headers: { Location: await signedRead(key, 24 * 3600), "Cache-Control": "public, max-age=3600" },
    });
  };

  switch (params.asset) {
    case "thumb.jpg":
      return redirectTo(ep.thumbnailKey);
    case "transcript.vtt":
      return redirectTo(ep.transcriptKey);
    case "chapters.json": {
      const chapters = parseChapters(ep.description);
      if (!chapters.length) throw new Response("Sin capítulos", { status: 404 });
      return new Response(JSON.stringify(chaptersJson(chapters)), {
        headers: { "Content-Type": "application/json+chapters; charset=utf-8", "Cache-Control": "public, max-age=300" },
      });
    }
    default:
      throw new Response("No existe", { status: 404 });
  }
};

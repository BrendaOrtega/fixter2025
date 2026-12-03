// Archivos de apoyo de un episodio: `thumb.jpg` (200 con los bytes directos: es el og:image del
// episodio y las redes guardan la URL), `transcript.vtt` (302 firmado) y
// `chapters.json` (JSON de Podcasting 2.0 a partir de la descripción).
import type { Route } from "./+types/comunidad.$slug.podcast.$show.$ep.asset";
import { requireClubShow, signedRead, streamImage } from "~/.server/podcast.server";
import { isPublished } from "~/lib/podcast/feed";
import { chaptersJson, parseChapters } from "~/lib/podcast/chapters";

export const loader = async ({ params, request }: Route.LoaderArgs) => {
  const { show } = await requireClubShow(params.slug, params.show);
  const ep = show.episodes.find((e) => e.slug === params.ep);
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
      if (!ep.thumbnailKey) throw new Response("No existe", { status: 404 });
      return streamImage(ep.thumbnailKey, request);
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

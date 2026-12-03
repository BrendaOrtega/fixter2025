// `/comunidad/:slug/podcast/:show/feed.xml`: el feed RSS en video que leen Apple Podcasts, Spotify y
// las demás apps. El feed de antes (`/podcast/:show/feed.xml`) responde 301 aquí; como Apple todavía
// no lo tenía dado de alta, no hace falta `<itunes:new-feed-url>`.
//
// Episodios sólo para miembros (pendiente): entrarían en un feed privado por miembro,
// `…/feed.xml?token=<token del miembro>`, que valide la membresía vigente del club y agregue los
// episodios privados; las apps lo suscriben como feed propio de esa persona (como Patreon o Supercast).
import type { Route } from "./+types/comunidad.$slug.podcast.$show.feed";
import { renderFeed, requireClubShow } from "~/.server/podcast.server";

export const loader = async ({ params }: Route.LoaderArgs) => {
  const { show, ref } = await requireClubShow(params.slug, params.show);
  return new Response(renderFeed(ref, show), {
    headers: {
      "Content-Type": "application/rss+xml; charset=utf-8",
      "Cache-Control": "public, max-age=300",
      "x-content-type-options": "nosniff",
    },
  });
};

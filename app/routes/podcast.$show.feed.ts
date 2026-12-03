// `/podcast/:show/feed.xml`: el feed RSS en video que leen Apple Podcasts, Spotify y las demás apps.
import type { Route } from "./+types/podcast.$show.feed";
import { getShowWithEpisodes, renderFeed } from "~/.server/podcast.server";

export const loader = async ({ params }: Route.LoaderArgs) => {
  const show = await getShowWithEpisodes(params.show);
  if (!show) throw new Response("Podcast no encontrado", { status: 404 });
  return new Response(renderFeed(show), {
    headers: {
      "Content-Type": "application/rss+xml; charset=utf-8",
      "Cache-Control": "public, max-age=300",
      "x-content-type-options": "nosniff",
    },
  });
};

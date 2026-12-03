// `/podcast/:show/cover.jpg`: la portada del show. El bucket es privado, así que se redirige a
// una liga firmada de Tigris.
import type { Route } from "./+types/podcast.$show.cover";
import { getShow, signedRead } from "~/.server/podcast.server";

export const loader = async ({ params }: Route.LoaderArgs) => {
  const show = await getShow(params.show);
  if (!show?.coverKey) throw new Response("Sin portada", { status: 404 });
  return new Response(null, {
    status: 302,
    headers: { Location: await signedRead(show.coverKey, 24 * 3600), "Cache-Control": "public, max-age=3600" },
  });
};

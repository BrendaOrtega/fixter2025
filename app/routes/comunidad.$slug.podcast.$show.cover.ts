// `/comunidad/:slug/podcast/:show/cover.jpg` (portada cuadrada, la del feed) y `…/og.jpg` (la imagen
// para compartir, 1200×630; si el show no tiene una, cae a la portada). Las dos salen con 200 y los
// bytes directos desde Tigris: Apple, los crawlers y las redes guardan esta URL, y una liga firmada
// caduca.
import type { Route } from "./+types/comunidad.$slug.podcast.$show.cover";
import { requireClubShow, streamImage } from "~/.server/podcast.server";

export const loader = async ({ params, request }: Route.LoaderArgs) => {
  const { show } = await requireClubShow(params.slug, params.show);
  const wantsOg = new URL(request.url).pathname.endsWith("/og.jpg");
  const key = (wantsOg && show.ogImageKey) || show.coverKey;
  if (!key) throw new Response("Sin portada", { status: 404 });
  return streamImage(key, request);
};

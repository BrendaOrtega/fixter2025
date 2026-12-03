// `/podcast/:show/…` (las URLs de antes del 2-dic-2026): cada show ahora vive dentro de su
// comunidad, así que se responde 301 a `/comunidad/:club/podcast/:show/…`, el feed incluido.
// `/podcast/nuevo?comunidad=<slug>` va a `/comunidad/<slug>/podcast/nuevo`.
import { redirect } from "react-router";
import type { Route } from "./+types/podcast.legacy";
import { db } from "~/.server/db";

export const loader = async ({ params, request }: Route.LoaderArgs) => {
  const url = new URL(request.url);
  const [showSlug, ...rest] = (params["*"] ?? "").split("/").filter(Boolean);
  if (!showSlug) throw redirect("/podcast", 301);
  if (showSlug === "nuevo") {
    const club = url.searchParams.get("comunidad");
    throw redirect(club ? `/comunidad/${encodeURIComponent(club)}/podcast/nuevo` : "/podcast", 301);
  }
  const show = await db.podcastShow.findUnique({ where: { slug: showSlug }, select: { communityId: true } });
  const club = show
    ? await db.community.findUnique({ where: { id: show.communityId }, select: { slug: true } })
    : null;
  if (!club) throw new Response("Podcast no encontrado", { status: 404 });
  const tail = rest.length ? `/${rest.join("/")}` : "";
  throw redirect(`/comunidad/${club.slug}/podcast/${showSlug}${tail}${url.search}`, 301);
};

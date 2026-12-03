// `/podcast`: directorio público de los videopodcasts de todas las comunidades de FixterGeek. Cada
// show vive dentro de su club (`/comunidad/:slug/podcast/:show`); aquí sólo se descubren.
import { Link } from "react-router";
import type { Route } from "./+types/podcast";
import { db } from "~/.server/db";
import { Footer } from "~/components/Footer";
import getMetaTags from "~/utils/getMetaTags";
import { clubSlugsFor, coverUrl, ogImageUrl, showPath, showUrl, visibleEpisodes } from "~/.server/podcast.server";
import { SITE, breadcrumbJsonLd, directoryJsonLd } from "~/lib/podcast/seo";

const URL_ = `${SITE}/podcast`;

export const loader = async () => {
  const shows = await db.podcastShow.findMany({ include: { episodes: true }, orderBy: { createdAt: "asc" } });
  const clubs = await clubSlugsFor(shows);
  // Sólo los shows de comunidades activas y públicas (las `unlisted` se comparten por liga).
  const listed = shows.flatMap((s) => {
    const club = clubs.get(s.communityId);
    return club && !club.unlisted ? [{ show: s, club }] : [];
  });
  return {
    shows: listed.map(({ show: s, club }) => {
      const ref = { club: club.slug, slug: s.slug };
      return {
        slug: s.slug,
        title: s.title,
        club: club.name,
        path: showPath(ref),
        url: showUrl(ref),
        cover: s.coverKey ? coverUrl(ref, s) : null,
        og: s.ogImageKey ? ogImageUrl(ref, s) : null,
        episodeCount: visibleEpisodes(s.episodes).length,
      };
    }),
  };
};

export const meta = ({ data }: Route.MetaArgs) => [
  ...getMetaTags({
    title: "Videopodcasts de la comunidad | FixterGeek",
    description:
      "Escucha y mira los videopodcasts de los clubes de FixterGeek: cada uno con su página, su feed RSS y sus episodios en Spotify y Apple Podcasts.",
    url: URL_,
  }),
  {
    "script:ld+json": directoryJsonLd(
      (data?.shows ?? []).map((s) => ({ name: s.title, url: s.url, image: s.og ?? s.cover }))
    ),
  },
  {
    "script:ld+json": breadcrumbJsonLd([
      { name: "Inicio", url: SITE },
      { name: "Podcast", url: URL_ },
    ]),
  },
];

export default function PodcastIndex({ loaderData }: Route.ComponentProps) {
  return (
    <>
      <main className="mx-auto max-w-6xl px-4 pb-20 pt-32 md:px-[5%] md:pt-40 xl:px-0">
        <p className="text-xs font-semibold uppercase tracking-widest text-[#85DDCB]">Podcasts de la comunidad</p>
        <h1 className="mt-2 text-4xl font-bold text-[#F2F5F4] md:text-5xl">Escucha los videopodcasts de FixterGeek</h1>
        <p className="mt-4 max-w-2xl text-lg text-[#9AA7AA]">
          Cada comunidad puede publicar su propio videopodcast. Lo alojamos en FixterGeek y cada show tiene su feed
          RSS para llegar a Apple Podcasts y Spotify.{" "}
          <Link to="/guides/videopodcast" className="text-[#85DDCB] hover:underline">
            Lee cómo publicar el tuyo.
          </Link>
        </p>
        <ul className="mt-12 grid gap-6 sm:grid-cols-2 lg:grid-cols-3">
          {loaderData.shows.map((s) => (
            <li key={s.slug}>
              <Link
                to={s.path}
                className="block overflow-hidden rounded-3xl border border-[#232D33] bg-[#141B20] transition hover:-translate-y-1 hover:border-[#85DDCB]/50"
              >
                {s.cover && <img src={s.cover} alt={`Portada del videopodcast ${s.title}`} loading="lazy" className="aspect-square w-full object-cover" />}
                <div className="p-5">
                  <p className="text-lg font-semibold text-[#F2F5F4]">{s.title}</p>
                  <p className="text-sm text-[#9AA7AA]">{s.club}</p>
                  <p className="mt-1 text-sm text-[#7C8A8E]">
                    {s.episodeCount === 1 ? "1 episodio publicado" : `${s.episodeCount} episodios publicados`}
                  </p>
                </div>
              </Link>
            </li>
          ))}
        </ul>
      </main>
      <Footer />
    </>
  );
}

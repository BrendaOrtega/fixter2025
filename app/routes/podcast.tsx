// `/podcast`: los videopodcasts de las comunidades de FixterGeek.
import { Link } from "react-router";
import type { Route } from "./+types/podcast";
import { db } from "~/.server/db";
import { Footer } from "~/components/Footer";
import getMetaTags from "~/utils/getMetaTags";
import { coverUrl, visibleEpisodes } from "~/.server/podcast.server";

export const loader = async () => {
  const shows = await db.podcastShow.findMany({ include: { episodes: true }, orderBy: { createdAt: "asc" } });
  return {
    shows: shows.map((s) => ({
      slug: s.slug,
      title: s.title,
      description: s.description,
      cover: s.coverKey ? coverUrl(s) : null,
      episodeCount: visibleEpisodes(s.episodes).length,
    })),
  };
};

export const meta = () =>
  getMetaTags({
    title: "Podcasts de la comunidad | FixterGeek",
    description: "Videopodcasts de las comunidades de FixterGeek, en Spotify, Apple Podcasts y con su propio feed RSS.",
    url: "https://www.fixtergeek.com/podcast",
  });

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
                to={`/podcast/${s.slug}`}
                className="block overflow-hidden rounded-3xl border border-[#232D33] bg-[#141B20] transition hover:-translate-y-1 hover:border-[#85DDCB]/50"
              >
                {s.cover && <img src={s.cover} alt={`Portada de ${s.title}`} className="aspect-square w-full object-cover" />}
                <div className="p-5">
                  <p className="text-lg font-semibold text-[#F2F5F4]">{s.title}</p>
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

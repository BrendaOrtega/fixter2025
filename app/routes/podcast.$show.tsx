// `/podcast/:show`: la página pública del show (portada, plataformas y episodios publicados).
import { Link } from "react-router";
import type { Route } from "./+types/podcast.$show";
import { Footer } from "~/components/Footer";
import { EpisodeVideo, PlatformButtons, publishDate } from "~/components/podcast/PodcastUi";
import getMetaTags from "~/utils/getMetaTags";
import { getUserOrNull } from "~/.server/dbGetters";
import {
  canManageShow,
  coverUrl,
  episodeUrl,
  feedUrl,
  formatDuration,
  getShowWithEpisodes,
  showUrl,
  visibleEpisodes,
} from "~/.server/podcast.server";

export const loader = async ({ params, request }: Route.LoaderArgs) => {
  const show = await getShowWithEpisodes(params.show);
  if (!show) throw new Response("Podcast no encontrado", { status: 404 });
  const user = await getUserOrNull(request);
  const episodes = visibleEpisodes(show.episodes);
  return {
    canManage: await canManageShow(user, show),
    show: {
      slug: show.slug,
      title: show.title,
      description: show.description,
      author: show.author,
      cover: show.coverKey ? coverUrl(show) : null,
      spotifyUrl: show.spotifyUrl,
      appleUrl: show.appleUrl,
      url: showUrl(show.slug),
      feed: feedUrl(show.slug),
    },
    episodes: episodes.map((e) => ({
      slug: e.slug,
      title: e.title,
      summary: e.description.split(/\n{2,}/)[0] ?? "",
      number: e.number,
      publishAt: e.publishAt.toISOString(),
      duration: formatDuration(e.durationSec),
      durationSec: e.durationSec ?? 0,
      thumb: e.thumbnailKey ? `/podcast/${show.slug}/${e.slug}/thumb.jpg` : null,
      media: `/podcast/${show.slug}/${e.slug}/media.mp4`,
      url: episodeUrl(show.slug, e.slug),
    })),
  };
};

export const meta = ({ data }: Route.MetaArgs) => {
  if (!data) return [{ title: "Podcast | FixterGeek" }];
  const { show, episodes } = data;
  const series = {
    "@context": "https://schema.org",
    "@type": "PodcastSeries",
    name: show.title,
    description: show.description,
    url: show.url,
    webFeed: show.feed,
    image: show.cover ?? undefined,
    author: { "@type": "Organization", name: show.author },
    inLanguage: "es-MX",
    episode: episodes.map((e) => ({ "@type": "PodcastEpisode", name: e.title, url: e.url, datePublished: e.publishAt })),
  };
  return [
    ...getMetaTags({
      title: `${show.title} · videopodcast | FixterGeek`,
      description: show.description.slice(0, 160),
      url: show.url,
      image: show.cover ?? undefined,
      imageWidth: 3000,
      imageHeight: 3000,
    }),
    { tagName: "link", rel: "alternate", type: "application/rss+xml", title: show.title, href: show.feed },
    { "script:ld+json": series },
  ];
};

export default function PodcastShowPage({ loaderData }: Route.ComponentProps) {
  const { show, episodes, canManage } = loaderData;
  const [latest, ...rest] = episodes;
  return (
    <>
      <main className="mx-auto max-w-6xl px-4 pb-20 pt-32 md:px-[5%] md:pt-40 xl:px-0">
        <section className="grid items-center gap-10 md:grid-cols-[280px_1fr]">
          {show.cover && (
            <img src={show.cover} alt={`Portada de ${show.title}`} className="mx-auto w-64 rounded-3xl border border-[#232D33] md:w-full" />
          )}
          <div>
            <p className="text-xs font-semibold uppercase tracking-widest text-[#85DDCB]">Videopodcast de la comunidad</p>
            <h1 className="mt-2 text-4xl font-bold text-[#F2F5F4] md:text-5xl">{show.title}</h1>
            <p className="mt-4 max-w-2xl whitespace-pre-line text-lg text-[#9AA7AA]">{show.description}</p>
            <div className="mt-6">
              <PlatformButtons show={show} />
            </div>
            {canManage && (
              <Link to={`/podcast/${show.slug}/admin`} className="mt-4 inline-block text-sm text-[#7C8A8E] underline underline-offset-2 hover:text-[#F2F5F4]">
                Administra este podcast
              </Link>
            )}
          </div>
        </section>

        {!latest && (
          <p className="mt-16 rounded-2xl border border-[#232D33] bg-[#141B20] p-6 text-[#9AA7AA]">
            El primer episodio todavía no se publica. Suscríbete al feed para recibirlo en cuanto salga.
          </p>
        )}

        {latest && (
          <section className="mt-16">
            <h2 className="text-2xl font-bold text-[#F2F5F4]">Último episodio</h2>
            <div className="mt-6 grid gap-6 lg:grid-cols-[1.6fr_1fr]">
              <EpisodeVideo src={latest.media} poster={latest.thumb} title={latest.title} />
              <div>
                <p className="text-sm text-[#7C8A8E]" suppressHydrationWarning>
                  {latest.number ? `Episodio ${latest.number} · ` : ""}
                  {publishDate(latest.publishAt)} · {latest.duration}
                </p>
                <Link to={`/podcast/${show.slug}/${latest.slug}`} className="mt-2 block text-xl font-semibold text-[#F2F5F4] hover:text-[#85DDCB]">
                  {latest.title}
                </Link>
                <p className="mt-3 text-[#9AA7AA]">{latest.summary}</p>
              </div>
            </div>
          </section>
        )}

        {rest.length > 0 && (
          <section className="mt-16">
            <h2 className="text-2xl font-bold text-[#F2F5F4]">Episodios anteriores</h2>
            <ul className="mt-6 grid gap-6 md:grid-cols-2">
              {rest.map((e) => (
                <li key={e.slug}>
                  <Link
                    to={`/podcast/${show.slug}/${e.slug}`}
                    className="block overflow-hidden rounded-2xl border border-[#232D33] bg-[#141B20] transition hover:-translate-y-1 hover:border-[#85DDCB]/50"
                  >
                    {e.thumb && <img src={e.thumb} alt="" loading="lazy" className="aspect-video w-full object-cover" />}
                    <div className="p-5">
                      <p className="text-sm text-[#7C8A8E]" suppressHydrationWarning>
                        {e.number ? `Episodio ${e.number} · ` : ""}
                        {publishDate(e.publishAt)} · {e.duration}
                      </p>
                      <p className="mt-1 text-lg font-semibold text-[#F2F5F4]">{e.title}</p>
                    </div>
                  </Link>
                </li>
              ))}
            </ul>
          </section>
        )}
      </main>
      <Footer />
    </>
  );
}

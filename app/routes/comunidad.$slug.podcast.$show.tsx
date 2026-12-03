// `/comunidad/:slug/podcast/:show`: la página pública de un show del club (portada, plataformas y
// episodios publicados), con su SEO: imagen OG 1200×630, PodcastSeries y BreadcrumbList.
import { Link } from "react-router";
import type { Route } from "./+types/comunidad.$slug.podcast.$show";
import { Footer } from "~/components/Footer";
import { EpisodeVideo, PlatformButtons, publishDate } from "~/components/podcast/PodcastUi";
import getMetaTags from "~/utils/getMetaTags";
import { getUserOrNull } from "~/.server/dbGetters";
import {
  canManageClubPodcasts,
  coverUrl,
  episodePath,
  episodeUrl,
  feedUrl,
  formatDuration,
  hostNameFor,
  ogImageUrl,
  requireClubShow,
  showPath,
  showUrl,
  thumbPath,
  visibleEpisodes,
} from "~/.server/podcast.server";
import { OG_IMAGE_SIZE, SITE, breadcrumbJsonLd, listenLinks, metaDescription, seriesJsonLd } from "~/lib/podcast/seo";

export const loader = async ({ params, request }: Route.LoaderArgs) => {
  const { community, show, ref } = await requireClubShow(params.slug, params.show);
  const [user, host] = await Promise.all([getUserOrNull(request), hostNameFor(show, community.ownerId)]);
  const episodes = visibleEpisodes(show.episodes);
  return {
    canManage: canManageClubPodcasts(user, community),
    club: { slug: community.slug, name: community.name },
    show: {
      slug: show.slug,
      title: show.title,
      description: show.description,
      host,
      category: show.category,
      language: show.language,
      cover: show.coverKey ? coverUrl(ref, show) : null,
      // La imagen para compartir: la OG de 1200×630 o, si no hay, la portada (sin medidas conocidas).
      og: show.ogImageKey ? ogImageUrl(ref, show) : show.coverKey ? coverUrl(ref, show) : null,
      ogIsWide: !!show.ogImageKey,
      spotifyUrl: show.spotifyUrl,
      appleUrl: show.appleUrl,
      feed: feedUrl(ref),
      url: showUrl(ref),
      path: showPath(ref),
    },
    episodes: episodes.map((e) => ({
      slug: e.slug,
      title: e.title,
      summary: e.description.split(/\n{2,}/)[0] ?? "",
      number: e.number,
      publishAt: e.publishAt.toISOString(),
      duration: formatDuration(e.durationSec),
      thumb: e.thumbnailKey ? thumbPath(ref, e.slug) : null,
      media: `${episodePath(ref, e.slug)}/media.mp4`,
      path: episodePath(ref, e.slug),
      url: episodeUrl(ref, e.slug),
    })),
  };
};

export const meta = ({ data }: Route.MetaArgs) => {
  if (!data) return [{ title: "Podcast | FixterGeek" }];
  const { show, episodes } = data;
  const description = metaDescription(show.description);
  const imageAlt = `Portada del videopodcast ${show.title}`;
  return [
    ...getMetaTags({
      title: `${show.title} · videopodcast | FixterGeek`,
      description,
      url: show.url,
      image: show.og ?? undefined,
      imageWidth: show.ogIsWide ? OG_IMAGE_SIZE.width : null,
      imageHeight: show.ogIsWide ? OG_IMAGE_SIZE.height : null,
      imageAlt,
      author: show.host,
    }),
    { tagName: "link", rel: "alternate", type: "application/rss+xml", title: show.title, href: show.feed },
    {
      "script:ld+json": seriesJsonLd({
        name: show.title,
        description: show.description,
        url: show.url,
        feed: show.feed,
        image: show.og ?? `${SITE}/cover.png`,
        author: show.host,
        genre: show.category,
        language: show.language,
        sameAs: listenLinks(show.spotifyUrl, show.appleUrl),
        episodes: episodes.map((e) => ({ name: e.title, url: e.url, datePublished: e.publishAt })),
      }),
    },
    {
      "script:ld+json": breadcrumbJsonLd([
        { name: "Inicio", url: SITE },
        { name: "Podcast", url: `${SITE}/podcast` },
        { name: show.title, url: show.url },
      ]),
    },
  ];
};

export default function PodcastShowPage({ loaderData }: Route.ComponentProps) {
  const { show, episodes, canManage, club } = loaderData;
  const [latest, ...rest] = episodes;
  return (
    <>
      <main className="mx-auto max-w-6xl px-4 pb-20 pt-32 md:px-[5%] md:pt-40 xl:px-0">
        <section className="grid items-center gap-10 md:grid-cols-[280px_1fr]">
          {show.cover && (
            <img src={show.cover} alt={`Portada del videopodcast ${show.title}`} className="mx-auto w-64 rounded-3xl border border-[#232D33] md:w-full" />
          )}
          <div>
            <Link to={`/comunidad/${club.slug}`} className="text-xs font-semibold uppercase tracking-widest text-[#85DDCB] hover:underline">
              Videopodcast de {club.name}
            </Link>
            <h1 className="mt-2 text-4xl font-bold text-[#F2F5F4] md:text-5xl">{show.title}</h1>
            <p className="mt-4 max-w-2xl whitespace-pre-line text-lg text-[#9AA7AA]">{show.description}</p>
            <div className="mt-6">
              <PlatformButtons show={show} />
            </div>
            {canManage && (
              <Link to={`${show.path}/admin`} className="mt-4 inline-block text-sm text-[#7C8A8E] underline underline-offset-2 hover:text-[#F2F5F4]">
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
                <Link to={latest.path} className="mt-2 block text-xl font-semibold text-[#F2F5F4] hover:text-[#85DDCB]">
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
                    to={e.path}
                    className="block overflow-hidden rounded-2xl border border-[#232D33] bg-[#141B20] transition hover:-translate-y-1 hover:border-[#85DDCB]/50"
                  >
                    {e.thumb && <img src={e.thumb} alt={`Miniatura del episodio ${e.title}`} loading="lazy" className="aspect-video w-full object-cover" />}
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

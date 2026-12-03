// `/comunidad/:slug/podcast/:show/:ep`: la página de un episodio, con el reproductor, la descripción
// con capítulos y su SEO: og `video.episode` con el MP4, PodcastEpisode + VideoObject y migas.
import { useRef } from "react";
import { Link } from "react-router";
import type { Route } from "./+types/comunidad.$slug.podcast.$show.$ep";
import { Footer } from "~/components/Footer";
import { EpisodeVideo, PlatformButtons, publishDate } from "~/components/podcast/PodcastUi";
import getMetaTags from "~/utils/getMetaTags";
import {
  episodePath,
  episodeUrl,
  feedUrl,
  formatDuration,
  hostNameFor,
  mediaUrl,
  requireClubShow,
  showPath,
  showUrl,
  thumbPath,
  visibleEpisodes,
} from "~/.server/podcast.server";
import { parseChapters } from "~/lib/podcast/chapters";
import { SITE, THUMB_SIZE, breadcrumbJsonLd, episodeJsonLd, metaDescription } from "~/lib/podcast/seo";

export const loader = async ({ params }: Route.LoaderArgs) => {
  const { community, show, ref } = await requireClubShow(params.slug, params.show);
  const ep = visibleEpisodes(show.episodes).find((e) => e.slug === params.ep);
  if (!ep) throw new Response("Episodio no encontrado", { status: 404 });
  // La descripción sin el bloque de capítulos, que se pinta aparte y con botones.
  const body = ep.description.replace(/\n*Capítulos\n[\s\S]*?(?=\n\n|$)/i, "").trim();
  return {
    show: {
      title: show.title,
      spotifyUrl: show.spotifyUrl,
      appleUrl: show.appleUrl,
      url: showUrl(ref),
      path: showPath(ref),
      feed: feedUrl(ref),
      host: await hostNameFor(show, community.ownerId),
    },
    ep: {
      slug: ep.slug,
      title: ep.title,
      body,
      number: ep.number,
      publishAt: ep.publishAt.toISOString(),
      duration: formatDuration(ep.durationSec),
      durationSec: ep.durationSec ?? 0,
      width: ep.mediaWidth,
      height: ep.mediaHeight,
      thumb: ep.thumbnailKey ? thumbPath(ref, ep.slug) : null,
      media: `${episodePath(ref, ep.slug)}/media.mp4`,
      chapters: parseChapters(ep.description),
      url: episodeUrl(ref, ep.slug),
      mediaUrl: mediaUrl(ref, ep.slug),
    },
  };
};

const clock = (s: number) => {
  const h = Math.floor(s / 3600);
  const m = Math.floor((s % 3600) / 60);
  const sec = String(s % 60).padStart(2, "0");
  return h ? `${h}:${String(m).padStart(2, "0")}:${sec}` : `${m}:${sec}`;
};

export const meta = ({ data }: Route.MetaArgs) => {
  if (!data) return [{ title: "Episodio | FixterGeek" }];
  const { show, ep } = data;
  const thumb = ep.thumb ? `${SITE}${ep.thumb}` : undefined;
  const description = metaDescription(ep.body || ep.title);
  return [
    ...getMetaTags({
      title: `${ep.title} · ${show.title} | FixterGeek`,
      description,
      url: ep.url,
      image: thumb,
      imageWidth: thumb ? THUMB_SIZE.width : undefined,
      imageHeight: thumb ? THUMB_SIZE.height : undefined,
      imageAlt: `Miniatura del episodio «${ep.title}» del videopodcast ${show.title}`,
      type: "video.episode",
      videoUrl: ep.mediaUrl,
      videoWidth: ep.width ?? undefined,
      videoHeight: ep.height ?? undefined,
      videoDuration: ep.durationSec,
      twitterCard: "summary_large_image",
      author: show.host,
      publishedTime: ep.publishAt,
    }),
    { tagName: "link", rel: "alternate", type: "application/rss+xml", title: show.title, href: show.feed },
    ...episodeJsonLd({
      name: ep.title,
      description: metaDescription(ep.body || ep.title, 500),
      url: ep.url,
      mediaUrl: ep.mediaUrl,
      thumbnailUrl: thumb ?? null,
      datePublished: ep.publishAt,
      durationSec: ep.durationSec,
      episodeNumber: ep.number,
      series: { name: show.title, url: show.url },
      author: show.host,
    }).map((ld) => ({ "script:ld+json": ld })),
    {
      "script:ld+json": breadcrumbJsonLd([
        { name: "Inicio", url: SITE },
        { name: "Podcast", url: `${SITE}/podcast` },
        { name: show.title, url: show.url },
        { name: ep.title, url: ep.url },
      ]),
    },
  ];
};

export default function PodcastEpisodePage({ loaderData }: Route.ComponentProps) {
  const { show, ep } = loaderData;
  const wrap = useRef<HTMLDivElement>(null);
  const seek = (t: number) => {
    const video = wrap.current?.querySelector("video");
    if (!video) return;
    video.currentTime = t;
    void video.play();
  };
  return (
    <>
      <main className="mx-auto max-w-5xl px-4 pb-20 pt-32 md:px-[5%] md:pt-40 xl:px-0">
        <Link to={show.path} className="text-sm font-semibold text-[#85DDCB] hover:underline">
          ← {show.title}
        </Link>
        <h1 className="mt-3 text-3xl font-bold text-[#F2F5F4] md:text-4xl">{ep.title}</h1>
        <p className="mt-2 text-sm text-[#7C8A8E]" suppressHydrationWarning>
          {ep.number ? `Episodio ${ep.number} · ` : ""}
          {publishDate(ep.publishAt)} · {ep.duration}
        </p>
        <div ref={wrap} className="mt-6">
          <EpisodeVideo src={ep.media} poster={ep.thumb} title={ep.title} />
        </div>
        <div className="mt-6">
          <PlatformButtons show={show} />
        </div>
        <div className="mt-10 grid gap-10 md:grid-cols-[1.5fr_1fr]">
          <p className="whitespace-pre-line text-[#9AA7AA]">{ep.body}</p>
          {ep.chapters.length > 0 && (
            <div>
              <h2 className="text-lg font-semibold text-[#F2F5F4]">Capítulos</h2>
              <ol className="mt-3 divide-y divide-[#232D33] rounded-2xl border border-[#232D33] bg-[#141B20]">
                {ep.chapters.map((c) => (
                  <li key={c.startTime}>
                    <button type="button" onClick={() => seek(c.startTime)} className="flex w-full gap-3 px-4 py-3 text-left text-sm hover:bg-[#1C252B]">
                      <span className="font-mono text-[#85DDCB]">{clock(c.startTime)}</span>
                      <span className="text-[#F2F5F4]">{c.title}</span>
                    </button>
                  </li>
                ))}
              </ol>
            </div>
          )}
        </div>
      </main>
      <Footer />
    </>
  );
}

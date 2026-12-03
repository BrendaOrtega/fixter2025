// Piezas visuales de los podcasts de la comunidad (páginas públicas, panel y home), con la paleta
// FixterGeek: fondo #0E1317, menta #85DDCB, verde #8DCF6E, tinta #F2F5F4 y gris #7C8A8E.
import { useState } from "react";
import { Link } from "react-router";
import { FaApple, FaRss, FaSpotify } from "react-icons/fa";

export type PlatformLinks = { feed: string; spotifyUrl: string | null; appleUrl: string | null };

const pill =
  "inline-flex items-center gap-2 rounded-full border px-4 py-2 text-sm font-semibold transition hover:-translate-y-0.5";

/** Botones «Escúchalo en Spotify / Apple Podcasts» y la liga del feed RSS. */
export function PlatformButtons({ show, rss = true }: { show: PlatformLinks; rss?: boolean }) {
  return (
    <div className="flex flex-wrap gap-3">
      {show.spotifyUrl && (
        <a href={show.spotifyUrl} target="_blank" rel="noreferrer" className={`${pill} border-[#8DCF6E]/50 bg-[#8DCF6E]/10 text-[#8DCF6E]`}>
          <FaSpotify aria-hidden /> Escúchalo en Spotify
        </a>
      )}
      {show.appleUrl && (
        <a href={show.appleUrl} target="_blank" rel="noreferrer" className={`${pill} border-[#85DDCB]/50 bg-[#85DDCB]/10 text-[#85DDCB]`}>
          <FaApple aria-hidden /> Escúchalo en Apple Podcasts
        </a>
      )}
      {rss && <CopyFeedButton url={show.feed} />}
    </div>
  );
}

/** Copia la liga del feed para pegarla en cualquier app de podcasts. */
export function CopyFeedButton({ url, label = "Copia el feed RSS" }: { url: string; label?: string }) {
  const [copied, setCopied] = useState(false);
  return (
    <a
      href={url}
      onClick={(e) => {
        if (!navigator.clipboard) return;
        e.preventDefault();
        navigator.clipboard.writeText(url).then(() => {
          setCopied(true);
          setTimeout(() => setCopied(false), 2000);
        });
      }}
      className={`${pill} border-[#232D33] bg-[#141B20] text-[#F2F5F4]`}
      title={url}
    >
      <FaRss aria-hidden className="text-[#85DDCB]" /> {copied ? "El feed quedó copiado" : label}
    </a>
  );
}

/** Reproductor de un episodio: `<video>` nativo sobre la ruta pública del MP4 (Range con 206). */
export function EpisodeVideo({ src, poster, title }: { src: string; poster?: string | null; title: string }) {
  return (
    <video
      controls
      preload="metadata"
      playsInline
      poster={poster ?? undefined}
      className="aspect-video w-full rounded-2xl border border-[#232D33] bg-[#141B20]"
      aria-label={title}
    >
      <source src={src} type="video/mp4" />
    </video>
  );
}

export const publishDate = (iso: string) =>
  new Date(iso).toLocaleDateString("es-MX", { day: "numeric", month: "long", year: "numeric", timeZone: "America/Mexico_City" });

export type ClubPodcast = {
  title: string;
  path: string;
  cover: string | null;
  episodeCount: number;
  latest: { title: string; path: string; thumb: string | null; publishAt: string } | null;
};

/** Sección «Podcast» en la página del club: cada show con su último episodio publicado. */
export function ClubPodcasts({ shows, className = "mt-14", title = "Podcast del club" }: { shows: ClubPodcast[]; className?: string; title?: string }) {
  if (!shows.length) return null;
  return (
    <section className={className} id="podcast">
      <h2 className="text-2xl font-bold text-[#F2F5F4] sm:text-3xl">{title}</h2>
      <ul className="mt-6 grid gap-4">
        {shows.map((s) => (
          <li key={s.path} className="grid gap-5 rounded-2xl border border-[#232D33] bg-[#141B20] p-5 sm:grid-cols-[120px_1fr]">
            {s.cover && (
              <Link to={s.path} className="block w-28 sm:w-full">
                <img src={s.cover} alt={`Portada del videopodcast ${s.title}`} loading="lazy" className="w-full rounded-xl" />
              </Link>
            )}
            <div className="min-w-0">
              <Link to={s.path} className="text-lg font-bold text-[#F2F5F4] hover:text-[#85DDCB]">
                {s.title}
              </Link>
              <p className="text-sm text-[#7C8A8E]">
                {s.episodeCount === 1 ? "1 episodio publicado" : `${s.episodeCount} episodios publicados`}
              </p>
              {s.latest && (
                <Link to={s.latest.path} className="mt-3 flex items-center gap-3 rounded-xl border border-[#232D33] p-3 hover:border-[#85DDCB]/60">
                  {s.latest.thumb && (
                    <img src={s.latest.thumb} alt={`Miniatura del episodio ${s.latest.title}`} loading="lazy" className="aspect-video w-28 rounded-lg object-cover" />
                  )}
                  <span className="min-w-0">
                    <span className="block text-xs text-[#7C8A8E]" suppressHydrationWarning>
                      Último episodio · {publishDate(s.latest.publishAt)}
                    </span>
                    <span className="block font-semibold text-[#F2F5F4]">{s.latest.title}</span>
                  </span>
                </Link>
              )}
            </div>
          </li>
        ))}
      </ul>
    </section>
  );
}

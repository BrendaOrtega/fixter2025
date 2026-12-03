// Piezas visuales de los podcasts de la comunidad (páginas públicas, panel y home), con la paleta
// FixterGeek: fondo #0E1317, menta #85DDCB, verde #8DCF6E, tinta #F2F5F4 y gris #7C8A8E.
import { useState } from "react";
import { FaApple, FaRss, FaSpotify } from "react-icons/fa";

export type PlatformLinks = { slug: string; spotifyUrl: string | null; appleUrl: string | null };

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
      {rss && <CopyFeedButton slug={show.slug} />}
    </div>
  );
}

/** Copia la liga del feed para pegarla en cualquier app de podcasts. */
export function CopyFeedButton({ slug, label = "Copia el feed RSS" }: { slug: string; label?: string }) {
  const [copied, setCopied] = useState(false);
  const url = `https://www.fixtergeek.com/podcast/${slug}/feed.xml`;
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

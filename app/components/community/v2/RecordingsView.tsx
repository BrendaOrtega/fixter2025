import { Suspense, useState } from "react";
import { Await, useSearchParams } from "react-router";
import { ClubVideo } from "../ClubVideo";
import { PlayIcon } from "./icons";
import { GlassFolder } from "./GlassFolder";
import { EmptyNote, SectionHead, Tag, Wrap, btnGhost, card, shortDate } from "./ui";
import type { ClubData, ClubRecording } from "./types";
import { ClubPodcasts } from "~/components/podcast/PodcastUi";

// Grabaciones: la más reciente destacada y el resto en cuadrícula con póster y duración. Al dar clic
// se abre arriba el reproductor oficial (ClubVideo pide las URLs firmadas sólo cuando se monta).
// Clasificación (3-dic-2026; carpetas de vidrio desde el 9-dic): temas arriba (como los espacios de Circle o los módulos de Skool)
// y la lista partida por mes, de lo más nuevo a lo más viejo (como el historial de YouTube).

const grid = "grid gap-3.5 sm:grid-cols-2 lg:grid-cols-3";

const STATUS_TAG: Record<string, { label: string; tone: "plain" | "bad" }> = {
  recording: { label: "Grabando", tone: "plain" },
  uploading: { label: "Procesando, puede tardar un rato", tone: "plain" },
  failed: { label: "La subida falló", tone: "bad" },
};

function Poster({ src }: { src: string | null }) {
  const [broken, setBroken] = useState(false);
  if (!src || broken) return null;
  return (
    <img
      src={src}
      alt=""
      loading="lazy"
      onError={() => setBroken(true)}
      className="absolute inset-0 h-full w-full object-cover transition-transform duration-300 group-hover:scale-[1.02] motion-reduce:transition-none"
    />
  );
}

/** «3 h 18 min» o «45 min»: lo que se lee en la etiqueta del póster. */
function duration(minutes: number | null | undefined) {
  if (!minutes) return null;
  const h = Math.floor(minutes / 60);
  const m = minutes % 60;
  return h ? `${h} h${m ? ` ${m} min` : ""}` : `${m} min`;
}

function DurationChip({ minutes }: { minutes: number | null | undefined }) {
  const d = duration(minutes);
  if (!d) return null;
  return (
    <span className="absolute bottom-2 right-2 rounded-md bg-[#0E1317]/85 px-1.5 py-0.5 text-[11px] font-semibold text-[#F2F5F4]">
      {d}
    </span>
  );
}

const monthFmt = new Intl.DateTimeFormat("es-MX", { month: "long", year: "numeric", timeZone: "America/Mexico_City" });

/** «Diciembre 2026»: el encabezado de cada mes (con la hora de CDMX, igual en servidor y cliente). */
function monthLabel(iso: string) {
  const parts = monthFmt.formatToParts(new Date(iso));
  const month = parts.find((p) => p.type === "month")?.value ?? "";
  const year = parts.find((p) => p.type === "year")?.value ?? "";
  return `${month.charAt(0).toUpperCase()}${month.slice(1)} ${year}`;
}

/** Agrupa por mes conservando el orden (la lista ya llega de la más nueva a la más vieja). */
function byMonth<T extends { lead: ClubRecording }>(list: T[]) {
  const groups: { label: string; items: T[] }[] = [];
  for (const r of list) {
    const label = monthLabel(r.lead.endedAt);
    const last = groups[groups.length - 1];
    if (last?.label === label) last.items.push(r);
    else groups.push({ label, items: [r] });
  }
  return groups;
}

// Partes de un mismo evento (10-dic-2026): el en vivo que se cortó en dos grabaciones (mismo `eventId`, o el
// mismo día con el mismo título) y las series «sesión 1/2 · 2/2» del mismo tema van juntas en una sola tarjeta,
// con una fila discreta de partes para saltar entre ellas.
const SERIES_RE = /sesi[oó]n\s*(\d+)\s*\/\s*(\d+)/i;
const dayFmt = new Intl.DateTimeFormat("en-CA", { timeZone: "America/Mexico_City" });

function partKey(r: ClubRecording) {
  const series = r.title.match(SERIES_RE);
  if (series) return `series:${r.topic}:${series[2]}`;
  return r.eventId ? `event:${r.eventId}` : `day:${dayFmt.format(new Date(r.endedAt))}:${r.title}`;
}

type Part = { recording: ClubRecording; label: string };

/** Agrupa conservando el orden de la más reciente; cada grupo trae sus partes en orden cronológico. */
function byEvent(list: ClubRecording[]) {
  const groups = new Map<string, ClubRecording[]>();
  for (const r of list) {
    const k = partKey(r);
    groups.set(k, [...(groups.get(k) ?? []), r]);
  }
  return [...groups.values()].map((items) => {
    const series = items.every((r) => SERIES_RE.test(r.title));
    const ordered = series
      ? [...items].sort((a, b) => Number(a.title.match(SERIES_RE)![1]) - Number(b.title.match(SERIES_RE)![1]))
      : [...items].reverse();
    const parts: Part[] = ordered.map((r, i) => ({
      recording: r,
      label: series ? `Sesión ${r.title.match(SERIES_RE)![1]}` : `Parte ${i + 1}`,
    }));
    return { lead: items[0], parts: items.length > 1 ? parts : [] };
  });
}

/** Partes del mismo evento que la grabación dada (para la fila bajo el reproductor). */
function partsOf(list: ClubRecording[], recording: ClubRecording) {
  return byEvent(list.filter((r) => partKey(r) === partKey(recording)))[0]?.parts ?? [];
}

/** Partes como filas de video (▶ miniatura · «Parte 1» · 21 min): se lee de un vistazo que son videos aparte.
 *  `current` marca la que se está reproduciendo (bajo el reproductor); en la tarjeta no va ninguna marcada. */
function PartsRow({ parts, current, onPlay }: { parts: Part[]; current?: string; onPlay: (id: string) => void }) {
  if (parts.length < 2) return null;
  return (
    <div className="grid gap-1.5 pt-1.5">
      <span className="text-xs font-medium text-[#9AA7AA]">{parts.length} videos de este evento</span>
      <ol className="grid gap-1.5">
        {parts.map(({ recording: r, label }) => {
          const on = r.id === current;
          const ready = r.status === "ready";
          return (
            <li key={r.id}>
              <button
                type="button"
                disabled={!ready}
                aria-current={on ? "true" : undefined}
                aria-label={`Reproducir ${label}`}
                onClick={() => onPlay(r.id)}
                className={`group flex w-full items-center gap-2.5 rounded-lg border p-1.5 pr-3 text-left transition-colors focus-visible:outline focus-visible:outline-2 focus-visible:outline-brand-500 disabled:cursor-default disabled:opacity-50 ${
                  on ? "border-brand-500/50 bg-brand-500/10" : "border-[#232D33] hover:border-[#33414A] hover:bg-[#1C252B]"
                }`}
              >
                <span className="relative grid aspect-video w-16 shrink-0 place-items-center overflow-hidden rounded-md bg-[#1C252B]">
                  <Poster src={r.poster} />
                  <span className="relative grid h-5 w-5 place-items-center rounded-full bg-[#F2F5F4] text-background">
                    <PlayIcon className="ml-px h-2.5 w-2.5" />
                  </span>
                </span>
                <span className={`min-w-0 flex-1 text-sm font-medium ${on ? "text-brand-500" : "text-[#F2F5F4]"}`}>
                  {label}
                  {on && <span className="ml-2 text-[11px] font-normal">Reproduciendo</span>}
                </span>
                {duration(r.minutes) && <span className="shrink-0 text-xs text-[#9AA7AA]">{duration(r.minutes)}</span>}
              </button>
            </li>
          );
        })}
      </ol>
    </div>
  );
}

/** Temas ordenados por su grabación más reciente, con cuántas trae cada uno. */
function topicsOf(list: ClubRecording[]) {
  const counts = new Map<string, number>();
  for (const r of list) counts.set(r.topic, (counts.get(r.topic) ?? 0) + 1);
  return [...counts].map(([name, count]) => ({ name, count }));
}

/** Póster de la grabación más reciente de un tema (o de todas): lo que asoma de su carpeta. */
function topicPoster(list: ClubRecording[], topic: string | null) {
  return list.find((r) => r.poster && (!topic || r.topic === topic))?.poster ?? null;
}

// Temas como carpetas de vidrio (9-dic-2026): al pasar el cursor asoma el póster de su grabación más
// reciente; la elegida se queda abierta. En el teléfono la fila se desliza de lado.
function TopicFolders({ topics, recordings, active, onPick }: {
  topics: { name: string; count: number }[];
  recordings: ClubRecording[];
  active: string | null;
  onPick: (topic: string | null) => void;
}) {
  const items = [{ name: null as string | null, label: "Todas", count: recordings.length }, ...topics.map((t) => ({ name: t.name, label: t.name, count: t.count }))];
  return (
    <nav aria-label="Temas" className="-mx-1 mb-6 flex gap-2 overflow-x-auto px-1 pb-2 pt-3">
      {items.map((t) => {
        const on = active === t.name;
        const poster = topicPoster(recordings, t.name);
        return (
          <button
            key={t.label}
            type="button"
            aria-pressed={on}
            onClick={() => onPick(t.name)}
            title={`${t.label} (${t.count})`}
            className="group/folder flex w-[136px] shrink-0 flex-col items-center gap-2 rounded-[10px] px-1.5 pb-2 pt-3 transition-colors hover:bg-[#141B20] focus-visible:outline focus-visible:outline-2 focus-visible:outline-brand-500"
          >
            <GlassFolder open={on} width={104}>
              {poster ? <img src={poster} alt="" loading="lazy" className="h-full w-full object-cover" /> : <PlayIcon className="m-auto mt-[22%] h-3.5 w-3.5 text-brand-500" />}
            </GlassFolder>
            {/* hasta 3 renglones para que se lea el tema completo; el número va fuera del recorte */}
            <span className={`flex max-w-full items-start justify-center gap-1 text-xs font-medium leading-tight ${on ? "text-[#F2F5F4]" : "text-[#9AA7AA]"}`}>
              <span className="line-clamp-3 min-w-0 text-center">{t.label}</span>
              <span className="shrink-0 opacity-60">{t.count}</span>
            </span>
          </button>
        );
      })}
    </nav>
  );
}

/** `featured`: la más reciente, a todo el ancho y con el póster grande (en ≥sm, póster a la izquierda). */
function RecordingCard({ recording, onPlay, onPlayPart, parts = [], featured = false }: {
  recording: ClubRecording;
  onPlay: () => void;
  onPlayPart: (id: string) => void;
  parts?: Part[];
  featured?: boolean;
}) {
  // Con partes, la tarjeta es el evento completo: el póster arranca en la primera parte lista.
  const first = parts.find((p) => p.recording.status === "ready")?.recording;
  const cover = first ?? recording;
  const ready = cover.status === "ready";
  const status = STATUS_TAG[cover.status];
  const totalMinutes = parts.length ? parts.reduce((n, p) => n + (p.recording.minutes ?? 0), 0) : recording.minutes;
  const playCover = first ? () => onPlayPart(first.id) : onPlay;
  const thumb = `relative grid aspect-video w-full place-items-center overflow-hidden bg-[#1C252B] ${
    featured ? "rounded-t-[9px] sm:rounded-l-[9px] sm:rounded-tr-none" : "rounded-t-[9px]"
  }`;
  return (
    <li className={`${card} overflow-hidden ${featured ? "sm:col-span-2 lg:col-span-3 sm:grid sm:grid-cols-[minmax(0,1.6fr)_minmax(0,1fr)]" : ""}`}>
      {ready ? (
        <button
          type="button"
          onClick={playCover}
          aria-label={`Reproducir «${recording.title}»${first ? " desde la Parte 1" : ""}`}
          className={`${thumb} group focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-[-2px] focus-visible:outline-brand-500`}
        >
          <Poster src={cover.poster} />
          {parts.length > 1 && (
            <span className="absolute left-2 top-2 rounded-md bg-[#0E1317]/85 px-1.5 py-0.5 text-[11px] font-semibold text-[#F2F5F4]">
              {parts.length} partes
            </span>
          )}
          <span
            className={`relative grid place-items-center rounded-full bg-[#F2F5F4] text-background transition-transform group-hover:scale-105 motion-reduce:transition-none ${
              featured ? "h-14 w-14" : "h-10 w-10"
            }`}
          >
            <PlayIcon className={featured ? "ml-1 h-5 w-5" : "ml-0.5 h-3.5 w-3.5"} />
          </span>
          <DurationChip minutes={totalMinutes} />
        </button>
      ) : (
        <div className={thumb}>{status && <Tag tone={status.tone}>{status.label}</Tag>}</div>
      )}
      <div className={featured ? "flex flex-col justify-center gap-1.5 px-4 py-4 sm:px-6" : "grid gap-0.5 px-3 pb-3 pt-2.5"}>
        {featured && <p className="text-xs font-medium text-brand-500">La más reciente</p>}
        <p className={`font-semibold leading-snug text-[#F2F5F4] ${featured ? "text-lg sm:text-xl" : ""}`}>{recording.title}</p>
        <p className="text-xs text-[#7C8A8E]" suppressHydrationWarning>
          {shortDate(recording.endedAt)}
        </p>
        <PartsRow parts={parts} onPlay={onPlayPart} />
        {featured && ready && (
          <button type="button" onClick={playCover} className={`${btnGhost} mt-2 self-start`}>
            {first ? "Ver desde la Parte 1" : "Ver la grabación"}
          </button>
        )}
      </div>
    </li>
  );
}

function RecordingsGrid({ slug, recordings }: { slug: string; recordings: ClubRecording[] }) {
  // `?grabacion=<id>` abre esa grabación de entrada (p. ej. la liga de la landing de Anti-Factory).
  const [searchParams] = useSearchParams();
  const [playingId, setPlayingId] = useState<string | null>(() => searchParams.get("grabacion"));
  // `?tema=` abre filtrado; el chip cambia sólo el estado local (sin navegar ni recargar el loader).
  const [topic, setTopic] = useState<string | null>(() => searchParams.get("tema"));
  const playing = recordings.find((r) => r.id === playingId && r.status === "ready");
  if (recordings.length === 0) {
    return <EmptyNote>Todavía no hay grabaciones. Cada llamada queda aquí completa cuando termina.</EmptyNote>;
  }
  const topics = topicsOf(recordings);
  const activeTopic = topic && topics.some((t) => t.name === topic) ? topic : null;
  // La que se está viendo no se repite abajo: su tarjeta ya es el reproductor.
  const rest = recordings.filter((r) => r.id !== playing?.id && (!activeTopic || r.topic === activeTopic));
  const months = byMonth(byEvent(rest));
  // La destacada sólo en «Todas» y sin reproductor abierto: con un tema elegido manda la lista.
  const featuredId = !playing && !activeTopic ? rest[0]?.id : null;
  const play = (id: string) => {
    setPlayingId(id);
    window.scrollTo({ top: 0, behavior: "smooth" });
  };
  return (
    <>
      {playing && (
        <section className={`${card} mb-5 overflow-hidden`} aria-label={`Reproduciendo «${playing.title}»`}>
          {/* `key`: al cambiar de grabación el reproductor se vuelve a montar con la URL nueva. */}
          <ClubVideo key={playing.id} srcUrl={`/comunidad/${slug}/grabacion/${playing.id}`} poster={playing.poster} />
          <div className="flex items-start gap-3 px-4 py-3.5 sm:px-5">
            <div className="min-w-0 flex-1">
              <p className="flex items-center gap-2 text-xs font-medium text-brand-500">
                <span aria-hidden className="h-1.5 w-1.5 rounded-full bg-brand-500" />
                Reproduciendo
              </p>
              <h2 className="mt-1 text-lg font-semibold leading-snug text-[#F2F5F4] sm:text-xl">{playing.title}</h2>
              <p className="mt-0.5 text-xs text-[#7C8A8E]" suppressHydrationWarning>
                {shortDate(playing.endedAt)}
                {duration(playing.minutes) && <span className="ml-3">{duration(playing.minutes)}</span>}
              </p>
              <PartsRow parts={partsOf(recordings, playing)} current={playing.id} onPlay={play} />
            </div>
            <button
              type="button"
              onClick={() => setPlayingId(null)}
              aria-label="Cerrar el reproductor"
              className={`${btnGhost} h-9 w-9 !px-0`}
            >
              <svg viewBox="0 0 16 16" className="h-3.5 w-3.5" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" aria-hidden>
                <path d="M4 4l8 8M12 4l-8 8" />
              </svg>
            </button>
          </div>
        </section>
      )}
      {playing && rest.length > 0 && <h3 className="mb-2.5 text-sm font-semibold text-[#7C8A8E]">Más grabaciones</h3>}
      {/* Con un solo tema los chips no aportan nada. */}
      {topics.length > 1 && <TopicFolders topics={topics} recordings={recordings} active={activeTopic} onPick={setTopic} />}
      <div className="grid gap-8">
        {months.map((m) => (
          <section key={m.label} aria-label={m.label}>
            <h3 className="mb-3 flex items-baseline gap-2 text-sm font-semibold text-[#F2F5F4]">
              {m.label}
              <span className="text-xs font-normal text-[#7C8A8E]">
                {/* cuenta grabaciones, no tarjetas: las partes de un evento van juntas */}
                {m.items.reduce((n, g) => n + Math.max(1, g.parts.length), 0)}{" "}
                {m.items.reduce((n, g) => n + Math.max(1, g.parts.length), 0) === 1 ? "grabación" : "grabaciones"}
              </span>
            </h3>
            <ul className={grid}>
              {m.items.map(({ lead, parts }) => (
                <RecordingCard
                  key={lead.id}
                  recording={lead}
                  parts={parts}
                  featured={lead.id === featuredId}
                  onPlay={() => play(lead.id)}
                  onPlayPart={play}
                />
              ))}
            </ul>
          </section>
        ))}
      </div>
    </>
  );
}

/** Mismas tarjetas, vacías, mientras llega la lista (que consulta a la caja y a S3). */
function RecordingsSkeleton({ count }: { count: number }) {
  if (count === 0) return null;
  return (
    <ul aria-busy className={grid}>
      {Array.from({ length: count }, (_, i) => (
        <li key={i} className={card}>
          <div className="aspect-video w-full animate-pulse rounded-t-[9px] bg-[#1C252B]" />
          <div className="grid gap-2 px-3 pb-3 pt-3">
            <span className="h-3.5 w-3/4 animate-pulse rounded bg-[#1C252B]" />
            <span className="h-3 w-1/3 animate-pulse rounded bg-[#1C252B]" />
          </div>
        </li>
      ))}
    </ul>
  );
}

export function RecordingsView({ data }: { data: ClubData }) {
  const { community, canMod, recordings, recordingCount } = data;
  return (
    <>
      <SectionHead
        title="Grabaciones"
        action={
          canMod && (
            <span className="flex flex-wrap gap-2">
              <a href={`/comunidad/${community.slug}/admin`} className={btnGhost}>
                Administrar grabaciones
              </a>
              <a href={`/comunidad/${community.slug}/podcast/nuevo`} className={btnGhost}>
                Podcasts del club
              </a>
            </span>
          )
        }
      />
      <Wrap>
        <Suspense fallback={<RecordingsSkeleton count={recordingCount} />}>
          <Await resolve={recordings} errorElement={<EmptyNote>No pudimos cargar las grabaciones. Recarga la página en un momento.</EmptyNote>}>
            {(list) => <RecordingsGrid slug={community.slug} recordings={list} />}
          </Await>
        </Suspense>
        {/* Los videopodcasts del club viven junto a las grabaciones (2-dic-2026). */}
        <ClubPodcasts shows={data.podcasts} className="mt-10" />
      </Wrap>
    </>
  );
}

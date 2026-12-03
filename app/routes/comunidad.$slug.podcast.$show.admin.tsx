// `/comunidad/:slug/podcast/:show/admin`: el panel del anfitrión del podcast (Omny/Acast en chico).
// Datos del show, portada, imagen para compartir, episodios con subida directa a Tigris (PUT firmado,
// hasta 5 GB) y descargas de 30 días. Lo usa el dueño de la comunidad o un ADMIN.
import { useState, type ReactNode } from "react";
import { Form, useActionData, useNavigation, useRevalidator } from "react-router";
import type { Route } from "./+types/comunidad.$slug.podcast.$show.admin";
import { db } from "~/.server/db";
import { Switch } from "~/components/common/Switch";
import { CopyFeedButton, publishDate } from "~/components/podcast/PodcastUi";
import {
  coverUrl,
  downloadStats,
  feedUrl,
  formatDuration,
  ogImageUrl,
  requireShowManager,
  showPath,
} from "~/.server/podcast.server";
import { OG_IMAGE_SIZE, THUMB_SIZE } from "~/lib/podcast/seo";
import { PODCAST_APP_LABELS, type PodcastApp } from "~/lib/podcast/user-agent";

export const meta = () => [{ title: "Administrar podcast | FixterGeek" }, { name: "robots", content: "noindex" }];

// México va fijo en UTC−6 (sin horario de verano desde 2022).
const toCdmxInput = (d: Date) => new Date(d.getTime() - 6 * 3600e3).toISOString().slice(0, 16);
const fromCdmxInput = (v: string) => new Date(`${v}:00-06:00`);
const SLUG = /^[a-z0-9]+(?:-[a-z0-9]+)*$/;
const RESERVED = new Set(["admin", "feed.xml", "cover.jpg", "og.jpg", "upload"]);

export const loader = async ({ request, params }: Route.LoaderArgs) => {
  const { show, ref, community } = await requireShowManager(request, params.slug, params.show);
  const stats = await downloadStats(show.episodes.map((e) => e.id));
  const now = Date.now();
  return {
    show: {
      slug: show.slug,
      path: showPath(ref),
      club: { slug: community.slug, name: community.name },
      title: show.title,
      description: show.description,
      author: show.author,
      hostName: show.hostName ?? "",
      ownerEmail: show.ownerEmail,
      category: show.category,
      explicit: show.explicit,
      spotifyUrl: show.spotifyUrl ?? "",
      appleUrl: show.appleUrl ?? "",
      cover: show.coverKey ? coverUrl(ref, show) : null,
      og: show.ogImageKey ? ogImageUrl(ref, show) : null,
      feed: feedUrl(ref),
    },
    episodes: show.episodes.map((e) => ({
      id: e.id,
      slug: e.slug,
      title: e.title,
      description: e.description,
      number: e.number,
      season: e.season,
      status: e.status,
      publishInput: toCdmxInput(e.publishAt),
      publishAt: e.publishAt.toISOString(),
      live: e.status === "ready" && e.publishAt.getTime() <= now,
      hasMedia: !!e.mediaKey && !!e.mediaBytes,
      mb: e.mediaBytes ? Math.round(e.mediaBytes / 1e6) : 0,
      duration: formatDuration(e.durationSec),
      hasThumb: !!e.thumbnailKey,
      hasTranscript: !!e.transcriptKey,
      downloads: stats.byEpisode[e.id] ?? 0,
    })),
    stats: {
      total: stats.total,
      byApp: Object.entries(stats.byApp)
        .sort((a, b) => b[1] - a[1])
        .map(([app, n]) => ({ label: PODCAST_APP_LABELS[app as PodcastApp] ?? app, n })),
    },
  };
};

type Kind = "media" | "thumb" | "transcript" | "cover" | "og";

export const action = async ({ request, params }: Route.ActionArgs) => {
  const { show } = await requireShowManager(request, params.slug, params.show);
  const form = await request.formData();
  const intent = String(form.get("intent"));
  const text = (k: string) => String(form.get(k) ?? "").trim();

  if (intent === "show") {
    const title = text("title");
    const description = text("description");
    if (!title || !description) return { error: "El show necesita título y descripción." };
    await db.podcastShow.update({
      where: { id: show.id },
      data: {
        title,
        description,
        author: text("author") || show.author,
        hostName: text("hostName") || null,
        ownerEmail: text("ownerEmail") || show.ownerEmail,
        category: text("category") || "Technology",
        explicit: form.get("explicit") === "on",
        spotifyUrl: text("spotifyUrl") || null,
        appleUrl: text("appleUrl") || null,
      },
    });
    return { ok: "Los datos del show quedaron guardados." };
  }

  if (intent === "episode-create") {
    const slug = text("slug").toLowerCase();
    if (!SLUG.test(slug) || RESERVED.has(slug)) return { error: "La URL del episodio sólo lleva minúsculas, números y guiones." };
    if (show.episodes.some((e) => e.slug === slug)) return { error: "Ya hay un episodio con esa URL." };
    const title = text("title");
    if (!title) return { error: "El episodio necesita título." };
    const number = Math.max(0, ...show.episodes.map((e) => e.number ?? 0)) + 1;
    await db.podcastEpisode.create({
      data: {
        showId: show.id,
        slug,
        guid: `fixtergeek-${show.slug}-${slug}`,
        title,
        description: text("description") || title,
        publishAt: text("publishAt") ? fromCdmxInput(text("publishAt")) : new Date(),
        season: 1,
        number,
        status: "draft",
      },
    });
    return { ok: "El episodio quedó creado como borrador. Ahora sube su video." };
  }

  if (intent === "episode-update") {
    const ep = show.episodes.find((e) => e.id === text("episodeId"));
    if (!ep) return { error: "No encontré el episodio." };
    const status = text("status") === "ready" ? "ready" : "draft";
    if (status === "ready" && (!ep.mediaKey || !ep.mediaBytes || !ep.durationSec)) {
      return { error: "Sube el video antes de marcar el episodio como listo." };
    }
    await db.podcastEpisode.update({
      where: { id: ep.id },
      data: {
        title: text("title") || ep.title,
        description: text("description") || ep.description,
        publishAt: text("publishAt") ? fromCdmxInput(text("publishAt")) : ep.publishAt,
        status,
      },
    });
    return { ok: "El episodio quedó guardado." };
  }

  return { error: "Acción desconocida." };
};

const field = "mt-1 w-full rounded-lg border border-[#232D33] bg-[#0E1317] px-3 py-2 text-sm text-[#F2F5F4] outline-none focus:border-[#85DDCB]";
const card = "rounded-2xl border border-[#232D33] bg-[#141B20] p-5";
const button =
  "inline-flex items-center justify-center rounded-full bg-[#85DDCB] px-5 py-2 text-sm font-semibold text-[#0E1317] hover:bg-[#8DCF6E] disabled:opacity-60";
const ghost =
  "inline-flex items-center justify-center rounded-full border border-[#232D33] px-4 py-2 text-sm text-[#F2F5F4] hover:bg-[#1C252B] disabled:opacity-60";

function Label({ text, children }: { text: string; children: ReactNode }) {
  return (
    <label className="block text-sm text-[#9AA7AA]">
      {text}
      {children}
    </label>
  );
}

/** Lee la duración y las medidas del video en el navegador, antes de subirlo. */
const videoMeta = (file: File) =>
  new Promise<{ duration: number; width: number; height: number }>((resolve) => {
    const v = document.createElement("video");
    v.preload = "metadata";
    v.onloadedmetadata = () => {
      URL.revokeObjectURL(v.src);
      resolve({ duration: Number.isFinite(v.duration) ? v.duration : 0, width: v.videoWidth, height: v.videoHeight });
    };
    v.onerror = () => resolve({ duration: 0, width: 0, height: 0 });
    v.src = URL.createObjectURL(file);
  });

/** Apple pide portada cuadrada de 1400 a 3000 px: se revisa antes de subirla. */
const imageSize = (file: File) =>
  new Promise<{ w: number; h: number }>((resolve) => {
    const img = new Image();
    img.onload = () => {
      URL.revokeObjectURL(img.src);
      resolve({ w: img.naturalWidth, h: img.naturalHeight });
    };
    img.onerror = () => resolve({ w: 0, h: 0 });
    img.src = URL.createObjectURL(file);
  });

/** Sube un archivo con PUT firmado y barra de progreso; al terminar avisa al servidor. */
function Uploader({
  base,
  kind,
  episodeId,
  accept,
  label,
}: {
  /** Ruta del show (`/comunidad/:slug/podcast/:show`). */
  base: string;
  kind: Kind;
  episodeId?: string;
  accept: string;
  label: string;
}) {
  const revalidator = useRevalidator();
  const [progress, setProgress] = useState<number | null>(null);
  const [message, setMessage] = useState<string | null>(null);

  const callAction = async (body: Record<string, string>) => {
    const fd = new FormData();
    for (const [k, v] of Object.entries(body)) fd.set(k, v);
    const res = await fetch(`${base}/admin/upload`, { method: "POST", body: fd });
    return (await res.json()) as { putUrl?: string; error?: string; ok?: string };
  };

  const onFile = async (file: File | undefined) => {
    if (!file) return;
    setMessage(null);
    if (kind === "cover") {
      const { w, h } = await imageSize(file);
      if (w !== h || w < 1400 || w > 3000) {
        setMessage(`La portada mide ${w}×${h}. Apple pide una imagen cuadrada de 1400 a 3000 px.`);
        return;
      }
    }
    // Lo que se declara en `og:image:width/height` tiene que ser la medida real de la imagen.
    const exact = kind === "og" ? OG_IMAGE_SIZE : kind === "thumb" ? THUMB_SIZE : null;
    if (exact) {
      const { w, h } = await imageSize(file);
      if (w !== exact.width || h !== exact.height) {
        setMessage(`La imagen mide ${w}×${h}. Súbela de ${exact.width}×${exact.height} px.`);
        return;
      }
    }
    const video = kind === "media" ? await videoMeta(file) : { duration: 0, width: 0, height: 0 };
    const contentType =
      file.type || (kind === "media" ? "video/mp4" : kind === "transcript" ? "text/vtt" : "image/jpeg");
    const signed = await callAction({ intent: "upload-url", kind, episodeId: episodeId ?? "" });
    if (!signed.putUrl) {
      setMessage(signed.error ?? "No se pudo pedir la liga de subida.");
      return;
    }
    setProgress(0);
    const ok = await new Promise<boolean>((resolve) => {
      const xhr = new XMLHttpRequest();
      xhr.open("PUT", signed.putUrl!);
      xhr.setRequestHeader("Content-Type", contentType);
      xhr.upload.onprogress = (e) => e.lengthComputable && setProgress(Math.round((e.loaded / e.total) * 100));
      xhr.onload = () => resolve(xhr.status >= 200 && xhr.status < 300);
      xhr.onerror = () => resolve(false);
      xhr.send(file);
    });
    setProgress(null);
    if (!ok) {
      setMessage("La subida falló. Revisa tu conexión y vuelve a intentarlo.");
      return;
    }
    const done = await callAction({
      intent: "upload-done",
      kind,
      episodeId: episodeId ?? "",
      durationSec: String(video.duration),
      width: String(video.width),
      height: String(video.height),
    });
    setMessage(done.ok ?? done.error ?? null);
    revalidator.revalidate();
  };

  return (
    <div className="text-sm">
      <label className={`${ghost} cursor-pointer`}>
        {label}
        <input type="file" accept={accept} className="sr-only" onChange={(e) => onFile(e.currentTarget.files?.[0])} />
      </label>
      {progress !== null && (
        <div className="mt-2 h-2 w-full overflow-hidden rounded-full bg-[#232D33]" role="progressbar" aria-valuenow={progress}>
          <div className="h-full bg-[#85DDCB] transition-all" style={{ width: `${progress}%` }} />
        </div>
      )}
      {progress !== null && <p className="mt-1 text-[#7C8A8E]">Subiendo: {progress} %</p>}
      {message && <p className="mt-1 text-[#9AA7AA]">{message}</p>}
    </div>
  );
}

export default function PodcastAdmin({ loaderData }: Route.ComponentProps) {
  const { show, episodes, stats } = loaderData;
  const result = useActionData<{ ok?: string; error?: string }>();
  const busy = useNavigation().state !== "idle";
  const [explicit, setExplicit] = useState(show.explicit);

  return (
    <main className="mx-auto max-w-5xl px-4 pb-20 pt-32 md:px-[5%] md:pt-40 xl:px-0">
      <a href={show.path} className="text-sm font-semibold text-[#85DDCB] hover:underline">
        ← Ve la página pública del podcast
      </a>
      <h1 className="mt-3 text-3xl font-bold text-[#F2F5F4]">Administrar «{show.title}»</h1>
      {result?.ok && <p className="mt-4 rounded-lg bg-[#17302C] px-3.5 py-2 text-sm text-[#85DDCB]">{result.ok}</p>}
      {result?.error && <p className="mt-4 rounded-lg border border-[#232D33] px-3.5 py-2 text-sm text-[#F08A80]">{result.error}</p>}

      {/* Distribución: el feed y los pasos para Apple y Spotify. */}
      <section className={`${card} mt-8`}>
        <h2 className="text-lg font-semibold text-[#F2F5F4]">Feed y distribución</h2>
        <p className="mt-1 break-all font-mono text-sm text-[#9AA7AA]">{show.feed}</p>
        <div className="mt-4 flex flex-wrap gap-3">
          <CopyFeedButton url={show.feed} label="Copia la liga del feed" />
          <a href="https://podcastsconnect.apple.com/my-podcasts/new-feed" target="_blank" rel="noreferrer" className={ghost}>
            Manda el feed a Apple Podcasts Connect
          </a>
          <a href="https://creators.spotify.com/" target="_blank" rel="noreferrer" className={ghost}>
            Abre Spotify for Creators
          </a>
        </div>
        <ol className="mt-4 list-decimal space-y-1 pl-5 text-sm text-[#9AA7AA]">
          <li>En Apple Podcasts Connect, elige «Agregar un programa» → «Agregar un programa con un feed RSS» y pega la liga del feed.</li>
          <li>Apple revisa el programa en uno a cinco días; cuando lo apruebe, pega aquí abajo la liga pública de Apple Podcasts.</li>
          <li>En Spotify for Creators, elige «Tengo un podcast» y pega la misma liga del feed para que Spotify lo lea en video.</li>
        </ol>
      </section>

      {/* Estadísticas de 30 días. */}
      <section className={`${card} mt-6`}>
        <h2 className="text-lg font-semibold text-[#F2F5F4]">Descargas de los últimos 30 días: {stats.total}</h2>
        <p className="mt-1 text-sm text-[#7C8A8E]">Cuenta una descarga por persona, episodio y día, como lo pide el estándar de IAB, y deja fuera a los bots.</p>
        {stats.byApp.length > 0 && (
          <div className="mt-3 flex flex-wrap gap-2 text-sm">
            {stats.byApp.map((a) => (
              <span key={a.label} className="rounded-full border border-[#232D33] px-3 py-1 text-[#D9E0DE]">
                {a.label}: {a.n}
              </span>
            ))}
          </div>
        )}
      </section>

      {/* Datos del show y portada. */}
      <section className={`${card} mt-6 grid gap-6 md:grid-cols-[200px_1fr]`}>
        <div>
          {show.cover ? (
            <img src={show.cover} alt={`Portada del videopodcast ${show.title}`} className="w-full rounded-xl border border-[#232D33]" />
          ) : (
            <p className="rounded-xl border border-dashed border-[#232D33] p-6 text-center text-sm text-[#7C8A8E]">El show todavía no tiene portada.</p>
          )}
          <div className="mt-3">
            <Uploader base={show.path} kind="cover" accept="image/jpeg,image/png" label="Sube la portada" />
          </div>
          {/* La imagen que sale al compartir el show en WhatsApp, Facebook, LinkedIn y X. */}
          <div className="mt-5">
            {show.og && (
              <img src={show.og} alt={`Imagen para compartir del videopodcast ${show.title}`} className="w-full rounded-xl border border-[#232D33]" />
            )}
            <p className="mt-2 text-xs text-[#7C8A8E]">
              Imagen para compartir: {OG_IMAGE_SIZE.width}×{OG_IMAGE_SIZE.height} px. Sin ella, las redes usan la portada cuadrada.
            </p>
            <div className="mt-2">
              <Uploader base={show.path} kind="og" accept="image/jpeg,image/png" label="Sube la imagen para compartir" />
            </div>
          </div>
        </div>
        <Form method="post" className="grid gap-3">
          <input type="hidden" name="intent" value="show" />
          <Label text="Título">
            <input name="title" defaultValue={show.title} className={field} required />
          </Label>
          <Label text="Descripción">
            <textarea name="description" defaultValue={show.description} rows={4} className={field} required />
          </Label>
          <div className="grid gap-3 md:grid-cols-2">
            <Label text="Autor (el nombre del club o del equipo)">
              <input name="author" defaultValue={show.author} className={field} />
            </Label>
            <Label text="Quién conduce el show (vacío = tu nombre de perfil)">
              <input name="hostName" defaultValue={show.hostName} className={field} />
            </Label>
            <Label text="Correo del dueño (Apple lo usa para verificar)">
              <input name="ownerEmail" type="email" defaultValue={show.ownerEmail} className={field} />
            </Label>
            <Label text="Categoría de Apple">
              <input name="category" defaultValue={show.category} className={field} />
            </Label>
            <div className="flex items-end pb-2">
              <Switch name="explicit" on={explicit} onChange={setExplicit}>
                <span className="text-[#9AA7AA]">El show tiene contenido explícito</span>
              </Switch>
            </div>
            <Label text="Liga pública de Spotify">
              <input name="spotifyUrl" type="url" defaultValue={show.spotifyUrl} className={field} />
            </Label>
            <Label text="Liga pública de Apple Podcasts">
              <input name="appleUrl" type="url" defaultValue={show.appleUrl} className={field} />
            </Label>
          </div>
          <div>
            <button className={button} disabled={busy}>
              Guarda los datos del show
            </button>
          </div>
        </Form>
      </section>

      {/* Episodios. */}
      <section className="mt-10">
        <h2 className="text-2xl font-bold text-[#F2F5F4]">Episodios</h2>
        <ul className="mt-4 grid gap-4">
          {episodes.map((e) => (
            <li key={e.id} className={card}>
              <div className="flex flex-wrap items-center justify-between gap-2">
                <p className="font-semibold text-[#F2F5F4]">
                  {e.number ? `${e.number}. ` : ""}
                  {e.title}
                </p>
                <span className="rounded-full border border-[#232D33] px-3 py-1 text-xs text-[#9AA7AA]" suppressHydrationWarning>
                  {e.live ? "Publicado" : e.status === "ready" ? `Programado para el ${publishDate(e.publishAt)}` : "Borrador"} ·{" "}
                  {e.downloads} descargas
                </span>
              </div>
              <p className="mt-1 text-sm text-[#7C8A8E]">
                {e.hasMedia ? `Video de ${e.mb} MB y ${e.duration}` : "El episodio todavía no tiene video"}
                {e.hasThumb ? " · con miniatura" : ""}
                {e.hasTranscript ? " · con transcripción" : ""}
              </p>
              <div className="mt-3 flex flex-wrap gap-3">
                <Uploader base={show.path} kind="media" episodeId={e.id} accept="video/mp4" label={e.hasMedia ? "Reemplaza el video" : "Sube el video MP4"} />
                <Uploader base={show.path} kind="thumb" episodeId={e.id} accept="image/jpeg,image/png" label={`Sube la miniatura (${THUMB_SIZE.width}×${THUMB_SIZE.height})`} />
                <Uploader base={show.path} kind="transcript" episodeId={e.id} accept=".vtt,text/vtt" label="Sube la transcripción VTT" />
              </div>
              <details className="mt-3">
                <summary className="cursor-pointer text-sm text-[#85DDCB]">Edita el episodio</summary>
                <Form method="post" className="mt-3 grid gap-3">
                  <input type="hidden" name="intent" value="episode-update" />
                  <input type="hidden" name="episodeId" value={e.id} />
                  <Label text="Título">
                    <input name="title" defaultValue={e.title} className={field} />
                  </Label>
                  <Label text="Descripción (las líneas «mm:ss Título» se vuelven capítulos)">
                    <textarea name="description" defaultValue={e.description} rows={8} className={field} />
                  </Label>
                  <div className="grid gap-3 md:grid-cols-2">
                    <Label text="Fecha de publicación (hora de CDMX)">
                      <input name="publishAt" type="datetime-local" defaultValue={e.publishInput} className={field} />
                    </Label>
                    <Label text="Estado">
                      <select name="status" defaultValue={e.status} className={field}>
                        <option value="draft">Borrador</option>
                        <option value="ready">Listo para publicarse en su fecha</option>
                      </select>
                    </Label>
                  </div>
                  <div>
                    <button className={button} disabled={busy}>
                      Guarda el episodio
                    </button>
                  </div>
                </Form>
              </details>
            </li>
          ))}
        </ul>

        <Form method="post" className={`${card} mt-6 grid gap-3`}>
          <h3 className="font-semibold text-[#F2F5F4]">Crea un episodio nuevo</h3>
          <input type="hidden" name="intent" value="episode-create" />
          <div className="grid gap-3 md:grid-cols-2">
            <Label text="Título">
              <input name="title" className={field} required />
            </Label>
            <Label text="URL del episodio (minúsculas y guiones)">
              <input name="slug" className={field} required pattern="[a-z0-9]+(-[a-z0-9]+)*" />
            </Label>
          </div>
          <Label text="Descripción">
            <textarea name="description" rows={4} className={field} />
          </Label>
          <Label text="Fecha de publicación (hora de CDMX)">
            <input name="publishAt" type="datetime-local" className={field} />
          </Label>
          <div>
            <button className={button} disabled={busy}>
              Crea el borrador del episodio
            </button>
          </div>
        </Form>
      </section>
    </main>
  );
}

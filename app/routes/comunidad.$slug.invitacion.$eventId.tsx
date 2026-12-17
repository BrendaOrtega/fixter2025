// Invitación pública a un evento del club (17-dic-2026): la liga que se manda por WhatsApp o redes.
// La abre cualquiera, sin sesión: portada, fecha en CDMX, descripción, «Unirme al club» y las
// transmisiones en vivo de YouTube y Facebook para quien todavía no es miembro.
//
// ⚠️ Nada arranca invisible: la página se lee completa desde el HTML del servidor.
import { data, type LoaderFunctionArgs } from "react-router";
import type { Route } from "./+types/comunidad.$slug.invitacion.$eventId";
import { db } from "~/.server/db";
import { fileExist } from "~/.server/tigrs";
import { recordPageVisit } from "~/.server/page-visit.server";
import { descriptionParagraphs, occurrencesOf } from "~/.server/services/club-events.server";
import { imageUrlFor } from "~/.server/services/wall.server";
import { CalendarIllustration } from "~/components/community/v2/CalendarIllustration";
import { EventMedia } from "~/components/community/v2/EventMedia";
import { DateTile } from "~/components/community/v2/call";
import { inviteUrl } from "~/components/community/v2/CopyInviteLink";
import { card } from "~/components/community/v2/ui";
import getMetaTags from "~/utils/getMetaTags";

const SITE = "https://www.fixtergeek.com";
const CDMX = "America/Mexico_City";
const HOUR_MS = 60 * 60_000;

// Canales oficiales de FixterGeek (los mismos de la barra del sitio): respaldo cuando la comunidad
// no tiene conectado su destino de transmisión.
const FALLBACK_YOUTUBE_LIVE = "https://www.youtube.com/@fixtergeek/live";
const FALLBACK_FACEBOOK = "https://www.facebook.com/fixterme";

type Destination = { provider: string; accountId: string; lastWatchUrl: string | null; lastPreparedAt: Date | null };

/**
 * Ligas del vivo. Si el anfitrión ya preparó la transmisión de esta sesión (`prepareBroadcasts`
 * guarda `lastWatchUrl` al salir al aire), va directo a ese video; si no, al canal: en YouTube,
 * `/live` abre la transmisión en curso del canal.
 */
function liveLinks(rows: Destination[], session: { startsAt: Date; endsAt: Date }) {
  const isThisSession = (r?: Destination) =>
    !!r?.lastWatchUrl &&
    !!r.lastPreparedAt &&
    r.lastPreparedAt.getTime() >= session.startsAt.getTime() - 3 * HOUR_MS &&
    r.lastPreparedAt.getTime() <= session.endsAt.getTime();
  const yt = rows.find((r) => r.provider === "youtube");
  const fb = rows.find((r) => r.provider === "facebook");
  return {
    youtube: isThisSession(yt)
      ? yt!.lastWatchUrl!
      : yt
        ? `https://www.youtube.com/channel/${yt.accountId}/live`
        : FALLBACK_YOUTUBE_LIVE,
    facebook: isThisSession(fb) ? fb!.lastWatchUrl! : fb ? `https://www.facebook.com/${fb.accountId}` : FALLBACK_FACEBOOK,
    /** `true` = ya hay video concreto de esta sesión (no sólo el canal). */
    direct: isThisSession(yt) || isThisSession(fb),
  };
}

/** Imagen para compartir: el cuadro fijo `.jpg` del video de portada (1080×1350), o la imagen tal cual. */
async function shareImage(imageKey: string | null) {
  if (!imageKey) return null;
  if (!/\.mp4$/i.test(imageKey)) return { url: `${SITE}${imageUrlFor(imageKey)}`, width: null, height: null };
  const still = imageKey.replace(/\.mp4$/i, ".jpg");
  const exists = await fileExist(still).catch(() => false);
  return exists ? { url: `${SITE}${imageUrlFor(still)}`, width: 1080, height: 1350 } : null;
}

const fmt = (d: Date, opts: Intl.DateTimeFormatOptions) => d.toLocaleString("es-MX", { timeZone: CDMX, ...opts });
const capitalize = (s: string) => s.charAt(0).toUpperCase() + s.slice(1);

export const loader = async ({ request, params }: LoaderFunctionArgs) => {
  recordPageVisit(request); // analítica por UTM, sin cookies
  const eventId = String(params.eventId ?? "");
  if (!/^[a-f0-9]{24}$/.test(eventId)) throw data("Evento no encontrado", { status: 404 });
  const community = await db.community.findFirst({
    where: { slug: params.slug as string, isActive: true },
    select: { id: true, slug: true, name: true, priceMxn: true },
  });
  if (!community) throw data("Comunidad no encontrada", { status: 404 });
  const [event, destinations] = await Promise.all([
    db.communityEvent.findFirst({ where: { id: eventId, communityId: community.id } }),
    db.streamDestination.findMany({
      where: { communityId: community.id, provider: { in: ["youtube", "facebook"] } },
      select: { provider: true, accountId: true, lastWatchUrl: true, lastPreparedAt: true },
    }),
  ]);
  if (!event) throw data("Evento no encontrado", { status: 404 });

  // En una serie semanal, la sesión que sigue; si ya terminó todo, la última fecha conocida.
  const now = new Date();
  const session = occurrencesOf(event, now, 1)[0] ?? { startsAt: event.startsAt, endsAt: event.endsAt };
  const state = now >= session.endsAt ? "past" : now >= session.startsAt ? "live" : "upcoming";
  // `hour12` fijo: el ICU de la caja daba «19:00» y el resto del club dice «7:00 p.m.».
  const time = (d: Date) => fmt(d, { hour: "numeric", minute: "2-digit", hour12: true });

  return {
    community: { slug: community.slug, name: community.name, priceMxn: community.priceMxn },
    event: {
      id: event.id,
      title: event.title,
      paragraphs: descriptionParagraphs(event.description),
      imageUrl: event.imageKey ? imageUrlFor(event.imageKey) : null,
      weekly: event.recurrence === "weekly",
    },
    // Todo en hora de CDMX, ya escrito en el servidor: el HTML y la hidratación dicen lo mismo.
    when: {
      day: capitalize(fmt(session.startsAt, { weekday: "long", day: "numeric", month: "long" })),
      hours: `${time(session.startsAt)} – ${time(session.endsAt)}`,
      month: fmt(session.startsAt, { month: "short" }).replace(".", "").toUpperCase(),
      dayOfMonth: fmt(session.startsAt, { day: "numeric" }),
      startsAt: session.startsAt.toISOString(),
    },
    state,
    live: liveLinks(destinations, session),
    share: await shareImage(event.imageKey),
    url: inviteUrl(community.slug, event.id),
  };
};

export const meta = ({ data: d }: Route.MetaArgs) => {
  if (!d) return getMetaTags({ title: "Evento | FixterGeek" });
  const description =
    d.event.paragraphs[0] ?? `${d.when.day}, ${d.when.hours} (CDMX). Llamada en vivo del ${d.community.name}.`;
  return getMetaTags({
    title: `${d.event.title} · ${d.when.day}, ${d.when.hours} (CDMX)`,
    description: description.length > 200 ? `${description.slice(0, 197).trimEnd()}…` : description,
    url: d.url,
    ...(d.share
      ? { image: d.share.url, imageWidth: d.share.width, imageHeight: d.share.height, imageAlt: d.event.title }
      : {}),
  });
};

const bigBtn = // en móvil, a todo lo ancho: más fácil de tocar
  "inline-flex min-h-12 w-full items-center justify-center gap-2 whitespace-nowrap rounded-full px-6 sm:w-auto text-[15px] font-semibold transition-colors";
const bigFill = `${bigBtn} bg-brand-500 text-background hover:bg-brand-100`;
const bigGhost = `${bigBtn} border border-[#232D33] bg-[#141B20] text-[#F2F5F4] hover:bg-[#1C252B]`;

const YoutubeIcon = () => (
  <svg viewBox="0 0 24 24" width="18" height="18" aria-hidden className="shrink-0">
    <path fill="#FF0033" d="M23.5 6.2a3 3 0 0 0-2.1-2.1C19.5 3.6 12 3.6 12 3.6s-7.5 0-9.4.5A3 3 0 0 0 .5 6.2 31 31 0 0 0 0 12a31 31 0 0 0 .5 5.8 3 3 0 0 0 2.1 2.1c1.9.5 9.4.5 9.4.5s7.5 0 9.4-.5a3 3 0 0 0 2.1-2.1A31 31 0 0 0 24 12a31 31 0 0 0-.5-5.8Z" />
    <path fill="#fff" d="m9.6 15.6 6.3-3.6-6.3-3.6z" />
  </svg>
);
const FacebookIcon = () => (
  <svg viewBox="0 0 24 24" width="18" height="18" aria-hidden className="shrink-0">
    <circle cx="12" cy="12" r="12" fill="#1877F2" />
    <path fill="#fff" d="M13.4 19.5v-6.2h2.1l.3-2.4h-2.4V9.3c0-.7.2-1.2 1.2-1.2h1.3V6c-.2 0-1-.1-1.9-.1-1.9 0-3.2 1.2-3.2 3.3v1.8H8.7v2.4h2.1v6.2z" />
  </svg>
);

export default function EventInvite({ loaderData: d }: Route.ComponentProps) {
  const { community, event, when, state, live } = d;
  const clubPath = `/comunidad/${community.slug}`;
  return (
    <main className="min-h-screen overflow-x-hidden bg-background pt-[44px] text-[#D9E0DE] md:pt-[60px] lg:pt-[78px]">
      <div className="mx-auto grid w-full max-w-[1080px] grid-cols-[minmax(0,1fr)] gap-8 px-4 py-8 sm:px-6 md:py-12 lg:grid-cols-[auto_minmax(0,1fr)] lg:items-start lg:gap-12">
        {/* Portada: la tarjeta toma el ancho del video (4:5), sin franjas a los lados. */}
        <div className={`${card} mx-auto w-fit max-w-full overflow-hidden lg:sticky lg:top-24`}>
          {event.imageUrl ? (
            <EventMedia src={event.imageUrl} title={event.title} mediaClassName="max-h-[70vh] w-auto max-w-full lg:max-h-[600px]" />
          ) : (
            <div className="grid place-items-center px-10 py-8">
              <CalendarIllustration className="h-36 w-44" />
            </div>
          )}
        </div>

        <div className="min-w-0">
          <a
            href={clubPath}
            className="inline-block rounded-full border border-[#232D33] bg-[#141B20] px-3 py-1 text-xs font-semibold text-brand-500 hover:bg-[#1C252B]"
          >
            {community.name} · FixterGeek
          </a>
          <h1 className="mt-4 text-[32px] font-bold leading-[1.08] tracking-[-0.03em] text-[#F2F5F4] md:text-[44px]">
            {event.title}
          </h1>

          <div className="mt-5 flex items-center gap-3">
            <DateTile month={when.month} day={when.dayOfMonth} />
            <div className="min-w-0">
              <p className="font-semibold text-[#F2F5F4]">
                {when.day}
                {state === "live" && (
                  <span className="ml-2 inline-block whitespace-nowrap rounded-full bg-[#17302C] px-2 py-px align-middle text-[11px] font-semibold text-brand-500">
                    EN VIVO
                  </span>
                )}
              </p>
              <p className="text-sm text-[#7C8A8E]">
                {when.hours} · hora de la Ciudad de México{event.weekly ? " · cada semana" : ""}
              </p>
            </div>
          </div>
          {state === "past" && (
            <p className="mt-4 rounded-[10px] bg-[#1C252B] px-4 py-3 text-sm text-[#D9E0DE]">
              Esta llamada ya terminó. Los miembros del club ven la grabación completa.
            </p>
          )}

          <div className="mt-7 flex flex-wrap gap-2.5">
            <a href={clubPath} className={bigFill}>
              Unirme al {community.name}
            </a>
            {state !== "past" && (
              <a href={`/comunidad/${community.slug}/evento/${event.id}.ics`} className={bigGhost}>
                Agregar a mi calendario
              </a>
            )}
          </div>
          {community.priceMxn ? (
            <p className="mt-3 text-sm text-[#7C8A8E]">
              ${community.priceMxn} MXN al mes. Los miembros entran a la llamada y ven todas las grabaciones.
            </p>
          ) : null}

          {event.paragraphs.length > 0 && (
            <div className="mt-8 grid gap-4 text-[16px] leading-relaxed text-[#D9E0DE]">
              {event.paragraphs.map((p, i) => (
                <p key={i} className="whitespace-pre-line">
                  {p}
                </p>
              ))}
            </div>
          )}

          {state !== "past" && (
            <section className={`${card} mt-8 p-4 sm:p-5`} aria-labelledby="live-heading">
              <h2 id="live-heading" className="font-semibold text-[#F2F5F4]">
                {state === "live" ? "Está en vivo ahora" : "También se transmite en vivo"}
              </h2>
              <p className="mt-1 text-sm text-[#7C8A8E]">
                {live.direct
                  ? "Ábrela en YouTube o en Facebook, aunque no seas miembro."
                  : "A la hora del evento la encuentras en el canal de YouTube y en la página de Facebook de FixterGeek."}
              </p>
              <div className="mt-4 flex flex-wrap gap-2.5">
                <a href={live.youtube} target="_blank" rel="noopener noreferrer" className={bigGhost}>
                  <YoutubeIcon />
                  Ver en YouTube
                </a>
                <a href={live.facebook} target="_blank" rel="noopener noreferrer" className={bigGhost}>
                  <FacebookIcon />
                  Ver en Facebook
                </a>
              </div>
            </section>
          )}

          <p className="mt-8 text-sm text-[#7C8A8E]">
            ¿Ya eres miembro?{" "}
            <a href={clubPath} className="font-medium text-[#F2F5F4] underline underline-offset-2 hover:text-brand-500">
              Entra al club
            </a>{" "}
            y únete a la llamada desde ahí.
          </p>
        </div>
      </div>
    </main>
  );
}

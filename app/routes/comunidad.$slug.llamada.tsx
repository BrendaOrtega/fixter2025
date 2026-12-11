// Llamada del club DENTRO de fixtergeek (10-nov-2026), como la sala de Ghosty Teams.
//
// La sala (room.html de la caja de eventos) va en un iframe. Su botón Grabar/Detener no le
// pega a la caja —con LOCK_TOKEN la caja lo rechaza y «Detener» no hacía nada—: manda la
// intención al padre (`gs:rec`) y esta página la ejecuta con la credencial de partner, igual
// que Teams. Nunca cruza una credencial el iframe, sólo «quiero grabar» y «se está grabando».
//
// La grabación ya NO arranca sola al entrar: la inicia el anfitrión desde la sala.
import { data, redirect, useLoaderData, useNavigate, type ActionFunctionArgs, type LoaderFunctionArgs } from "react-router";
import { CallRoom } from "~/components/community/CallRoom";
import { db } from "~/.server/db";
import { getUserOrNull } from "~/.server/dbGetters";
import { getNextEvent } from "~/.server/services/wall.server";
import { clubCallRoom, isCallHost } from "~/.server/services/club-call.server";
import { recordingState, startRecording, stopRecording } from "~/.server/services/club-recording.server";
import { liveTargetNames } from "~/.server/services/club-live.server";
import { resolveLang } from "~/.server/lang.server";
import { isLiveSlug } from "~/lib/live-slug";
import { sendLiveBusyAlert } from "~/mailSenders/sendLiveBusyAlert";

/** A dónde se regresa al salir de la sala: un espacio de `/en-vivo` no tiene página de comunidad. */
const homeOf = (slug: string) => (isLiveSlug(slug) ? `/en-vivo/sala/${slug}` : `/comunidad/${slug}`);

async function load(request: Request, slug: string) {
  const user = await getUserOrNull(request);
  if (!user) throw redirect(`/login?next=${homeOf(slug)}`);
  const community = await db.community.findFirst({ where: { slug }, select: { id: true, slug: true, ownerId: true } });
  if (!community) throw data("Comunidad no encontrada", { status: 404 });
  // Cada comunidad graba y transmite SU sala; modera su dueño (o un correo de casa).
  return { user, community, canMod: isCallHost(user, community), room: clubCallRoom(new Date(), community.slug) };
}

export const loader = async ({ request, params }: LoaderFunctionArgs) => {
  const slug = params.slug as string;
  const { canMod } = await load(request, slug);
  // `u` es la URL de la sala con su ticket de un solo uso (120 s) que firmó gs en el action
  // `call` de la página del club. Sólo se acepta https.
  const u = new URL(request.url).searchParams.get("u") ?? "";
  let src: string | null = null;
  try {
    const parsed = new URL(u);
    if (parsed.protocol === "https:") src = parsed.toString();
  } catch {}
  if (!src) throw redirect(homeOf(slug));
  // La sala (room.html de la caja) en el idioma del panel: `?lang=en` o la cookie de la última vez.
  // ⚠️ La cookie sólo vale en los espacios de `/en-vivo` (la pidió el App Review de Meta). En el club
  // se colaba: la del 5-dic dejó en inglés la sala de bliss y el aviso de pantalla cortada del vivo
  // del 10-dic. En el club sólo un `?lang=en` explícito la cambia.
  const resolved = await resolveLang(request);
  const lang = isLiveSlug(slug) || new URL(request.url).searchParams.get("lang") === "en" ? resolved.lang : "es";
  const headers = resolved.headers;
  if (lang === "en") {
    const withLang = new URL(src);
    withLang.searchParams.set("lang", "en");
    src = withLang.toString();
  }
  // Al colgar: el anfitrión de un espacio de `/en-vivo` vuelve a su panel (la puerta lo metería otra vez a la sala).
  const leaveTo = isLiveSlug(slug) && canMod ? "/en-vivo/empezar" : homeOf(slug);
  return data({ slug, src, leaveTo }, { headers });
};

export const action = async ({ request, params }: ActionFunctionArgs) => {
  const slug = params.slug as string;
  const { user, community, canMod, room } = await load(request, slug);
  const form = await request.formData();
  const intent = String(form.get("intent") ?? "");
  if (intent === "rec-state") {
    const s = await recordingState(room);
    // Al anfitrión se le dice a dónde puede transmitir (sólo nombres) para que la sala encienda «En vivo».
    // y el título del evento, con el que la sala prellena el post en vivo que el anfitrión puede editar.
    const liveTitle = canMod ? (await getNextEvent(community.id))?.title ?? null : null;
    return { intent, recording: !!s?.recording, ...(canMod ? { liveTargets: await liveTargetNames(community.id), liveTitle } : {}) };
  }
  if (!canMod) return data({ intent, error: "Sólo el anfitrión graba." }, { status: 403 });
  const event = await getNextEvent(community.id);
  let title = event?.title ?? "Llamada del club";
  if (intent === "rec-start") {
    const live = form.get("live") === "1";
    // Título y descripción del post en vivo: los escribe el anfitrión en la sala antes de «Grabar».
    const postTitle = String(form.get("title") ?? "").trim().slice(0, 250);
    const description = String(form.get("description") ?? "").trim().slice(0, 5000);
    if (live && postTitle) title = postTitle;
    // El grabador (lo que sale en YouTube) en el idioma de la sala: la cookie sólo cuenta en `/en-vivo` (ver el loader).
    const r = await startRecording(community, title, room, { live, event, description, lang: isLiveSlug(slug) ? (await resolveLang(request)).lang : "es" });
    // Un cliente de `/en-vivo` que no pudo salir porque la caja graba otra sala: nos enteramos en el acto.
    if (!r.ok && isLiveSlug(slug) && /otra sala|transmisor libre/.test(r.error)) {
      sendLiveBusyAlert({ slug, email: user.email, title }).catch((e) => console.error("[en-vivo] aviso de caja ocupada:", e));
    }
    return r.ok ? { intent, recording: true, watchUrls: r.watchUrls, liveErrors: r.liveErrors } : data({ intent, error: r.error }, { status: 502 });
  }
  if (intent === "rec-stop") {
    const r = await stopRecording(community, title, room, event);
    return r.ok ? { intent, recording: false } : data({ intent, error: r.error }, { status: 502 });
  }
  return data({ intent, error: "Acción desconocida" }, { status: 400 });
};

export default function ClubCall() {
  const { slug, src, leaveTo } = useLoaderData<typeof loader>();
  const navigate = useNavigate();
  return (
    <div className="fixed inset-0 z-[2147483647] flex flex-col bg-[#0E1317]">
      <CallRoom slug={slug} src={src} onLeave={() => navigate(leaveTo)} />
    </div>
  );
}

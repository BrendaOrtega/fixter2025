// Grabaciones de las llamadas del club (10-nov-2026).
//
// La caja de eventos graba la sala del día y, al parar, la convierte a HLS (1080/720/480, póster y
// miniaturas) y la sube a nuestro bucket de video, en `fixtergeek/videos/club/<club>/<id>/`, el
// mismo camino que los webinars de Teams. gs sólo hace de puente
// (`/api/v2/partner/event-box/recording`, salas `fx-*`): el ADMIN_TOKEN de la caja nunca sale de gs.
//
// Caja propia de fixter (12-nov-2026): con `CLUB_CALL_BOX_URL` y `CLUB_CALL_BOX_ADMIN_TOKEN` las
// tres acciones (state, start, stop) van directo a la caja, sin gs (`club-call-box.server.ts`, que
// documenta el mapa acción → endpoint). Sin esas dos variables todo sigue por gs con
// `GHOSTY_PARTNER_KEY` / `GHOSTY_PARTNER_KEY_SECRET`, como antes. La subida no cambia de dueño:
// la hace la caja con las llaves `HLS_*` de su propio env.
//   CLUB_CALL_BOX_URL          https://… de la caja de llamadas de fixter
//   CLUB_CALL_BOX_ADMIN_TOKEN  el ADMIN_TOKEN de ESA caja (nunca sale del servidor)
//
// Ciclo de una fila (`CommunityRecording.status`):
//   recording  → el anfitrión entró (se graba solo) o pulsó «Grabar». Guarda el archivo de la caja.
//   uploading  → «Detener y guardar»: la caja convierte y sube. Si el anfitrión se fue sin parar, la
//                caja para sola a los 3 min sin nadie, y también al llegar al tope de minutos de su
//                plan (`lastStop` en su `/rec/state`); la siguiente carga del club lo detecta y pide
//                el HLS de ese archivo (`reconcile`).
//   ready      → ya está `hls/master.m3u8`. Desde el 1-dic la caja lo sube en cuanto está el 1080p
//                (con el póster antes) y lo resube al llegar 720p, 480p y subtítulos: el video se ve
//                al minuto, no a la hora. El storyboard llega al final.
//   failed     → 12 h sin llegar; el anfitrión tiene «Reintentar».
// Sólo a miembros se les entrega la URL del proxy HLS firmada (`~/.server/hls`).
//
// En parejas + S3 (9-dic-2026, ajuste `live.selfUpload` en /admin/ajustes y transmisores encendidos): todo lo que se guarda graba en
// un transmisor que sube los segmentos directo a Tigris mientras graba (`selfUpload`). La fila se crea
// ANTES de arrancar porque su id es la carpeta de subida. Sin residuos: si el arranque falla, la fila y
// su carpeta se borran; si la publicación no llega en 12 h, la carpeta se borra al marcarla `failed`;
// y cada 6 h se barren las carpetas del espacio que ya no tienen fila (`sweepClubRecordingOrphans`).
//
// Salas de gs (13-dic-2026, `CLUB_CALLS=salas`): no hay caja de salas que grabe. TODO sale por un
// transmisor (con `upload` si el plan guarda grabación) que entra a la sala con el pase de
// `/recorder` de salas. El estado «se graba / al aire» se empuja a la sala con su meta al arrancar
// y al parar, y `recordingState` se contesta con la fila en curso + el `/rec/state` de su transmisor.
import { db } from "~/.server/db";
import { fileExist, removeClubRecordingFiles, sweepClubRecordingOrphans } from "~/.server/tigrs";
import { buildHlsProxyUrl } from "~/.server/hls";
import { clubCallRoom } from "~/.server/services/club-call.server";
import { boxDeleteRecording, recordingCall } from "~/.server/services/club-call-box.server";
import { boxForRoom } from "~/.server/services/call-room-boxes.server";
import { discardPrepared, endFacebookLive, prepareBroadcasts, signLiveEnvelope, type Prepared } from "~/.server/services/club-live.server";
import { loadTransmitters, startOnTransmitter, stopOnTransmitter, transmitterRoomState } from "~/.server/services/live-transmitters.server";
import { salasCallsEnabled, salasMeta } from "~/.server/services/salas.server";
import { getSetting } from "~/.server/config/settings.server";
import { airQuota, isRecordingShareKey, trialAir } from "~/.server/services/live-plan.server";
import { signedStoryboardVtt, storyboardResponse } from "~/.server/storyboard";
import { livePlanOf, recordingMinutes, storageOf } from "~/lib/live-plans";

/** Si en 12 h no apareció el HLS, la conversión falló (4 h de llamada tardan en transcodificar). */
export const UPLOAD_GIVE_UP_MS = 12 * 60 * 60_000;
/** El stop en la caja tarda hasta ~90 s en cerrar el MP4; gs espera 120 s. */
const STOP_TIMEOUT_MS = 150_000;

/** Grabar en parejas: los planes que guardan grabación suben directo a Tigris desde un transmisor. */
export async function selfUploadEnabled() {
  return (await getSetting("live.selfUpload")) && (await loadTransmitters()).length > 0;
}

/** Borra una fila de subida en vivo y lo que alcanzó a subir: nada queda en Tigris sin dueño. */
async function discardSelfUpload(row: { id: string; communityId: string }) {
  await db.communityRecording.delete({ where: { id: row.id } }).catch(() => null);
  if ((await removeClubRecordingFiles(row.communityId, row.id)) === null) console.error(`[club-recording] residuos en Tigris de la grabación descartada ${row.id}`);
}

export type RecState = { recording: boolean; busy: boolean; startedAt: string | null; file?: string | null };

/** Carpeta HLS de una grabación (llave completa del bucket). */
export function hlsPrefixFor(communityId: string, recordingId: string) {
  return `fixtergeek/videos/club/${communityId}/${recordingId}/hls`;
}

/** El master: la caja lo sube en cuanto hay una calidad reproducible (publicación progresiva). */
export function readyMarkerKey(prefix: string) {
  return `${prefix.replace(/\/$/, "")}/master.m3u8`;
}

/** uploading → ready si ya está el marcador; → failed si se pasó del plazo. */
export function nextStatus(r: { status: string; endedAt: Date }, exists: boolean, now = Date.now()) {
  if (r.status !== "uploading") return r.status;
  if (exists) return "ready";
  return now - r.endedAt.getTime() > UPLOAD_GIVE_UP_MS ? "failed" : "uploading";
}

export async function recordingState(room = clubCallRoom()): Promise<RecState | null> {
  if (salasCallsEnabled()) return salasRecordingState(room);
  const r = await recordingCall<RecState>({ action: "state", room });
  return r.ok && r.data ? { recording: !!r.data.recording, busy: !!r.data.busy, startedAt: r.data.startedAt ?? null } : null;
}

/**
 * Modo salas: la grabación de `room` es la fila en curso con transmisor; se confirma con ese
 * transmisor. `null` si el transmisor no contestó (no se sabe: nadie cierra la fila por un hipo).
 */
async function salasRecordingState(room: string): Promise<RecState | null> {
  const row = await db.communityRecording.findFirst({
    where: { room, status: "recording", boxUrl: { not: null } },
    orderBy: { createdAt: "desc" },
    select: { boxUrl: true },
  });
  if (!row?.boxUrl) return { recording: false, busy: false, startedAt: null };
  const st = await transmitterRoomState(row.boxUrl, room);
  if (!st) return null;
  return { recording: st.recording, busy: false, startedAt: st.startedAt, file: st.file };
}

/** Minutos que ocupan las grabaciones guardadas de un espacio (las fallidas no cuentan). */
export async function storageUsedMinutes(communityId: string): Promise<number> {
  const rows = await db.communityRecording.findMany({
    where: { communityId, status: { in: ["recording", "uploading", "ready"] } },
    select: { startedAt: true, endedAt: true, status: true, boxUrl: true, selfUpload: true },
  });
  // Lo que sale por un transmisor sin subida no se guarda: no ocupa. Lo que él sube, sí.
  return rows.filter((r) => !r.boxUrl || r.selfUpload).reduce((sum, r) => sum + recordingMinutes(r), 0);
}

/**
 * Arranca (o confirma) la grabación de la sala del día y deja su fila `recording` con el archivo
 * de la caja. Si ya se estaba grabando, gs devuelve el mismo archivo y no se duplica la fila.
 */
type StartOpts = { live?: boolean; event?: { id: string; startsAt: Date } | null; description?: string; lang?: "es" | "en" };

export async function startRecording(community: { id: string }, title: string, room = clubCallRoom(), opts: StartOpts = {}) {
  // Si se crearon los en vivo y al final no se arrancó, se deshacen: nada de videos vacíos (17-dic-2026).
  const prepared: { p: Prepared | null } = { p: null };
  const res = await startRecordingInner(community, title, room, opts, prepared);
  if (!res.ok && prepared.p) await discardPrepared(community.id, prepared.p);
  return res;
}

async function startRecordingInner(
  community: { id: string },
  title: string,
  room: string,
  opts: StartOpts,
  prepared: { p: Prepared | null },
) {
  // `live`: además de grabar, sale a los destinos de la comunidad. Aquí se crea el evento en
  // YouTube y su URL de ingesta viaja a la caja en un sobre firmado; la caja le suma los destinos
  // de su env (claves manuales). Si se pidió transmitir y no se puede, NO se graba en silencio:
  // se contesta el error, para que quien presenta no crea que está al aire.
  let liveEnvelope: string | undefined;
  let watchUrls: string[] = [];
  let liveErrors: string[] = [];
  // Transmisor (otra caja) que tomó esta transmisión, si la tomó uno.
  let viaTx: { url: string; file: string | null; startedAt: string | null } | null = null;
  // Si la transmisión lleva destinos (sale al aire) o sólo graba: para la meta de la sala en salas.
  let airing = false;
  // El sobre lo verifica la caja de ESTA sala: se firma con su secreto (hay varias desde el 9-dic-2026).
  // En salas no hay caja de salas: el sobre lo firma el transmisor (`startOnTransmitter`).
  const salas = salasCallsEnabled();
  const secret = salas ? null : (await boxForRoom(room))?.secret ?? process.env.CLUB_CALL_TICKET_SECRET;
  // Un espacio de `/en-vivo` transmite a la calidad de su plan; una comunidad normal, a 1080p.
  const space = await db.community.findUnique({ where: { id: community.id }, select: { livePlan: true, livePeriodEnd: true, liveTrialUsedAt: true, liveAirDates: true } });
  const plan = space?.livePlan ? livePlanOf(space.livePlan) : null;
  const already = !!(await recordingState(room))?.recording;
  // Prueba gratis: sólo transmite a YouTube (no hay grabación que guardar) y sólo sus 10 minutos.
  const trial = plan?.id === "prueba" ? trialAir(space?.liveTrialUsedAt) : null;
  if (trial && !already) {
    if (!opts.live) return { ok: false as const, error: "La prueba transmite a YouTube: conecta tu canal en tu panel y enciende «En vivo» antes de grabar." };
    if (trial.state === "used") return { ok: false as const, error: "Ya usaste los 10 minutos de tu prueba. Elige un plan en fixtergeek.com/en-vivo para seguir transmitiendo." };
  }
  // Tope mensual del plan (Indi): sin transmisiones disponibles no arranca, y lo dice.
  const quota = opts.live && !already ? airQuota(space?.livePlan, space?.liveAirDates, space?.livePeriodEnd) : null;
  if (quota?.counts && quota.left === 0) {
    return { ok: false as const, error: `Ya usaste las ${quota.limit} transmisiones de este mes de tu plan. Con el plan Pro son ilimitadas: cámbiate en fixtergeek.com/en-vivo.` };
  }
  // Almacenamiento lleno (Pro, Taller): transmite igual por un transmisor, pero ya no graba.
  const storageFull = !!plan?.keepsRecording && !already && !!storageOf(plan, await storageUsedMinutes(community.id))?.full;
  if (storageFull && !opts.live) {
    return { ok: false as const, error: `Tu almacenamiento de ${plan!.storageHours} h está lleno. Borra grabaciones en tu panel para grabar otra; transmitir a YouTube sigue funcionando.` };
  }
  // Grabar en parejas: el plan guarda grabación (o es una comunidad sin plan) → transmisor con subida.
  // La fila va primero: su id es la carpeta en Tigris a la que el transmisor sube desde el segundo 6.
  // En salas siempre: no hay caja de salas que guarde el MP4.
  const selfUpload = !already && !storageFull && (!plan || plan.keepsRecording) && (salas || (await selfUploadEnabled()));
  let upRow = selfUpload
    ? await db.communityRecording.create({
        data: {
          communityId: community.id, room, title, status: "recording", selfUpload: true, storageKey: "", startedAt: new Date(),
          ...(opts.event ? { eventId: opts.event.id, occurrenceAt: opts.event.startsAt } : {}),
        },
      })
    : null;
  const upPrefix = upRow ? hlsPrefixFor(community.id, upRow.id) : null;
  // Sin transmisor con núcleos para 1080p (`capacity`, vivo del 10-dic): sale por la caja de salas,
  // que es lo que salvó ese vivo a mano. Si la caja de salas ya graba otra sala, se usa el
  // transmisor chico de todos modos (con su preset rebajado) en vez de no grabar.
  const txWithFallback = async (req: Parameters<typeof startOnTransmitter>[0]) => {
    const t = await startOnTransmitter(req);
    if (t.ok || t.reason !== "capacity") return t;
    // En salas no hay caja de salas a la cual regresar: sale por el transmisor chico (preset rebajado).
    if (salas) return startOnTransmitter({ ...req, allowSmall: true });
    const main = await recordingState(room);
    if (main && !main.recording && !main.busy) return t;
    console.log(`[en-vivo] ${room}: la caja de salas está ocupada; sale por un transmisor chico`);
    return startOnTransmitter({ ...req, allowSmall: true });
  };
  /** Suelta la fila de subida en vivo para grabar en la caja de salas (MP4 + HLS al parar). */
  const toMainBox = async () => {
    if (upRow) await discardSelfUpload(upRow);
    upRow = null;
    console.log(`[en-vivo] ${room}: ningún transmisor libre aguanta 1080p; sale por la caja de salas`);
  };
  if (upRow && upPrefix) await db.communityRecording.update({ where: { id: upRow.id }, data: { storageKey: `${upPrefix}/master.m3u8` } });
  // El motivo técnico va al registro; a quien graba sólo se le dice qué pasó y qué hacer.
  const noTx = (why: string) => {
    console.warn(`[en-vivo] ${room}: sin transmisor para grabar (${why})`);
    return "No hay un transmisor disponible para grabar. Vuelve a intentarlo en un par de minutos.";
  };
  if (opts.live && (secret || salas) && !already) {
    const p = await prepareBroadcasts(community.id, { title, description: opts.description });
    prepared.p = p;
    const height = plan?.height;
    const maxMinutes = trial ? trial.minutesLeft : liveCapMinutes(plan?.id ?? null, space?.livePeriodEnd ?? null);
    const urls = p.targets.map((t) => t.url);
    airing = urls.length > 0;
    // Los planes sin grabación salen por un transmisor: así dos clientes transmiten a la vez. Sin
    // transmisor libre (o sin configurar) sale por el grabador de la caja de salas, como siempre.
    if (upRow && upPrefix) {
      const t = await txWithFallback({ room, title, urls, height, maxMinutes, trial: plan?.id === "prueba", upload: { prefix: upPrefix }, ...(opts.lang === "en" ? { lang: "en" as const } : {}) });
      if (!t.ok && t.reason === "capacity" && !salas) await toMainBox();
      else if (!t.ok) {
        await discardSelfUpload(upRow);
        return { ok: false as const, error: noTx(t.error ?? t.reason) };
      } else viaTx = t;
    } else if ((salas || plan) && (salas || !plan!.keepsRecording || storageFull) && urls.length && (salas || (await loadTransmitters()).length)) {
      const t = await txWithFallback({ room, title, urls, height, maxMinutes, trial: plan?.id === "prueba", ...(opts.lang === "en" ? { lang: "en" as const } : {}) });
      if (t.ok) viaTx = t;
      else if (salas) return { ok: false as const, error: noTx(t.error ?? t.reason) };
      else console.error(`[en-vivo] sin transmisor para ${room} (${t.reason}${t.error ? `: ${t.error}` : ""}); sale por la caja de salas`);
    }
    if (storageFull && !viaTx) return { ok: false as const, error: `Tu almacenamiento de ${plan!.storageHours} h está lleno y no hay transmisor libre para salir sin grabar. Borra grabaciones en tu panel e inténtalo de nuevo.` };
    if (!viaTx && urls.length && secret) liveEnvelope = signLiveEnvelope({ room, urls, ...(height ? { height } : {}), ...(maxMinutes ? { maxMinutes } : {}) }, secret);
    watchUrls = p.watchUrls;
    liveErrors = p.errors;
  } else if (upRow && upPrefix) {
    // Sólo grabar (sin «En vivo»): el transmisor graba y sube, sin destinos.
    const t = await txWithFallback({ room, title, urls: [], height: plan?.height, upload: { prefix: upPrefix }, ...(opts.lang === "en" ? { lang: "en" as const } : {}) });
    if (!t.ok && t.reason === "capacity" && !salas) await toMainBox();
    else if (!t.ok) {
      await discardSelfUpload(upRow);
      return { ok: false as const, error: noTx(t.error ?? t.reason) };
    } else viaTx = t;
  }
  // Salas: sin transmisor no hay quién grabe. Si ya se grababa, se confirma sin tocar nada.
  if (salas && !viaTx) {
    if (already) return { ok: true as const, watchUrls, liveErrors };
    if (upRow) await discardSelfUpload(upRow);
    if (opts.live) return { ok: false as const, error: ["No se pudo transmitir: conecta YouTube o Facebook en tu panel", ...liveErrors].join(". ") };
    return { ok: false as const, error: "Tu plan transmite en vivo pero no guarda grabaciones. Para grabar, sube al plan Pro en fixtergeek.com/en-vivo." };
  }
  // Salas: todos en la sala se enteran de que se graba (y de si va al aire).
  if (salas && viaTx) await salasMeta(room, { recording: true, live: airing }).catch(() => false);
  // `lang: "en"`: el grabador pinta la sala en inglés (lo que ve quien mira el en vivo).
  const r = viaTx
    ? { ok: true, status: 200, data: { recording: true, busy: false, startedAt: viaTx.startedAt, file: viaTx.file } as RecState & { error?: string } }
    : await recordingCall<RecState>({ action: "start", room, title, live: !!opts.live, ...(liveEnvelope ? { liveEnvelope } : {}), ...(opts.lang === "en" ? { lang: "en" as const } : {}) });
  if (upRow && viaTx) {
    // Fila ya creada: sólo se anota qué transmisor la tiene. Sin MP4 (`boxFile` null): no hay nada que reintentar en una caja.
    await db.communityRecording.update({ where: { id: upRow.id }, data: { boxUrl: viaTx.url, ...(viaTx.startedAt ? { startedAt: new Date(viaTx.startedAt) } : {}) } });
    if (trial?.state === "ready") await db.community.update({ where: { id: community.id }, data: { liveTrialUsedAt: new Date() } }).catch(() => null);
    if (quota?.counts && opts.live) {
      await db.community.update({ where: { id: community.id }, data: { liveAirDates: { push: new Date() } } }).catch((e) => console.error("[en-vivo] no se anotó la transmisión del mes", e));
    }
    return { ok: true as const, watchUrls, liveErrors };
  }
  if (!r.ok || !r.data) {
    const why = r.data?.error ?? "No se pudo grabar";
    return { ok: false as const, error: opts.live ? [`No se pudo transmitir (${why})`, ...liveErrors, "Para sólo grabar, apaga «En vivo»."].join(". ") : why };
  }
  // La prueba empieza a contar en su primer arranque; si se corta, puede reanudar lo que le quede.
  if (trial?.state === "ready") await db.community.update({ where: { id: community.id }, data: { liveTrialUsedAt: new Date() } }).catch(() => null);
  // Esta transmisión cuenta contra el tope del mes (un rearranque tras un corte no gasta otra).
  if (quota?.counts && (viaTx || liveEnvelope)) {
    await db.community.update({ where: { id: community.id }, data: { liveAirDates: { push: new Date() } } }).catch((e) => console.error("[en-vivo] no se anotó la transmisión del mes", e));
  }
  const file = r.data.file ?? null;
  const existing = await db.communityRecording.findFirst({
    where: { communityId: community.id, status: "recording", room },
    orderBy: { createdAt: "desc" },
  });
  if (existing) {
    if (file && existing.boxFile !== file) {
      await db.communityRecording.update({ where: { id: existing.id }, data: { boxFile: file, ...(viaTx ? { boxUrl: viaTx.url } : {}) } });
    }
  } else {
    const row = await db.communityRecording.create({
      data: {
        communityId: community.id,
        room,
        title,
        status: "recording",
        boxFile: file,
        ...(viaTx ? { boxUrl: viaTx.url } : {}),
        storageKey: "",
        startedAt: r.data.startedAt ? new Date(r.data.startedAt) : new Date(),
        ...(opts.event ? { eventId: opts.event.id, occurrenceAt: opts.event.startsAt } : {}),
      },
    });
    const prefix = hlsPrefixFor(community.id, row.id);
    await db.communityRecording.update({ where: { id: row.id }, data: { storageKey: `${prefix}/master.m3u8` } });
  }
  return { ok: true as const, watchUrls, liveErrors };
}

/**
 * Tope en minutos de una transmisión del pase por llamada: se corta cuando cierra su ventana.
 * Los planes mensuales no llevan tope propio (queda el de la caja). La prueba usa `trialAir`.
 */
export function liveCapMinutes(planId: string | null, periodEnd: Date | null, now = Date.now()): number | undefined {
  if (planId !== "pase" || !periodEnd) return undefined;
  return Math.min(720, Math.max(1, Math.ceil((periodEnd.getTime() - now) / 60_000)));
}

/** Pide a la caja el HLS de una fila (parando la grabación si sigue). */
async function finish(row: { id: string; communityId: string; room: string; boxFile: string | null; boxUrl?: string | null; selfUpload?: boolean | null }) {
  // La grabó y la sube un transmisor: se detiene allá y él publica el master al terminar de subir.
  if (row.boxUrl && row.selfUpload) {
    const t = await stopOnTransmitter(row.boxUrl, row.room, null);
    if (!t.ok) return { ok: false as const, error: t.error ?? "No se pudo detener" };
    if (salasCallsEnabled()) await salasMeta(row.room, { recording: false, live: false }).catch(() => false);
    await db.communityRecording.update({ where: { id: row.id }, data: { status: "uploading", endedAt: new Date() } });
    return { ok: true as const };
  }
  // La transmitió un transmisor: se detiene allá, se tira su MP4 y la fila se va (no hay grabación que guardar).
  if (row.boxUrl) {
    const t = await stopOnTransmitter(row.boxUrl, row.room, row.boxFile);
    if (!t.ok) return { ok: false as const, error: t.error ?? "No se pudo detener" };
    if (salasCallsEnabled()) await salasMeta(row.room, { recording: false, live: false }).catch(() => false);
    await db.communityRecording.delete({ where: { id: row.id } }).catch(() => null);
    return { ok: true as const };
  }
  const prefix = hlsPrefixFor(row.communityId, row.id);
  const r = await recordingCall<{ file: string; bytes: number | null }>(
    { action: "stop", room: row.room, hlsPrefix: prefix, ...(row.boxFile ? { file: row.boxFile } : {}) },
    { timeoutMs: STOP_TIMEOUT_MS }
  );
  // Sin respuesta (timeout) la caja pudo haber parado igual: se marca `uploading` y el HEAD dirá.
  const answered = r.data !== null;
  if (answered && (!r.ok || !r.data?.file)) return { ok: false as const, error: r.data?.error ?? "No se pudo detener" };
  await db.communityRecording.update({
    where: { id: row.id },
    data: {
      status: "uploading",
      endedAt: new Date(),
      ...(r.data?.file ? { boxFile: r.data.file } : {}),
      ...(r.data?.bytes ? { bytes: r.data.bytes } : {}),
    },
  });
  return { ok: true as const };
}

export async function stopRecording(
  community: { id: string },
  title: string,
  room = clubCallRoom(),
  event?: { id: string; startsAt: Date } | null
) {
  let row = await db.communityRecording.findFirst({
    where: { communityId: community.id, status: "recording", room },
    orderBy: { createdAt: "desc" },
  });
  if (!row) {
    // Sin fila y la caja no graba esta sala: no hay nada que detener (un segundo «Detener», un
    // doble clic o un reintento). Antes aquí se arrancaba una grabación para cerrarla enseguida:
    // dejaba un MP4 de 3 s sin cerrar y el 12-nov tumbó el servidor de la caja 94 s.
    const state = await recordingState(room);
    if (!state?.recording) return { ok: true as const };
    // La caja sí graba pero no hay fila (arrancó desde la sala suelta): `start` la registra sin duplicar.
    const s = await startRecording(community, title, room, { event });
    if (!s.ok) return s;
    row = await db.communityRecording.findFirst({
      where: { communityId: community.id, status: "recording", room },
      orderBy: { createdAt: "desc" },
    });
    if (!row) return { ok: false as const, error: "No se está grabando" };
  }
  const done = await finish(row);
  // Además de cortar el RTMP, se termina en Facebook el en vivo de este «Grabar» (si hubo).
  await endFacebookLive(community.id).catch(() => false);
  return done;
}

/** «Reintentar» del anfitrión: vuelve a pedir el HLS del archivo de la caja. */
export async function retryRecording(communityId: string, id: string) {
  const row = await db.communityRecording.findFirst({ where: { id, communityId } });
  if (!row?.boxFile) return { ok: false as const, error: "Esta grabación no tiene archivo en la caja" };
  return finish(row);
}

/**
 * Filas `recording` cuya sala ya no se graba (el anfitrión se fue sin parar y la caja paró sola):
 * se pide el HLS de su archivo. Se espera 1 min tras arrancar para no pisar el arranque.
 */
async function reconcile(communityId: string) {
  const open = await db.communityRecording.findMany({ where: { communityId, status: "recording" } });
  for (const row of open) {
    if (Date.now() - row.createdAt.getTime() < 60_000) continue;
    const state = await recordingState(row.room);
    if (state && !state.recording) await finish(row).catch(() => null);
  }
}

/** Tema de una grabación: el que puso el anfitrión o, sin él, lo que va antes de « · » en el título. */
export function recordingTopic(r: { topic?: string | null; title: string }) {
  return r.topic?.trim() || r.title.split(" · ")[0].trim() || "Llamadas";
}

/** Último barrido de residuos por espacio (en memoria: basta con que corra de vez en cuando). */
const lastSweep = new Map<string, number>();
const SWEEP_EVERY_MS = 6 * 60 * 60_000;
async function sweepOrphans(communityId: string) {
  if (Date.now() - (lastSweep.get(communityId) ?? 0) < SWEEP_EVERY_MS || !(await selfUploadEnabled())) return;
  lastSweep.set(communityId, Date.now());
  const loadKeep = async () =>
    new Set((await db.communityRecording.findMany({ where: { communityId }, select: { id: true } })).map((x) => x.id));
  void sweepClubRecordingOrphans(communityId, loadKeep).catch(() => null);
}

/** Grabaciones del club; de paso cierra las abandonadas y confirma las que se estaban subiendo. */
export async function listRecordings(communityId: string, canMod: boolean) {
  await reconcile(communityId).catch(() => null);
  const notHidden = { OR: [{ hiddenAt: null }, { hiddenAt: { isSet: false } }] };
  const rows = await db.communityRecording.findMany({
    where: { communityId, ...(canMod ? {} : notHidden) },
    orderBy: { createdAt: "desc" },
    take: 500,
  });
  for (const r of rows.filter((x) => x.status === "uploading")) {
    const marker = readyMarkerKey(r.storageKey.replace(/\/master\.m3u8$/, ""));
    const status = nextStatus(r, await fileExist(marker, 3600, false));
    if (status !== r.status) {
      await db.communityRecording.update({ where: { id: r.id }, data: { status } });
      r.status = status;
      // Subida en vivo que nunca se publicó: lo que alcanzó a subir no se puede reproducir ni reintentar. Fuera.
      if (status === "failed" && r.selfUpload) await removeClubRecordingFiles(communityId, r.id);
    }
  }
  void sweepOrphans(communityId).catch(() => null);
  return rows
    .filter((r) => canMod || r.status === "ready" || r.status === "uploading")
    .map((r) => ({
      id: r.id,
      title: r.title,
      topic: recordingTopic(r),
      topicSet: !!r.topic?.trim(),
      status: r.status,
      endedAt: (r.status === "recording" ? r.createdAt : r.endedAt).toISOString(),
      minutes:
        r.startedAt && r.status !== "recording"
          ? Math.max(1, Math.round((r.endedAt.getTime() - r.startedAt.getTime()) / 60_000))
          : null,
      hidden: !!r.hiddenAt,
      eventId: r.eventId ?? null,
      canRetry: canMod && r.status === "failed" && !!r.boxFile,
      poster: r.status === "ready" ? buildHlsProxyUrl(r.storageKey.replace(/master\.m3u8$/, "poster.jpg")) : null,
      // Momentos (paso 1): sólo el anfitrión los ve mientras no haya pantalla de repetición.
      moments: canMod ? ((r.moments as { s: number; e: number; title: string; summary: string }[] | null) ?? null) : null,
      momentsApproved: canMod && !!r.momentsApprovedAt,
    }));
}

/** URL del proxy HLS firmada para una grabación lista, o null. Quien llama ya revisó la membresía. */
export async function recordingPlayUrl(communityId: string, id: string, opts: { includeHidden?: boolean } = {}) {
  if (!/^[a-f0-9]{24}$/.test(id)) return null;
  const r = await db.communityRecording.findFirst({ where: { id, communityId, status: "ready" } });
  // El anfitrión ve también las ocultas: es como decide si borrarlas.
  if (!r || (r.hiddenAt && !opts.includeHidden)) return null;
  return buildHlsProxyUrl(r.storageKey);
}

/** Lo que pide el reproductor oficial: video, subtítulos y la base del storyboard, firmados. */
export async function recordingPlayAssets(communityId: string, id: string, opts: { includeHidden?: boolean } = {}) {
  if (!/^[a-f0-9]{24}$/.test(id)) return null;
  const r = await db.communityRecording.findFirst({ where: { id, communityId, status: "ready" } });
  if (!r || (r.hiddenAt && !opts.includeHidden)) return null;
  const src = buildHlsProxyUrl(r.storageKey);
  if (!src) return null;
  const hlsDir = r.storageKey.replace(/\/[^/]*$/, "/"); // …/hls/
  return {
    src,
    title: r.title,
    // whisper deja `subtitulos.vtt` junto al master; si aún no estaba, el botón de CC no sale.
    captions: buildHlsProxyUrl(hlsDir + "subtitulos.vtt"),
    storyboardBase: hlsDir.replace(/hls\/$/, ""), // …/<video>/
  };
}

/**
 * Borra una grabación sin dejar residuos: la fila (con su transcript y momentos), sus archivos en
 * Tigris (HLS, póster, storyboard) y lo que quede en la caja (MP4, wav, subtítulos).
 * Mientras se graba o se sube no se borra: la caja seguiría escribiendo archivos sin dueño.
 */
export async function deleteRecording(communityId: string, id: string) {
  const row = await db.communityRecording.findFirst({ where: { id, communityId }, select: { id: true, status: true, boxFile: true, createdAt: true } });
  if (!row) return { ok: true as const, files: 0, storage: true, box: true };
  if (row.status === "recording") return { ok: false as const, error: "Esta grabación sigue en curso. Detenla antes de borrarla." };
  if (row.status === "uploading" && Date.now() - row.createdAt.getTime() < 6 * 60 * 60 * 1000) {
    return { ok: false as const, error: "Esta grabación todavía se está subiendo. Espera a que termine (o a que falle) para borrarla." };
  }
  await db.communityRecording.delete({ where: { id: row.id } });
  const files = await removeClubRecordingFiles(communityId, row.id);
  const box = row.boxFile ? await boxDeleteRecording(row.boxFile) : true;
  if (files === null || !box) console.error(`[club-recording] borrado con residuos: rec=${row.id} tigris=${files === null ? "falló" : "ok"} caja=${box ? "ok" : `falló (${row.boxFile})`}`);
  return { ok: true as const, files: files ?? 0, storage: files !== null, box };
}

export type SharedPage = { title: string; space: string; date: string; minutes: number | null; poster: string | null; src: string };

/**
 * Grabación abierta por su liga pública (`/en-vivo/v/…`) o su reproductor para insertar (`/en-vivo/embed/…`).
 * Sólo abre con la llave del id, si está lista, no oculta y el plan del espacio todavía guarda grabaciones.
 * Con `?json=1` contesta las URLs firmadas del reproductor y con `?storyboard=1` el VTT de miniaturas;
 * si no, regresa los datos de la página.
 */
export async function sharedRecording(request: Request, id: string, key: string | undefined): Promise<{ response: Response } | { page: SharedPage } | null> {
  if (!/^[a-f0-9]{24}$/.test(id) || !isRecordingShareKey(id, key)) return null;
  const row = await db.communityRecording.findFirst({
    where: { id, status: "ready" },
    select: { title: true, startedAt: true, endedAt: true, storageKey: true, hiddenAt: true, community: { select: { id: true, name: true, livePlan: true } } },
  });
  if (!row || row.hiddenAt || !row.community.livePlan || !livePlanOf(row.community.livePlan).keepsRecording) return null;
  const url = new URL(request.url);
  if (url.searchParams.has("json") || url.searchParams.has("storyboard")) {
    const assets = await recordingPlayAssets(row.community.id, id);
    if (!assets) return null;
    if (url.searchParams.has("storyboard")) {
      const vtt = await signedStoryboardVtt(assets.storyboardBase);
      return { response: vtt ? storyboardResponse(vtt) : new Response("Sin storyboard", { status: 404 }) };
    }
    return {
      response: Response.json(
        { src: assets.src, title: assets.title, captions: assets.captions, storyboard: `${url.pathname}?storyboard=1` },
        { headers: { "Cache-Control": "no-store" } }
      ),
    };
  }
  return {
    page: {
      title: row.title,
      space: row.community.name,
      date: (row.startedAt ?? row.endedAt).toISOString(),
      minutes: row.startedAt ? Math.max(1, Math.round((row.endedAt.getTime() - row.startedAt.getTime()) / 60_000)) : null,
      poster: buildHlsProxyUrl(row.storageKey.replace(/master\.m3u8$/, "poster.jpg")),
      src: `${url.pathname}?json=1`,
    },
  };
}

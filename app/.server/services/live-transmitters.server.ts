// Transmisores de `/en-vivo` (8-dic-2026).
//
// La caja de salas (`CLUB_CALL_BOX_URL`) tiene UN grabador: sólo puede transmitir una sala a la
// vez. Los transmisores son cajas chicas de la misma plantilla que no reciben gente: entran a una
// sala de la caja de salas como grabador oculto (con un pase que ella emite), componen el video y
// lo mandan a YouTube. Uno por transmisión; duermen cuando no transmiten.
//
// Registro (9-dic-2026): los transmisores viven en la DB (`LiveTransmitter`), se dan de alta y se
// apagan desde /admin/ajustes. Su ADMIN_TOKEN y EVENT_TICKET_SECRET van cifrados con la bóveda
// (AES-256-GCM, `STREAM_KEYS_MASTER`): la única env que queda es la llave maestra.
// `trialOnly`: reservado para pruebas gratis (una prueba es decisión de compra y no espera).
// Migración: si la tabla está vacía y existe la env vieja `LIVE_TX_BOXES`, se importa una vez.
//
// Planes sin grabación (prueba, por llamada, Indi): el transmisor sólo transmite y tira el MP4 al parar.
// Con `upload` (9-dic-2026, «en parejas + S3»): el transmisor además sube la grabación por segmentos
// directo a Tigris en `upload.prefix` y al parar publica el master; no deja MP4 en ninguna caja.
// Sin `LIVE_TX_BOXES`, o sin transmisor libre, los planes sin grabación salen por la caja de salas.
//
// Salas de gs (13-dic-2026, `CLUB_CALLS=salas`): el pase de grabador lo da salas.ghosty.page
// (`/recorder`) y el transmisor entra a la sala de SU SFU (`<tenant>--<sala>`). No hay caja de salas
// a la que avisarle quién transmite (`/admin/recorder/remote`): el estado lo empuja club-recording
// con la meta de la sala.
import { db } from "~/.server/db";
import { decryptSecret, encryptSecret, vaultIsConfigured } from "~/.server/live/secret-vault.server";
import { boxPost } from "~/.server/services/club-call-box.server";
import { signLiveEnvelope } from "~/.server/services/club-live.server";
import { salasCallsEnabled, salasRecorder, salasSfuRoom } from "~/.server/services/salas.server";
import { createCallBox, destroyCallBox, encSecret, withProvisionLock, waitProvision } from "~/.server/services/call-boxes.server";

export type Transmitter = { url: string; token: string; secret: string; trialOnly?: boolean };

type TxState = { recording?: boolean; id?: string | null; room?: string | null; startedAt?: string | number | null; live?: string[]; cpus?: number };

// ── Capacidad (vivo del club, 10-dic-2026) ────────────────────────────────────
// Los transmisores de 3 vCPU no aguantaron 1080p con subida en vivo y YouTube + Facebook: carga
// 3.5, ffmpeg al 133 %, YouTube trabado y Facebook cayéndose cada segundo. Se apagaron a mano y la
// caja de salas (8 vCPU) lo sacó sin problema. Ahora 1080p sólo va a un transmisor con núcleos de
// sobra; el que no reporta sus núcleos (`cpus` en `/rec/state`, plantilla anterior al 10-dic) se
// toma por los 3 vCPU de hoy. 720p cabe en cualquiera.
/** vCPU mínimos para 1080p al aire (encode principal + 480p + Chromium compone). */
export const TX_MIN_VCPU_LIVE_1080 = Number(process.env.LIVE_TX_MIN_VCPU_1080) || 6;
/** vCPU mínimos para 1080p sólo grabando (sin destinos que se traben). */
export const TX_MIN_VCPU_REC_1080 = Number(process.env.LIVE_TX_MIN_VCPU_REC_1080) || 4;
const TX_ASSUMED_VCPU = Number(process.env.LIVE_TX_DEFAULT_VCPU) || 3;

/** ¿Este transmisor aguanta la petición? */
export function txFits(state: Pick<TxState, "cpus"> | null, req: { height?: 720 | 1080; urls: string[] }): boolean {
  if (req.height === 720) return true;
  const cpus = typeof state?.cpus === "number" && state.cpus > 0 ? state.cpus : TX_ASSUMED_VCPU;
  return cpus >= (req.urls.length ? TX_MIN_VCPU_LIVE_1080 : TX_MIN_VCPU_REC_1080);
}
type Answer = { ok: boolean; status: number; json: Record<string, unknown> | null };

const STATE_TIMEOUT_MS = 6_000;
const START_TIMEOUT_MS = 45_000;
const STOP_TIMEOUT_MS = 120_000;

/** Formato de la env vieja `LIVE_TX_BOXES` (sólo para importarla); una entrada mal formada se ignora. */
export function parseLegacyTransmitters(raw = process.env.LIVE_TX_BOXES): Transmitter[] {
  if (!raw?.trim()) return [];
  let list: unknown;
  try {
    list = JSON.parse(raw);
  } catch {
    console.error("[en-vivo] LIVE_TX_BOXES no es JSON válido");
    return [];
  }
  if (!Array.isArray(list)) return [];
  return list.flatMap((t) => {
    const url = typeof t?.url === "string" ? t.url.trim().replace(/\/+$/, "") : "";
    if (!/^https:\/\/[a-z0-9.-]+(:\d+)?$/i.test(url) || typeof t.token !== "string" || typeof t.secret !== "string" || !t.token || !t.secret) return [];
    return [{ url, token: t.token, secret: t.secret, ...(t.trialOnly ? { trialOnly: true } : {}) }];
  });
}

/** Prisma `Bytes` pide un Uint8Array propio. */
const enc = (plain: string) => new Uint8Array(encryptSecret(plain));

export const TX_URL_RE = /^https:\/\/[a-z0-9.-]+(:\d+)?$/i;
const TTL_MS = 15_000;
let cached: { at: number; all: (Transmitter & { enabled: boolean })[] } | null = null;

/** Si la tabla está vacía y queda la env vieja, la importa cifrada (una vez). */
async function importLegacy() {
  const legacy = parseLegacyTransmitters();
  if (!legacy.length || !vaultIsConfigured() || (await db.liveTransmitter.count()) > 0) return;
  for (const [i, t] of legacy.entries()) {
    await db.liveTransmitter
      .create({ data: { name: `Transmisor ${i + 1}`, url: t.url, tokenEnc: enc(t.token), secretEnc: enc(t.secret), trialOnly: !!t.trialOnly } })
      .catch((e) => console.error("[en-vivo] no importé el transmisor", t.url, e instanceof Error ? e.message : e));
  }
  console.log(`[en-vivo] importados ${legacy.length} transmisores de LIVE_TX_BOXES a la DB; ya se puede borrar la env`);
}

/**
 * Transmisores de la DB, descifrados y en caché corta. Por defecto sólo los encendidos (los que
 * toman transmisiones nuevas); `all` incluye los apagados, para poder parar lo que tengan.
 */
export async function loadTransmitters(opts: { all?: boolean } = {}): Promise<Transmitter[]> {
  if (!cached || Date.now() - cached.at > TTL_MS) {
    try {
      await importLegacy();
      const rows = await db.liveTransmitter.findMany({ orderBy: { name: "asc" } });
      cached = {
        at: Date.now(),
        all: rows.flatMap((r) => {
          try {
            return [{ url: r.url, token: decryptSecret(r.tokenEnc), secret: decryptSecret(r.secretEnc), enabled: r.enabled, ...(r.trialOnly ? { trialOnly: true } : {}) }];
          } catch (e) {
            console.error(`[en-vivo] no pude descifrar el transmisor ${r.name}:`, e instanceof Error ? e.message : e);
            return [];
          }
        }),
      };
    } catch (e) {
      console.error("[en-vivo] no pude leer los transmisores:", e instanceof Error ? e.message : e);
      if (!cached) return [];
    }
  }
  return cached.all.filter((t) => opts.all || t.enabled).map(({ enabled: _e, ...t }) => t);
}

/** Alta o actualización de un transmisor desde el admin. Los secretos sólo se escriben, nunca se leen de vuelta. */
export async function saveTransmitter(input: { id?: string; name: string; url: string; token?: string; secret?: string; trialOnly: boolean; enabled: boolean }) {
  const url = input.url.trim().replace(/\/+$/, "");
  const name = input.name.trim().slice(0, 60);
  if (!name) return { ok: false as const, error: "Falta el nombre" };
  if (!TX_URL_RE.test(url)) return { ok: false as const, error: "La URL debe ser https://host (sin ruta)" };
  if (!vaultIsConfigured()) return { ok: false as const, error: "Falta STREAM_KEYS_MASTER: no hay con qué cifrar" };
  const secrets = {
    ...(input.token?.trim() ? { tokenEnc: enc(input.token.trim()) } : {}),
    ...(input.secret?.trim() ? { secretEnc: enc(input.secret.trim()) } : {}),
  };
  if (input.id) {
    await db.liveTransmitter.update({ where: { id: input.id }, data: { name, url, trialOnly: input.trialOnly, enabled: input.enabled, ...secrets } });
  } else {
    if (!secrets.tokenEnc || !secrets.secretEnc) return { ok: false as const, error: "Un transmisor nuevo necesita su ADMIN_TOKEN y su EVENT_TICKET_SECRET" };
    if (await db.liveTransmitter.findFirst({ where: { url } })) return { ok: false as const, error: "Ya hay un transmisor con esa URL" };
    await db.liveTransmitter.create({ data: { name, url, trialOnly: input.trialOnly, enabled: input.enabled, tokenEnc: secrets.tokenEnc, secretEnc: secrets.secretEnc } });
  }
  cached = null;
  return { ok: true as const };
}

/**
 * Para el admin: sin secretos y SIN preguntarle nada a las cajas. Preguntar por su URL pública
 * despierta a una caja dormida y le reinicia el reloj de 5 min: abrir el admin las tenía prendidas.
 * El estado en vivo está en la tarjeta «FixterGeek en vivo» de ghosty.studio/admin/cajas.
 */
export async function listTransmittersForAdmin() {
  await importLegacy().catch(() => null);
  return db.liveTransmitter.findMany({ orderBy: { name: "asc" }, select: { id: true, name: true, url: true, trialOnly: true, enabled: true, auto: true, updatedAt: true } });
}

/** Sólo pruebas. */
export function clearTransmittersCache() {
  cached = null;
}

/** Una llamada a un transmisor. `json: null` = no contestó. */
async function call(tx: Transmitter, path: string, payload: unknown | undefined, timeoutMs: number): Promise<Answer> {
  try {
    const res = await fetch(`${tx.url}${path}`, {
      method: payload === undefined ? "GET" : "POST",
      headers: { Authorization: `Bearer ${tx.token}`, "Cache-Control": "no-store", ...(payload === undefined ? {} : { "content-type": "application/json" }) },
      ...(payload === undefined ? {} : { body: JSON.stringify(payload) }),
      signal: AbortSignal.timeout(timeoutMs),
    });
    const json = ((await res.json().catch(() => ({}))) ?? {}) as Record<string, unknown>;
    if (!res.ok) console.error(`[en-vivo] el transmisor ${path} contestó ${res.status}: ${String(json.error ?? "")}`);
    return { ok: res.ok, status: res.status, json };
  } catch (e) {
    console.error(`[en-vivo] no pude llamar al transmisor ${path}:`, e instanceof Error ? e.message : e);
    return { ok: false, status: 502, json: null };
  }
}

// Un transmisor dormido despierta con la primera petición, pero tarda unos segundos en escuchar:
// mientras, el router contesta 502 «upstream unreachable» (17-dic: así falló un «Grabar»).
const WAKE_MS = process.env.VITEST ? 30 : 45_000;
const WAKE_POLL_MS = process.env.VITEST ? 5 : 1_500;
const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));
/** Espera a que el transmisor conteste `/health`. `false` si no despertó a tiempo. */
async function waitAwake(tx: Transmitter): Promise<boolean> {
  const until = Date.now() + WAKE_MS;
  while (Date.now() < until) {
    const ok = await fetch(`${tx.url}/health`, { cache: "no-store", signal: AbortSignal.timeout(5_000) })
      .then((r) => r.ok)
      .catch(() => false);
    if (ok) return true;
    await sleep(WAKE_POLL_MS);
  }
  return false;
}
const wakeStatus = (status: number) => status === 502 || status === 503 || status === 504;

const stateOf = async (tx: Transmitter): Promise<TxState | null> => {
  let r = await call(tx, "/rec/state", undefined, STATE_TIMEOUT_MS);
  // Despertando: se espera a que escuche y se pregunta otra vez.
  if (!r.ok && wakeStatus(r.status) && (await waitAwake(tx))) r = await call(tx, "/rec/state", undefined, STATE_TIMEOUT_MS);
  return r.ok ? (r.json as TxState) : null;
};

/**
 * ¿El transmisor `url` graba `room`? (modo salas: no hay caja de salas que conteste por él).
 * `null` si el transmisor no contestó o ya no existe en el registro.
 */
export async function transmitterRoomState(url: string, room: string, list?: Transmitter[]): Promise<{ recording: boolean; startedAt: string | null; file: string | null } | null> {
  list ??= await loadTransmitters({ all: true });
  const tx = list.find((t) => t.url === url.replace(/\/+$/, ""));
  if (!tx) return null;
  const state = await stateOf(tx);
  if (!state) return null;
  const mine = !!state.recording && state.room === (salasCallsEnabled() ? salasSfuRoom(room) : room);
  return { recording: mine, startedAt: mine ? isoOf(state.startedAt) : null, file: mine ? fileOf(state.id) : null };
}

/**
 * En qué orden se intenta: una prueba toma primero el reservado y luego cualquiera; una
 * transmisión de pago nunca toma el reservado.
 */
export function candidatesFor(list: Transmitter[], trial: boolean): Transmitter[] {
  return trial ? [...list.filter((t) => t.trialOnly), ...list.filter((t) => !t.trialOnly)] : list.filter((t) => !t.trialOnly);
}

const fileOf = (id: unknown) => (typeof id === "string" && /^[\w.-]+$/.test(id) ? `${id}.mp4` : null);
const isoOf = (t: unknown) => (typeof t === "string" || typeof t === "number" ? new Date(t).toISOString() : null);

export type TxStart =
  | { ok: true; url: string; file: string | null; startedAt: string | null }
  /**
   * `none`: no hay transmisor libre (o no hay configurados). `pass`: la caja de salas no dio el pase.
   * `capacity`: hay libres pero ninguno tiene núcleos para esta calidad (ver `txFits`): quien llama
   * decide si sale por la caja de salas o repite con `allowSmall`.
   */
  | { ok: false; reason: "none" | "pass" | "start" | "capacity"; error?: string };

/**
 * Arranca la transmisión de `room` (sala de la caja de salas) en un transmisor libre. Si la sala
 * ya la transmite uno, contesta ése sin arrancar otro.
 */
type TxRequest = { room: string; title: string; urls: string[]; height?: 720 | 1080; maxMinutes?: number; lang?: "en"; trial?: boolean; upload?: { prefix: string }; allowSmall?: boolean };

/**
 * Arranca en un transmisor libre; si no hay ninguno, levanta otro (bajo demanda) y espera a que
 * nazca (~1–2 min) para arrancar ahí. Tras arrancar, deja otro libre dormido para el siguiente.
 */
export async function startOnTransmitter(req: TxRequest, list?: Transmitter[]): Promise<TxStart> {
  const first = await startOnce(req, list);
  if (first.ok) {
    void keepSpareTransmitter();
    return first;
  }
  // La caja de salas falló, es una prueba con lista fija, o sobran transmisores pero chicos: levantar
  // otro igual de chico no arregla nada.
  if (first.reason === "pass" || first.reason === "capacity" || list) return first;
  console.log(`[en-vivo] sin transmisor libre para ${req.room}: levanto otro`);
  await keepSpareTransmitter({ force: true });
  await waitProvision("tx", 180_000);
  const second = await startOnce(req);
  if (second.ok) void keepSpareTransmitter();
  return second;
}

async function startOnce(req: TxRequest, list?: Transmitter[]): Promise<TxStart> {
  list ??= await loadTransmitters();
  if (!list.length) return { ok: false, reason: "none" };
  // EN ORDEN y uno por uno: preguntarle a un transmisor lo despierta. Así los de desborde
  // (tx-4…) duermen hasta que los primeros estén ocupados, en vez de despertar todos en cada «Grabar».
  let pass: { ws: string; token: string } | null = null;
  // La sala como la ve el transmisor: en salas es la del SFU (la que devuelve `/recorder`).
  const salas = salasCallsEnabled();
  let txRoom = salas ? salasSfuRoom(req.room) : req.room;
  let lastError = "", sawFree = false, sawSmall = false;
  for (const tx of candidatesFor(list, !!req.trial)) {
    const state = await stateOf(tx);
    if (state?.recording && state.room === txRoom) return { ok: true, url: tx.url, file: fileOf(state.id), startedAt: isoOf(state.startedAt) };
    if (!state || state.recording) continue;
    if (!req.allowSmall && !txFits(state, req)) {
      sawSmall = true;
      continue;
    }
    sawFree = true;
    // Pase de grabador de la caja de salas (se pide una vez): con él el transmisor entra oculto a la sala.
    if (!pass && salas) {
      const p = await salasRecorder(req.room);
      if (!p) return { ok: false, reason: "pass" };
      pass = { ws: p.ws, token: p.token };
      txRoom = p.room;
    }
    if (!pass) {
      const p = await boxPost("/admin/recorder/token", { room: req.room }, 10_000, req.room);
      const ws = p?.ok ? String(p.json?.ws ?? "") : "", token = p?.ok ? String(p.json?.token ?? "") : "";
      if (!ws || !token) return { ok: false, reason: "pass" };
      pass = { ws, token };
    }
    const { ws, token } = pass;
    // El sobre es de un solo uso y va firmado con el secreto de ESE transmisor: uno por intento.
    // Sin destinos (sólo grabar) no hay sobre: la caja graba a 1080p sin salir al aire.
    const live = req.urls.length > 0;
    const liveEnvelope = live ? signLiveEnvelope({ room: txRoom, urls: req.urls, ...(req.height ? { height: req.height } : {}), ...(req.maxMinutes ? { maxMinutes: req.maxMinutes } : {}) }, tx.secret) : undefined;
    const startBody = {
      room: txRoom, live, ...(liveEnvelope ? { liveEnvelope } : {}), title: req.title.trim().slice(0, 120),
      ...(req.lang === "en" ? { lang: "en" } : {}), ...(req.upload ? { upload: { prefix: req.upload.prefix } } : {}), remote: { ws, token },
    };
    let r = await call(tx, "/admin/recording/start", startBody, START_TIMEOUT_MS);
    // Si el transmisor se estaba despertando (502/503/504), se espera a que escuche y se reintenta.
    for (let i = 0; i < 3 && !r.ok && wakeStatus(r.status); i++) {
      console.log(`[en-vivo] el transmisor ${tx.url} se está despertando; reintento el arranque (${i + 1}/3)`);
      await waitAwake(tx);
      r = await call(tx, "/admin/recording/start", startBody, START_TIMEOUT_MS);
    }
    const st = r.json as TxState | null;
    // Un transmisor viejo ignora `upload` y grabaría un MP4 que nadie sube: si no dice el prefijo, se para y se descarta.
    const uploadOk = !req.upload || (st as { upload?: { prefix?: string } } | null)?.upload?.prefix === req.upload.prefix;
    if (r.ok && st?.recording && st.room === txRoom && !uploadOk) {
      await call(tx, "/admin/recording/stop", {}, STOP_TIMEOUT_MS).catch(() => null);
      const f = fileOf(st.id);
      if (f) await call(tx, "/admin/recording/delete", { file: f }, 30_000).catch(() => null);
      lastError = "el transmisor no sabe subir en vivo (falta instalarle la versión nueva)";
      continue;
    }
    if (r.ok && st?.recording && st.room === txRoom) {
      // La caja de salas anota quién transmite esta sala: así su `/rec/state?room=` contesta por él.
      if (!salas) await boxPost("/admin/recorder/remote", { room: req.room, url: tx.url }, 10_000, req.room).catch(() => null);
      return { ok: true, url: tx.url, file: fileOf(st.id), startedAt: isoOf(st.startedAt) };
    }
    // Otro ganó este transmisor entre la consulta y el arranque, o falló: se intenta el siguiente.
    lastError = String(r.json?.error ?? "el transmisor no arrancó");
  }
  if (sawFree) return { ok: false, reason: "start", error: lastError };
  return sawSmall ? { ok: false, reason: "capacity", error: "los transmisores libres no tienen núcleos para 1080p" } : { ok: false, reason: "none" };
}

/**
 * Detiene la transmisión de `room` en el transmisor `url` y borra su MP4 (estos planes no guardan
 * grabación). Si el transmisor ya había parado solo (tope de minutos, sala vacía), sólo limpia.
 */
export async function stopOnTransmitter(url: string, room: string, file: string | null, list?: Transmitter[]): Promise<{ ok: boolean; error?: string }> {
  // Incluye los apagados: apagar uno no debe dejar una transmisión suya sin poder pararse.
  list ??= await loadTransmitters({ all: true });
  const salas = salasCallsEnabled();
  if (!salas) await boxPost("/admin/recorder/remote", { room, url: null }, 10_000, room).catch(() => null);
  const tx = list.find((t) => t.url === url.replace(/\/+$/, ""));
  if (!tx) return { ok: true }; // el transmisor ya no existe: no hay nada que parar
  const state = await stateOf(tx);
  let stopped = file;
  if (state?.recording && state.room === (salas ? salasSfuRoom(room) : room)) {
    const r = await call(tx, "/admin/recording/stop", {}, STOP_TIMEOUT_MS);
    if (r.json === null) return { ok: false, error: "el transmisor no contestó" };
    if (!r.ok) return { ok: false, error: String(r.json.error ?? "no se pudo detener") };
    if (typeof r.json.file === "string") stopped = r.json.file;
  }
  if (stopped && /^[\w.-]+\.mp4$/.test(stopped)) await call(tx, "/admin/recording/delete", { file: stopped }, 30_000).catch(() => null);
  return { ok: true };
}

// ── Bajo demanda (9-dic-2026) ─────────────────────────────────────────────────
// Ocupado = tiene una grabación en curso en la DB (no se le pregunta a la caja: preguntar la despierta).
const BUSY_WINDOW_MS = 12 * 60 * 60_000;
/** Un transmisor automático sin uso en este tiempo se tira (si queda otro libre). */
const IDLE_REAP_MS = 24 * 60 * 60_000;

/** URLs de transmisores con una grabación en curso según la DB. */
export async function busyTransmitterUrls(now = Date.now()): Promise<Set<string>> {
  const rows = await db.communityRecording.findMany({
    where: { status: "recording", boxUrl: { not: null }, createdAt: { gt: new Date(now - BUSY_WINDOW_MS) } },
    select: { boxUrl: true },
  });
  return new Set(rows.map((r) => String(r.boxUrl).replace(/\/+$/, "")));
}

/** Transmisores de pago libres (encendidos, no reservados a pruebas, sin grabación en curso). */
export function freePaid(list: Pick<Transmitter, "url" | "trialOnly">[], busy: Set<string>): number {
  return list.filter((t) => !t.trialOnly && !busy.has(t.url)).length;
}

/**
 * Deja al menos un transmisor de pago libre: si están todos ocupados (o `force`), levanta otro en
 * segundo plano. Nace dormido y sólo cuesta disco hasta que se usa.
 */
export async function keepSpareTransmitter(opts: { force?: boolean } = {}): Promise<void> {
  try {
    if (!opts.force) {
      const [list, busy] = await Promise.all([loadTransmitters(), busyTransmitterUrls()]);
      if (freePaid(list, busy) > 0) return;
    }
    await withProvisionLock("tx", async () => {
      const made = await createCallBox("tx");
      if (!made.ok) {
        console.error(`[en-vivo] no pude levantar un transmisor: ${made.error}`);
        return;
      }
      const n = (await db.liveTransmitter.count()) + 1;
      await db.liveTransmitter.create({
        data: { name: `Transmisor ${n} (auto)`, url: made.box.url, tokenEnc: encSecret(made.box.adminToken), secretEnc: encSecret(made.box.ticketSecret), sandboxId: made.box.sandboxId, auto: true },
      });
      cached = null;
    });
  } catch (e) {
    console.error("[en-vivo] keepSpareTransmitter:", e instanceof Error ? e.message : e);
  }
}

/** Cuáles transmisores automáticos sobran: sin uso en `IDLE_REAP_MS`, dejando siempre uno libre. */
export function reapable(
  rows: { id: string; url: string; auto: boolean; trialOnly: boolean; enabled: boolean; createdAt: Date; lastUsed: Date | null }[],
  busy: Set<string>,
  now = Date.now()
): string[] {
  const freePaidRows = rows.filter((r) => r.enabled && !r.trialOnly && !busy.has(r.url));
  let spare = freePaidRows.length;
  const out: string[] = [];
  for (const r of freePaidRows.filter((r) => r.auto).sort((a, b) => (a.lastUsed?.getTime() ?? 0) - (b.lastUsed?.getTime() ?? 0))) {
    const idleSince = Math.max(r.createdAt.getTime(), r.lastUsed?.getTime() ?? 0);
    if (spare <= 1 || now - idleSince < IDLE_REAP_MS) continue;
    out.push(r.id);
    spare--;
  }
  return out;
}

/** Tira los transmisores automáticos que sobran (caja y registro). */
export async function reapIdleTransmitters(now = Date.now()): Promise<number> {
  const rows = await db.liveTransmitter.findMany({ select: { id: true, url: true, auto: true, trialOnly: true, enabled: true, createdAt: true, sandboxId: true } });
  if (!rows.some((r) => r.auto)) return 0;
  const busy = await busyTransmitterUrls(now);
  const last = await Promise.all(
    rows.map((r) => db.communityRecording.findFirst({ where: { boxUrl: r.url }, orderBy: { createdAt: "desc" }, select: { createdAt: true } }))
  );
  const ids = reapable(rows.map((r, i) => ({ ...r, lastUsed: last[i]?.createdAt ?? null })), busy, now);
  let n = 0;
  for (const id of ids) {
    const row = rows.find((r) => r.id === id)!;
    if (row.sandboxId && !(await destroyCallBox(row.sandboxId))) continue;
    await db.liveTransmitter.delete({ where: { id } });
    n++;
  }
  if (n) {
    cached = null;
    console.log(`[en-vivo] tiré ${n} transmisor(es) automático(s) sin uso`);
  }
  return n;
}

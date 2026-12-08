// Transmisores de `/en-vivo` (8-dic-2026).
//
// La caja de salas (`CLUB_CALL_BOX_URL`) tiene UN grabador: sólo puede transmitir una sala a la
// vez. Los transmisores son cajas chicas de la misma plantilla que no reciben gente: entran a una
// sala de la caja de salas como grabador oculto (con un pase que ella emite), componen el video y
// lo mandan a YouTube. Uno por transmisión; duermen cuando no transmiten.
//
//   LIVE_TX_BOXES  JSON `[{ "url": "https://…", "token": "<ADMIN_TOKEN>", "secret": "<EVENT_TICKET_SECRET>", "trialOnly": true? }]`
//                  `trialOnly`: reservado para pruebas gratis (una prueba es decisión de compra y no espera).
//
// Sólo los usan los planes que no guardan grabación (prueba, por llamada, Indi): el transmisor no
// convierte ni sube nada, tira el MP4 al parar. Los planes con grabación siguen en la caja de salas.
// Sin `LIVE_TX_BOXES`, o sin transmisor libre, todo sale por la caja de salas como antes.
import { boxPost } from "~/.server/services/club-call-box.server";
import { signLiveEnvelope } from "~/.server/services/club-live.server";

export type Transmitter = { url: string; token: string; secret: string; trialOnly?: boolean };

type TxState = { recording?: boolean; id?: string | null; room?: string | null; startedAt?: string | number | null; live?: string[] };
type Answer = { ok: boolean; status: number; json: Record<string, unknown> | null };

const STATE_TIMEOUT_MS = 6_000;
const START_TIMEOUT_MS = 45_000;
const STOP_TIMEOUT_MS = 120_000;

/** Transmisores configurados; una entrada mal formada se ignora. */
export function transmitters(raw = process.env.LIVE_TX_BOXES): Transmitter[] {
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

const stateOf = async (tx: Transmitter): Promise<TxState | null> => {
  const r = await call(tx, "/rec/state", undefined, STATE_TIMEOUT_MS);
  return r.ok ? (r.json as TxState) : null;
};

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
  /** `none`: no hay transmisor libre (o no hay configurados). `pass`: la caja de salas no dio el pase. */
  | { ok: false; reason: "none" | "pass" | "start"; error?: string };

/**
 * Arranca la transmisión de `room` (sala de la caja de salas) en un transmisor libre. Si la sala
 * ya la transmite uno, contesta ése sin arrancar otro.
 */
export async function startOnTransmitter(
  req: { room: string; title: string; urls: string[]; height?: 720 | 1080; maxMinutes?: number; lang?: "en"; trial?: boolean },
  list = transmitters()
): Promise<TxStart> {
  if (!list.length) return { ok: false, reason: "none" };
  const states = await Promise.all(list.map(async (tx) => ({ tx, state: await stateOf(tx) })));
  const already = states.find((s) => s.state?.recording && s.state.room === req.room);
  if (already) return { ok: true, url: already.tx.url, file: fileOf(already.state?.id), startedAt: isoOf(already.state?.startedAt) };
  const free = candidatesFor(list, !!req.trial).filter((tx) => states.some((s) => s.tx === tx && s.state && !s.state.recording));
  if (!free.length) return { ok: false, reason: "none" };

  // Pase de grabador de la caja de salas: con él el transmisor entra oculto a la sala.
  const pass = await boxPost("/admin/recorder/token", { room: req.room }, 10_000);
  const ws = pass?.ok ? String(pass.json?.ws ?? "") : "";
  const token = pass?.ok ? String(pass.json?.token ?? "") : "";
  if (!ws || !token) return { ok: false, reason: "pass" };

  let lastError = "";
  for (const tx of free) {
    // El sobre es de un solo uso y va firmado con el secreto de ESE transmisor: uno por intento.
    const liveEnvelope = signLiveEnvelope({ room: req.room, urls: req.urls, ...(req.height ? { height: req.height } : {}), ...(req.maxMinutes ? { maxMinutes: req.maxMinutes } : {}) }, tx.secret);
    const r = await call(tx, "/admin/recording/start", { room: req.room, live: true, liveEnvelope, title: req.title.trim().slice(0, 120), ...(req.lang === "en" ? { lang: "en" } : {}), remote: { ws, token } }, START_TIMEOUT_MS);
    const st = r.json as TxState | null;
    if (r.ok && st?.recording && st.room === req.room) {
      // La caja de salas anota quién transmite esta sala: así su `/rec/state?room=` contesta por él.
      await boxPost("/admin/recorder/remote", { room: req.room, url: tx.url }, 10_000).catch(() => null);
      return { ok: true, url: tx.url, file: fileOf(st.id), startedAt: isoOf(st.startedAt) };
    }
    // Otro ganó este transmisor entre la consulta y el arranque, o falló: se intenta el siguiente.
    lastError = String(r.json?.error ?? "el transmisor no arrancó");
  }
  return { ok: false, reason: "start", error: lastError };
}

/**
 * Detiene la transmisión de `room` en el transmisor `url` y borra su MP4 (estos planes no guardan
 * grabación). Si el transmisor ya había parado solo (tope de minutos, sala vacía), sólo limpia.
 */
export async function stopOnTransmitter(url: string, room: string, file: string | null, list = transmitters()): Promise<{ ok: boolean; error?: string }> {
  await boxPost("/admin/recorder/remote", { room, url: null }, 10_000).catch(() => null);
  const tx = list.find((t) => t.url === url.replace(/\/+$/, ""));
  if (!tx) return { ok: true }; // el transmisor ya no existe: no hay nada que parar
  const state = await stateOf(tx);
  let stopped = file;
  if (state?.recording && state.room === room) {
    const r = await call(tx, "/admin/recording/stop", {}, STOP_TIMEOUT_MS);
    if (r.json === null) return { ok: false, error: "el transmisor no contestó" };
    if (!r.ok) return { ok: false, error: String(r.json.error ?? "no se pudo detener") };
    if (typeof r.json.file === "string") stopped = r.json.file;
  }
  if (stopped && /^[\w.-]+\.mp4$/.test(stopped)) await call(tx, "/admin/recording/delete", { file: stopped }, 30_000).catch(() => null);
  return { ok: true };
}

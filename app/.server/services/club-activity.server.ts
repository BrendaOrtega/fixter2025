// Actividad de los miembros del club (4-dic-2026): quién entra, quién reproduce grabaciones y
// cuánto, y quién entra a las llamadas. Una fila por comunidad + persona + tipo + referencia + día
// de CDMX (`CommunityActivity`) que se va sumando.
//   · visit: la escribe el loader de /comunidad/:slug (a lo más una cada 10 min por persona).
//   · recording_play y call_join: llegan por latidos a /comunidad/:slug/actividad.
// Registrar NUNCA tumba ni frena la página: todo error se traga aquí.
import { db } from "~/.server/db";
import { cdmxDay } from "~/.server/services/club-invites.server";

export type ActivityKind = "visit" | "recording_play" | "call_join";

/** Cada cuánto late el cliente (ms). */
export const RECORDING_BEAT_MS = 30_000;
export const CALL_BEAT_MS = 60_000;
/** Tope de segundos que se aceptan en un latido (el intervalo más holgura por pestañas dormidas). */
export const MAX_BEAT_SECONDS: Record<ActivityKind, number> = {
  visit: 0,
  recording_play: 90,
  call_join: 150,
};
/** Dos visitas de la misma persona cuentan aparte si las separan 10 minutos. */
export const VISIT_GAP_MS = 10 * 60_000;
/** Sin actividad en este plazo, el panel la marca «sin actividad». */
export const QUIET_DAYS = 30;

const SLACK_SECONDS = 5;

/**
 * Segundos que se le creen a un latido: entero, nunca negativo, nunca más que el tope del tipo ni
 * más que el tiempo que de verdad pasó desde el latido anterior (más una holgura).
 * `sinceLastMs` null = primer latido del día: sólo aplica el tope.
 */
export function boundSeconds(claimed: unknown, max: number, sinceLastMs: number | null): number {
  const n = Math.floor(Number(claimed));
  if (!Number.isFinite(n) || n <= 0) return 0;
  const elapsed = sinceLastMs == null ? max : Math.ceil(Math.max(0, sinceLastMs) / 1000) + SLACK_SECONDS;
  return Math.max(0, Math.min(n, max, elapsed));
}

/** ¿Toca anotar otra visita? Sólo si la anterior fue hace más de `VISIT_GAP_MS`. */
export function isNewVisit(lastAt: number | undefined, now: number, gapMs = VISIT_GAP_MS) {
  return lastAt === undefined || now - lastAt >= gapMs;
}

export type ActivityGroup = {
  userId: string;
  kind: string;
  refId: string;
  count: number;
  seconds: number;
  lastAt: Date | null;
};

export type MemberActivity = {
  visits: number;
  lastVisit: string | null;
  /** Grabaciones distintas que reprodujo. */
  recordings: number;
  recordingMinutes: number;
  lastPlay: string | null;
  /** Llamadas (salas de un día) distintas a las que entró. */
  calls: number;
  callMinutes: number;
  lastCall: string | null;
  /** Lo más reciente de las tres cosas. */
  lastActivity: string | null;
};

export const NO_ACTIVITY: MemberActivity = {
  visits: 0, lastVisit: null,
  recordings: 0, recordingMinutes: 0, lastPlay: null,
  calls: 0, callMinutes: 0, lastCall: null,
  lastActivity: null,
};

const later = (a: string | null, b: Date | null) => {
  if (!b) return a;
  const iso = b.toISOString();
  return !a || iso > a ? iso : a;
};

/**
 * Junta los grupos (persona + tipo + referencia) en un resumen por persona. Una reproducción
 * o una llamada sólo cuenta si de verdad pasó (`count` > 0); los minutos se redondean al final.
 */
export function summarizeActivity(groups: ActivityGroup[]): Record<string, MemberActivity> {
  const seconds: Record<string, { rec: number; call: number }> = {};
  const out: Record<string, MemberActivity> = {};
  for (const g of groups) {
    const m = (out[g.userId] ??= { ...NO_ACTIVITY });
    const s = (seconds[g.userId] ??= { rec: 0, call: 0 });
    if (g.kind === "visit") {
      m.visits += g.count;
      m.lastVisit = later(m.lastVisit, g.lastAt);
    } else if (g.kind === "recording_play") {
      if (g.count > 0) m.recordings += 1;
      s.rec += g.seconds;
      m.lastPlay = later(m.lastPlay, g.lastAt);
    } else if (g.kind === "call_join") {
      if (g.count > 0) m.calls += 1;
      s.call += g.seconds;
      m.lastCall = later(m.lastCall, g.lastAt);
    } else continue;
    m.lastActivity = later(m.lastActivity, g.lastAt);
  }
  for (const [userId, s] of Object.entries(seconds)) {
    out[userId].recordingMinutes = Math.round(s.rec / 60);
    out[userId].callMinutes = Math.round(s.call / 60);
  }
  return out;
}

/** Sin actividad: nunca se registró nada o lo último fue hace más de `days` días. */
export function isQuiet(lastActivity: string | null, now = new Date(), days = QUIET_DAYS) {
  if (!lastActivity) return true;
  return now.getTime() - new Date(lastActivity).getTime() > days * 24 * 60 * 60_000;
}

// ── Escritura ────────────────────────────────────────────────────────────────

type Beat = {
  communityId: string;
  userId: string;
  kind: ActivityKind;
  refId?: string;
  /** Suma uno al contador (visita nueva, play, entrada a la sala). */
  hit?: boolean;
  /** Segundos que dice el cliente; aquí se acotan. */
  seconds?: unknown;
  now?: Date;
};

/** Suma a la fila del día (o la crea). Devuelve false si falló; nunca lanza. */
export async function recordActivity({ communityId, userId, kind, refId = "", hit = false, seconds, now = new Date() }: Beat) {
  try {
    const day = cdmxDay(now);
    const row = await db.communityActivity.findFirst({
      where: { communityId, userId, kind, refId, day },
      select: { id: true, lastAt: true },
    });
    const add = boundSeconds(seconds, MAX_BEAT_SECONDS[kind], row ? now.getTime() - row.lastAt.getTime() : null);
    if (!hit && add === 0) return true; // latido vacío: nada que escribir
    if (row) {
      await db.communityActivity.update({
        where: { id: row.id },
        data: { count: { increment: hit ? 1 : 0 }, seconds: { increment: add }, lastAt: now },
      });
    } else {
      await db.communityActivity.create({
        data: { communityId, userId, kind, refId, day, count: hit ? 1 : 0, seconds: add, firstAt: now, lastAt: now },
      });
    }
    return true;
  } catch (e) {
    console.error("[club-activity]", kind, e instanceof Error ? e.message : e);
    return false;
  }
}

// Última visita anotada por persona, en memoria: el loader del club corre en cada navegación y
// revalidación, y sólo se escribe una visita cada 10 minutos.
const lastVisit = new Map<string, number>();

/** Visita al club. No se espera: se llama sin `await` desde el loader. */
export function recordVisit(communityId: string, userId: string, now = new Date()): void {
  const key = `${communityId}:${userId}`;
  if (!isNewVisit(lastVisit.get(key), now.getTime())) return;
  if (lastVisit.size > 5000) lastVisit.clear();
  lastVisit.set(key, now.getTime());
  void recordActivity({ communityId, userId, kind: "visit", hit: true, now });
}

/** Resumen por persona para el panel del anfitrión. Un error deja el panel sin actividad, no caído. */
export async function activityByMember(communityId: string): Promise<Record<string, MemberActivity>> {
  try {
    const groups = await db.communityActivity.groupBy({
      by: ["userId", "kind", "refId"],
      where: { communityId },
      _sum: { count: true, seconds: true },
      _max: { lastAt: true },
    });
    return summarizeActivity(
      groups.map((g) => ({
        userId: g.userId,
        kind: g.kind,
        refId: g.refId,
        count: g._sum.count ?? 0,
        seconds: g._sum.seconds ?? 0,
        lastAt: g._max.lastAt,
      }))
    );
  } catch (e) {
    console.error("[club-activity] resumen:", e instanceof Error ? e.message : e);
    return {};
  }
}

// Salas de Ghosty Studio (13-dic-2026): las llamadas del club, de las comunidades y de `/en-vivo`
// se mudan al servicio «salas» (célula de llamadas de gs, https://salas.ghosty.page). Ficha del
// lado de gs: ~/ghosty-studio/docs/claude/salas-llamadas-en-durable-objects-dic13.md.
//
// Aquí sólo vive el cliente de su API. Todo va con la llave del tenant (Bearer); la llave nunca
// sale del servidor. El switch es `CLUB_CALLS=salas`: sin él todo sigue por la caja de llamadas
// (`CLUB_CALL_BOX_URL`) como antes.
//
// Env:
//   CLUB_CALLS     `salas` para prender el camino nuevo (cualquier otro valor = apagado)
//   SALAS_BASE     opcional, default https://salas.ghosty.page
//   SALAS_TENANT   opcional, default fixtergeek
//   SALAS_KEY      llave del tenant (secreto de Fly; nunca en el repo ni en el log)
import crypto from "node:crypto";
import type { CallSkin } from "~/.server/services/club-call.server";

const DEFAULT_BASE = "https://salas.ghosty.page";
const DEFAULT_TENANT = "fixtergeek";
const TIMEOUT_MS = 10_000;

export type SalasRole = "host" | "speaker" | "viewer" | "guest";
export type SalasConfig = { base: string; tenant: string; key: string };
export type SalasPerson = { identity: string; name?: string; role?: string; canPublish?: boolean; joinedAt?: string | number };
export type SalasSnapshot = { people: SalasPerson[]; hands?: unknown; stage?: unknown; meta?: Record<string, unknown>; lobby?: unknown };

/** ¿Está prendido el camino de salas? Pide el switch Y la llave: sin llave no hay a quién hablarle. */
export function salasCallsEnabled(env = process.env): boolean {
  return env.CLUB_CALLS?.trim().toLowerCase() === "salas" && !!env.SALAS_KEY?.trim();
}

export function salasConfig(env = process.env): SalasConfig | null {
  const key = env.SALAS_KEY?.trim();
  if (!key) return null;
  return {
    base: (env.SALAS_BASE?.trim() || DEFAULT_BASE).replace(/\/+$/, ""),
    tenant: env.SALAS_TENANT?.trim() || DEFAULT_TENANT,
    key,
  };
}

/**
 * Nombre de la sala en el SFU (`<tenant>--<sala>`). Es lo que ve el transmisor: con él compara su
 * `/rec/state` y firma el sobre de destinos. `/recorder` lo devuelve también; esto es para saberlo
 * antes de pedir el pase.
 */
export function salasSfuRoom(room: string, env = process.env): string {
  return `${env.SALAS_TENANT?.trim() || DEFAULT_TENANT}--${room}`;
}

/** Identidad estable por persona (la misma en cada ticket): hash corto del correo. */
export function salasIdentity(email: string): string {
  return `u-${crypto.createHash("sha256").update(email.trim().toLowerCase()).digest("hex").slice(0, 20)}`;
}

type Answer<T> = { ok: boolean; status: number; data: T | null };

/** Una llamada a la API de salas. `data: null` = no contestó o no está configurada. */
async function salasCall<T>(method: "GET" | "POST", room: string, sub: string, payload?: unknown, cfg = salasConfig()): Promise<Answer<T>> {
  if (!cfg) return { ok: false, status: 503, data: null };
  const path = `/api/rooms/${encodeURIComponent(cfg.tenant)}/${encodeURIComponent(room)}${sub}`;
  try {
    const res = await fetch(`${cfg.base}${path}`, {
      method,
      headers: {
        Authorization: `Bearer ${cfg.key}`,
        "Cache-Control": "no-store",
        ...(payload === undefined ? {} : { "content-type": "application/json" }),
      },
      ...(payload === undefined ? {} : { body: JSON.stringify(payload) }),
      signal: AbortSignal.timeout(TIMEOUT_MS),
    });
    const data = (await res.json().catch(() => null)) as (T & { error?: string }) | null;
    if (!res.ok) console.error(`[salas] ${method} ${sub || "/"} de ${room} contestó ${res.status}: ${String(data?.error ?? "")}`);
    return { ok: res.ok, status: res.status, data };
  } catch (e) {
    console.error(`[salas] no pude llamar ${method} ${sub || "/"} de ${room}:`, e instanceof Error ? e.message : e);
    return { ok: false, status: 502, data: null };
  }
}

/** Pase de un solo uso a la sala; `url` es la página de la sala con el ticket. */
export async function salasTicket(
  room: string,
  p: { identity: string; name: string; role: SalasRole; ttlSec?: number },
  cfg = salasConfig()
): Promise<{ ticket: string; role: SalasRole; expiresAt: string | number; url: string } | null> {
  const r = await salasCall<{ ticket?: string; role?: SalasRole; expiresAt?: string | number; url?: string }>("POST", room, "/tickets", p, cfg);
  const d = r.data;
  if (!r.ok || !d?.url || !d.ticket) return null;
  return { ticket: d.ticket, role: d.role ?? p.role, expiresAt: d.expiresAt ?? 0, url: d.url };
}

export type SalasSettings = { title?: string; mode?: "webinar" | "taller"; skin?: CallSkin | null; lang?: string };

// Los ajustes se mandan antes de cada ticket; si no cambiaron en 10 min no se repiten.
const SETTINGS_TTL_MS = 10 * 60_000;
const sentSettings = new Map<string, { sig: string; at: number }>();

/** Título, modo y skin de la sala. `true` si salas lo aceptó (o ya se había mandado igual hace poco). */
export async function salasSettings(room: string, s: SalasSettings, cfg = salasConfig(), now = Date.now()): Promise<boolean> {
  const body = Object.fromEntries(Object.entries(s).filter(([, v]) => v != null && v !== ""));
  const sig = JSON.stringify(body);
  const prev = sentSettings.get(room);
  if (prev && prev.sig === sig && now - prev.at < SETTINGS_TTL_MS) return true;
  const r = await salasCall("POST", room, "/settings", body, cfg);
  if (r.ok) sentSettings.set(room, { sig, at: now });
  return r.ok;
}

/** Foto de la sala (gente, manos, escenario, meta); `null` si no contestó. */
export async function salasRoom(room: string, cfg = salasConfig()): Promise<SalasSnapshot | null> {
  const r = await salasCall<SalasSnapshot>("GET", room, "", undefined, cfg);
  return r.ok && r.data && Array.isArray(r.data.people) ? r.data : null;
}

/** Empuja a todos en la sala el estado de grabación / en vivo (lo que antes daba el proxy `/rec/state`). */
export async function salasMeta(room: string, meta: { recording?: boolean; live?: boolean } & Record<string, unknown>, cfg = salasConfig()): Promise<boolean> {
  return (await salasCall("POST", room, "/meta", meta, cfg)).ok;
}

/** Pase de grabador oculto para un transmisor: `{ws, token}` va tal cual en `remote`, y `room` es la sala del SFU. */
export async function salasRecorder(room: string, cfg = salasConfig()): Promise<{ ws: string; token: string; room: string } | null> {
  const r = await salasCall<{ ws?: string; token?: string; room?: string }>("POST", room, "/recorder", {}, cfg);
  const d = r.data;
  if (!r.ok || !d?.ws || !d.token) return null;
  return { ws: d.ws, token: d.token, room: d.room || salasSfuRoom(room) };
}

/** Termina la llamada para todos. */
export async function salasClose(room: string, cfg = salasConfig()): Promise<boolean> {
  return (await salasCall("POST", room, "/close", {}, cfg)).ok;
}

/** Sólo pruebas. */
export function clearSalasSettingsCache() {
  sentSettings.clear();
}

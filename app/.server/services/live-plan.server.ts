// Espacios de transmisión vendidos en `/en-vivo` (8-dic-2026).
//
// Quien paga un plan recibe una `Community` chica (fuera del directorio, sin membresías ni precio)
// que sólo sirve para lo que ya hace la sala: su marca, su canal de YouTube conectado y su sala
// `fx-<slug>-<día>`. Stripe es la fuente de verdad: el webhook copia el estado de la suscripción a
// `Community.live*` y el sitio sólo pregunta `isLiveActive`.
import crypto from "node:crypto";
import Stripe from "stripe";
import { db } from "~/.server/db";
import { signingKey } from "~/.server/live/secret-vault.server";
import { toMembershipStatus } from "~/.server/services/membership.server";
import { boxGet } from "~/.server/services/club-call-box.server";
import { salasCallsEnabled, salasRoom } from "~/.server/services/salas.server";
import { priceIn, type LiveCurrency, PASS_AFTER_MIN, PASS_LEAD_MIN, PASS_SCHEDULE_DAYS, isKnownLivePlanId, livePlanById, livePlanOf, seatsOf, type LivePlanId, TRIAL_MINUTES, TRIAL_ROOM_DAYS, SAME_AIR_HOURS } from "~/lib/live-plans";
import { LIVE_SLUG_PREFIX } from "~/lib/live-slug";

export const LIVE_PLAN_TYPE = "live-plan";

const getStripe = () => new Stripe(process.env.STRIPE_SECRET_KEY as string);

const baseUrl = () =>
  process.env.BASE_URL ||
  (process.env.NODE_ENV === "development" ? `http://localhost:${process.env.PORT || 3000}` : "https://www.fixtergeek.com");

type LiveState = { livePlan: string | null; liveStatus: string | null; livePeriodEnd: Date | null; liveStartsAt?: Date | null };

const MIN = 60_000;

/**
 * Pase por llamada: `unscheduled` (pagado, sin hora), `scheduled` (con hora, la sala aún no abre),
 * `open` (la sala abre), `used` (ya pasó) o `expired` (nunca se programó y venció su plazo).
 * `null` si el espacio no es un pase pagado. Sin hora, `livePeriodEnd` guarda el límite para
 * programar (compra + `PASS_SCHEDULE_DAYS`); con hora, el cierre de la sala.
 */
export type PassState = "unscheduled" | "scheduled" | "open" | "used" | "expired";
export function passState(c: LiveState | null, now = new Date()): PassState | null {
  if (isTrial(c)) return null; // la prueba gratis no se programa: tiene sus propias reglas
  if (!c?.livePlan || livePlanOf(c.livePlan).billing !== "once" || c.liveStatus !== "active") return null;
  if (!c.liveStartsAt) return c.livePeriodEnd && now >= c.livePeriodEnd ? "expired" : "unscheduled";
  if (!c.livePeriodEnd) return "unscheduled";
  if (now >= c.livePeriodEnd) return "used";
  return now.getTime() >= c.liveStartsAt.getTime() - PASS_LEAD_MIN * MIN ? "open" : "scheduled";
}

/** La sala abre: suscripción pagada (o con cobro en reintento) y sin vencer, o pase dentro de su horario. */
export function isLiveActive(c: LiveState | null, now = new Date()): boolean {
  if (!c?.livePlan) return false;
  // Prueba gratis: la sala abre mientras no venza (`TRIAL_ROOM_DAYS` desde que se creó).
  if (isTrial(c)) return c.liveStatus === "active" && !!c.livePeriodEnd && c.livePeriodEnd > now;
  const pass = passState(c, now);
  if (pass) return pass === "open";
  if (livePlanOf(c.livePlan).billing === "once") return false;
  if (c.liveStatus !== "active" && c.liveStatus !== "past_due") return false;
  return !c.livePeriodEnd || c.livePeriodEnd > now;
}

/** Ya pagó algo que sigue sirviendo (suscripción vigente o pase sin gastar): no se le cobra otra vez. */
export function hasLivePlan(c: LiveState | null, now = new Date()): boolean {
  if (isTrial(c)) return false; // una prueba no es un plan pagado: puede comprar cuando quiera
  const pass = passState(c, now);
  return pass ? pass !== "used" && pass !== "expired" : isLiveActive(c, now);
}

/** El espacio es una prueba gratis (plan `prueba`). */
export const isTrial = (c: { livePlan: string | null } | null): boolean => c?.livePlan === "prueba";

/**
 * En qué va la transmisión de una prueba: `ready` (no la ha usado), `running` (arrancó hace menos
 * de `TRIAL_MINUTES`; puede reanudarla si se cortó) o `used`. `minutesLeft`: lo que le queda al aire.
 */
export function trialAir(usedAt: Date | null | undefined, now = Date.now()): { state: "ready" | "running" | "used"; minutesLeft: number } {
  if (!usedAt) return { state: "ready", minutesLeft: TRIAL_MINUTES };
  const left = TRIAL_MINUTES - (now - usedAt.getTime()) / MIN;
  return left > 0.5 ? { state: "running", minutesLeft: Math.max(1, Math.ceil(left)) } : { state: "used", minutesLeft: 0 };
}

/**
 * Tope mensual de transmisiones de un plan (hoy sólo Indi). Cuentan los arranques del periodo de cobro
 * en curso (el mes que termina en `periodEnd`). `counts`: si arrancar ahora gasta una; volver a
 * arrancar dentro de `SAME_AIR_HOURS` del último arranque es la misma transmisión (un corte no gasta otra).
 * Sin tope regresa `null`.
 */
export function airQuota(
  planId: string | null | undefined,
  dates: Date[] | null | undefined,
  periodEnd: Date | null | undefined,
  now = Date.now(),
): { limit: number; used: number; left: number; counts: boolean } | null {
  const limit = livePlanOf(planId).monthlyAirs;
  if (!planId || !limit) return null;
  // Si el webhook de renovación no llegó, `periodEnd` queda en el pasado: se recorre de mes en mes
  // hasta el periodo en curso para que el tope se reinicie igual.
  const end = periodEnd ? new Date(periodEnd) : null;
  while (end && end.getTime() <= now) end.setMonth(end.getMonth() + 1);
  const start = end ? new Date(end).setMonth(end.getMonth() - 1) : now - 30 * 24 * 60 * MIN;
  const times = (dates ?? []).map((d) => d.getTime()).filter((t) => t >= start && t <= now);
  const last = times.length ? Math.max(...times) : null;
  const counts = last === null || now - last > SAME_AIR_HOURS * 60 * MIN;
  return { limit, used: times.length, left: Math.max(0, limit - times.length), counts };
}

/**
 * Abre la prueba gratis de una cuenta: su sala, con el plan `prueba`, abierta `TRIAL_ROOM_DAYS` días.
 * Una por cuenta: quien ya tiene (o tuvo) un espacio de En vivo no recibe otra.
 */
export async function startLiveTrial(userId: string, now = new Date()): Promise<"created" | "has-space" | "no-user"> {
  if (await liveSpaceOf(userId)) return "has-space";
  const made = await createLiveSpace(userId, {
    livePlan: "prueba",
    liveStatus: "active",
    liveStartsAt: null,
    livePeriodEnd: new Date(now.getTime() + TRIAL_ROOM_DAYS * 24 * 60 * MIN),
  });
  return made ? "created" : "no-user";
}

/** Desde y hasta cuándo abre la sala de un pase programado para `startsAt`. */
export const passWindow = (startsAt: Date) => ({
  opensAt: new Date(startsAt.getTime() - PASS_LEAD_MIN * MIN),
  closesAt: new Date(startsAt.getTime() + PASS_AFTER_MIN * MIN),
});

/**
 * Programa (o mueve) la hora de un pase. Se puede mover mientras la sala no haya abierto.
 * Devuelve el motivo si no se puede.
 */
export async function schedulePass(space: LiveState & { id: string }, startsAt: Date, now = new Date()): Promise<string | null> {
  const state = passState(space, now);
  if (!state) return "Tu plan no es un pase por llamada.";
  if (state === "used") return "Este pase ya se usó.";
  if (state === "expired") return `Este pase venció: tenías ${PASS_SCHEDULE_DAYS} días para programarlo.`;
  if (state === "open") return "Tu sala ya abrió: la hora ya no se puede mover.";
  if (Number.isNaN(startsAt.getTime())) return "Elige una fecha y una hora.";
  if (startsAt.getTime() < now.getTime() - 5 * MIN) return "Elige una hora que todavía no haya pasado.";
  if (startsAt.getTime() > now.getTime() + 90 * 24 * 60 * MIN) return "Elige una fecha dentro de los próximos 90 días.";
  await db.community.update({ where: { id: space.id }, data: { liveStartsAt: startsAt, livePeriodEnd: passWindow(startsAt).closesAt } });
  return null;
}

/** El espacio de transmisión de una persona (uno por cuenta), vigente o no. */
export function liveSpaceOf(userId: string) {
  return db.community.findFirst({ where: { ownerId: userId, livePlan: { not: null } }, orderBy: { createdAt: "desc" } });
}

/** Sesión de Checkout del plan. Quien ya tiene uno vigente regresa a su panel sin cobrar dos veces. */
export async function createLivePlanCheckout({ user, plan, currency = "mxn" }: { user: { id: string; email: string }; plan: LivePlanId; currency?: LiveCurrency }) {
  const current = await liveSpaceOf(user.id);
  if (hasLivePlan(current)) return `${baseUrl()}/en-vivo/empezar`;
  const p = livePlanById(plan);
  const once = p.billing === "once";
  const metadata = { type: LIVE_PLAN_TYPE, plan, userId: user.id };
  const session = await getStripe().checkout.sessions.create({
    mode: once ? "payment" : "subscription",
    customer_email: user.email,
    line_items: [
      {
        price_data: {
          currency,
          product_data: {
            name: once
              ? `FixterGeek En vivo · una transmisión a YouTube en ${p.height}p, ${p.speakers} participantes`
              : `FixterGeek En vivo · plan ${p.name}: ${p.height}p, ${p.speakers} participantes y ${p.viewers} espectadores (mensual)`,
          },
          unit_amount: Math.round(priceIn(p, currency) * 100),
          ...(once ? {} : { recurring: { interval: "month" as const } }),
        },
        quantity: 1,
      },
    ],
    metadata,
    // La suscripción carga los mismos datos: sus eventos llegan sin la sesión.
    ...(once ? {} : { subscription_data: { metadata } }),
    success_url: `${baseUrl()}/en-vivo/empezar?session_id={CHECKOUT_SESSION_ID}`,
    cancel_url: `${baseUrl()}/en-vivo#precios`,
  });
  return session.url;
}

/** `vivo-<algo>` libre: el nombre de usuario limpio y, si ya existe, con un sufijo al azar. */
export async function freeLiveSlug(seed: string): Promise<string> {
  const base =
    LIVE_SLUG_PREFIX +
    (seed
      .toLowerCase()
      .normalize("NFD")
      .replace(/[^a-z0-9]+/g, "-")
      .replace(/^-+|-+$/g, "")
      .slice(0, 24) || "sala");
  for (let i = 0; i < 6; i++) {
    const slug = i === 0 ? base : `${base}-${crypto.randomBytes(2).toString("hex")}`;
    if (!(await db.community.findUnique({ where: { slug }, select: { id: true } }))) return slug;
  }
  return `${base}-${crypto.randomBytes(5).toString("hex")}`;
}

/**
 * Escribe en la `Community` de quien pagó lo que dice su suscripción; la crea si aún no existe.
 * Idempotente: sirve igual para `checkout.session.completed` que para cada `customer.subscription.*`.
 */
export async function syncLiveSubscription(sub: Stripe.Subscription): Promise<boolean> {
  const { type, plan, userId } = sub.metadata ?? {};
  if (type !== LIVE_PLAN_TYPE || !userId || !isKnownLivePlanId(plan)) return false;

  // Con API ≥ 2025-03 el periodo vive en cada item y no en la raíz.
  const periodEnd = (sub as any).current_period_end ?? (sub.items?.data?.[0] as any)?.current_period_end;
  const data = {
    livePlan: plan,
    liveStatus: toMembershipStatus(sub.status),
    liveSubscriptionId: sub.id,
    liveCustomerId: typeof sub.customer === "string" ? sub.customer : sub.customer.id,
    livePeriodEnd: periodEnd ? new Date(periodEnd * 1000) : null,
  };

  const existing = await liveSpaceOf(userId);
  if (existing) {
    // Una suscripción vieja cancelada no apaga el espacio que ya se volvió a pagar con otra.
    if (existing.liveSubscriptionId && existing.liveSubscriptionId !== sub.id && data.liveStatus === "canceled") return true;
    // Viene de un pase: la hora programada ya no aplica.
    await db.community.update({ where: { id: existing.id }, data: { ...data, liveStartsAt: null } });
    return true;
  }
  if (data.liveStatus === "canceled") return true;
  return createLiveSpace(userId, data);
}

/** Crea la `Community` chica de quien acaba de pagar. `false` si la persona no existe. */
async function createLiveSpace(userId: string, data: Record<string, unknown>): Promise<boolean> {
  const user = await db.user.findUnique({ where: { id: userId }, select: { username: true, displayName: true, email: true } });
  if (!user) return false;
  const slug = await freeLiveSlug(user.username || user.email.split("@")[0]);
  await db.community.create({
    data: {
      slug,
      tag: slug,
      name: (user.displayName || user.username || "Mi sala").slice(0, 60),
      ownerId: userId,
      // Fuera del directorio: es una sala de transmisión, no una comunidad con muro y membresías.
      unlisted: true,
      ...data,
    },
  });
  return true;
}

/**
 * Pase por llamada ya pagado: deja el espacio con el pase sin programar. La sesión de Checkout se
 * guarda en `liveSubscriptionId` para que el webhook y el regreso a `/en-vivo/empezar` (llegan los
 * dos) no borren la hora que la persona ya eligió.
 */
export async function syncLivePass(session: Stripe.Checkout.Session): Promise<boolean> {
  const { plan, userId } = session.metadata ?? {};
  if (!userId || !isKnownLivePlanId(plan) || livePlanById(plan).billing !== "once") return false;
  if (session.payment_status !== "paid") return false;
  const existing = await liveSpaceOf(userId);
  if (existing?.liveSubscriptionId === session.id) return true;
  // Un pago que llega tarde no le quita la sala a quien ya tiene una suscripción vigente.
  if (existing && !isTrial(existing) && passState(existing) === null && isLiveActive(existing)) return true;
  const data = {
    livePlan: plan,
    liveStatus: "active",
    liveSubscriptionId: session.id,
    liveCustomerId: typeof session.customer === "string" ? session.customer : (session.customer?.id ?? null),
    liveStartsAt: null,
    // Límite para elegir la fecha del evento.
    livePeriodEnd: new Date(Date.now() + PASS_SCHEDULE_DAYS * 24 * 60 * MIN),
  };
  if (existing) {
    await db.community.update({ where: { id: existing.id }, data });
    return true;
  }
  return createLiveSpace(userId, data);
}

/** Tras el Checkout (webhook o regreso a `/en-vivo/empezar`): copia el pase o la suscripción. */
export async function syncLiveFromCheckout(session: Stripe.Checkout.Session): Promise<boolean> {
  if (session.metadata?.type !== LIVE_PLAN_TYPE) return false;
  if (session.mode === "payment") return syncLivePass(session);
  if (!session.subscription) return false;
  const subId = typeof session.subscription === "string" ? session.subscription : session.subscription.id;
  return syncLiveSubscription(await getStripe().subscriptions.retrieve(subId));
}

/** Regreso de Stripe: si el webhook todavía no llegó, se sincroniza aquí. Sólo la sesión de quien llega. */
export async function syncLiveFromSessionId(sessionId: string, userId: string): Promise<boolean> {
  if (!/^cs_[\w]+$/.test(sessionId)) return false;
  try {
    const session = await getStripe().checkout.sessions.retrieve(sessionId);
    if (session.metadata?.userId !== userId) return false;
    return await syncLiveFromCheckout(session);
  } catch (e) {
    console.error("[live-plan] no pude leer la sesión de Stripe:", e instanceof Error ? e.message : e);
    return false;
  }
}

/** Portal de Stripe para cambiar tarjeta o cancelar el plan. */
export async function createLiveBillingPortal(customerId: string) {
  const portal = await getStripe().billingPortal.sessions.create({ customer: customerId, return_url: `${baseUrl()}/en-vivo/empezar` });
  return portal.url;
}

// ── Marca de la sala ──────────────────────────────────────────────────────────
const HEX = /^#[0-9a-fA-F]{6}$/;

/** Tinta legible sobre el color de acento (negro o blanco según su luminancia). */
export function inkOn(hex: string): string {
  const n = parseInt(hex.slice(1), 16);
  const lum = (0.299 * ((n >> 16) & 255) + 0.587 * ((n >> 8) & 255) + 0.114 * (n & 255)) / 255;
  return lum > 0.55 ? "#0E1317" : "#FFFFFF";
}

export type LiveSkin = { preset: "fixter"; colors: { accent: string; accentInk: string }; logoUrl?: string };

/**
 * Skin de la sala a partir del color de marca del cliente; `null` si el color no es un hex válido.
 * `current` es el skin guardado: su logo se conserva al cambiar el color.
 */
export function skinFromAccent(accent: string, current?: unknown): LiveSkin | null {
  if (!HEX.test(accent)) return null;
  const logoUrl = (current as { logoUrl?: unknown } | null | undefined)?.logoUrl;
  return {
    preset: "fixter",
    colors: { accent: accent.toUpperCase(), accentInk: inkOn(accent) },
    ...(typeof logoUrl === "string" && logoUrl ? { logoUrl } : {}),
  };
}

// ── Logo del cliente ──────────────────────────────────────────────────────────
// La caja sólo pinta logos servidos desde dominios de casa (`SKIN_IMG_HOSTS` en su `server.mjs`):
// el archivo vive en Tigris y sale por `/en-vivo/logo/:slug`, en fixtergeek.com.
export const LOGO_MAX_BYTES = 1_000_000;
export const LOGO_MAX_SIDE = 2000;
export const liveLogoKey = (communityId: string) => `live/${communityId}/logo`;
export const liveLogoUrl = (slug: string, version = Date.now()) => `https://www.fixtergeek.com/en-vivo/logo/${slug}?v=${version}`;

/** Por qué no sirve un logo recién subido, o `null` si pasa. */
export function logoProblem(size: { width: number; height: number } | null, bytes: number): string | null {
  if (!size) return "El logo tiene que ser PNG o JPG.";
  if (bytes > LOGO_MAX_BYTES) return "El logo pesa más de 1 MB. Súbelo más ligero.";
  if (size.width > LOGO_MAX_SIDE || size.height > LOGO_MAX_SIDE) return `El logo mide ${size.width}×${size.height}; el máximo es ${LOGO_MAX_SIDE} px por lado.`;
  return null;
}

// ── Cupo de la sala por plan ──────────────────────────────────────────────────
// La caja compartida sólo conoce su cupo total, así que los del plan se cuidan en la puerta: antes de
// firmar el ticket se cuenta quién está en la sala. Van separados: participantes (pueden hablar y
// compartir pantalla; el anfitrión cuenta aquí) y espectadores (ven y escriben en el chat).
export { seatsOf };

export type RoomCount = { speakers: number; viewers: number };
export type DoorRole = "speaker" | "viewer";

/**
 * Con qué papel entra quien llega, o `null` si ya no cabe. Un ponente sin lugar entre los participantes
 * pasa como espectador (si el plan tiene). Sin conteo (la caja no contestó) no se le cierra la puerta a nadie.
 */
export function doorRole(count: RoomCount | null, plan: string | null, wantsSpeaker: boolean): DoorRole | null {
  const seats = seatsOf(plan);
  // Plan sin espectadores: sin liga de participante no se entra, conteste o no la caja.
  if (!wantsSpeaker && seats.viewers === 0) return null;
  if (!count) return wantsSpeaker ? "speaker" : "viewer";
  if (wantsSpeaker && count.speakers < seats.speakers) return "speaker";
  return count.viewers < seats.viewers ? "viewer" : null;
}

/** Quién está en la sala según la caja, por papel; `null` si no contestó. */
export async function roomCount(room: string): Promise<RoomCount | null> {
  // Salas de gs: la foto de la sala trae a cada persona con su `canPublish`.
  if (salasCallsEnabled()) {
    const snap = await salasRoom(room).catch(() => null);
    if (!snap) return null;
    const speakers = snap.people.filter((p) => p?.canPublish === true).length;
    return { speakers, viewers: snap.people.length - speakers };
  }
  const r = await boxGet(`/admin/room/roster?room=${encodeURIComponent(room)}`, 4_000, room).catch(() => null);
  const list = r?.ok ? (r.json as { participants?: unknown } | null)?.participants : null;
  if (!Array.isArray(list)) return null;
  // `canPublish` es el permiso real en la sala: lo tienen anfitrión y ponentes, y a quien el anfitrión le dio la palabra.
  const speakers = list.filter((p) => (p as { canPublish?: unknown } | null)?.canPublish === true).length;
  return { speakers, viewers: list.length - speakers };
}

// ── Liga de ponente ───────────────────────────────────────────────────────────
// Quien entra con la liga normal sólo ve y escribe en el chat; con la de ponente puede hablar y
// compartir pantalla. La llave sale del slug: no se guarda y no se puede adivinar.
export function speakerKey(slug: string, key = signingKey("live-speaker")): string {
  return crypto.createHmac("sha256", key).update(slug).digest("base64url").slice(0, 22);
}

// ── Liga pública de una grabación ─────────────────────────────────────────────
// Quien la tiene ve esa grabación sin cuenta. La llave sale del id: no se guarda y no se puede adivinar.
export function recordingShareKey(id: string, key = signingKey("live-share")): string {
  return crypto.createHmac("sha256", key).update(id).digest("base64url").slice(0, 22);
}

export function isRecordingShareKey(id: string, given: string | null | undefined, key = signingKey("live-share")): boolean {
  if (!given) return false;
  const want = Buffer.from(recordingShareKey(id, key));
  const got = Buffer.from(given);
  return want.length === got.length && crypto.timingSafeEqual(want, got);
}

export function isSpeakerKey(slug: string, given: string | null, key = signingKey("live-speaker")): boolean {
  if (!given) return false;
  const want = Buffer.from(speakerKey(slug, key));
  const got = Buffer.from(given);
  return want.length === got.length && crypto.timingSafeEqual(want, got);
}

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
import { isLivePlanId, livePlanById, type LivePlanId } from "~/lib/live-plans";
import { LIVE_SLUG_PREFIX } from "~/lib/live-slug";

export const LIVE_PLAN_TYPE = "live-plan";

const getStripe = () => new Stripe(process.env.STRIPE_SECRET_KEY as string);

const baseUrl = () =>
  process.env.BASE_URL ||
  (process.env.NODE_ENV === "development" ? `http://localhost:${process.env.PORT || 3000}` : "https://www.fixtergeek.com");

type LiveState = { livePlan: string | null; liveStatus: string | null; livePeriodEnd: Date | null };

/** Plan vigente: pagado (o con cobro en reintento) y sin fecha vencida. */
export function isLiveActive(c: LiveState | null, now = new Date()): boolean {
  if (!c?.livePlan) return false;
  if (c.liveStatus !== "active" && c.liveStatus !== "past_due") return false;
  return !c.livePeriodEnd || c.livePeriodEnd > now;
}

/** El espacio de transmisión de una persona (uno por cuenta), vigente o no. */
export function liveSpaceOf(userId: string) {
  return db.community.findFirst({ where: { ownerId: userId, livePlan: { not: null } }, orderBy: { createdAt: "desc" } });
}

/** Sesión de Checkout del plan. Quien ya tiene uno vigente regresa a su panel sin cobrar dos veces. */
export async function createLivePlanCheckout({ user, plan }: { user: { id: string; email: string }; plan: LivePlanId }) {
  const current = await liveSpaceOf(user.id);
  if (isLiveActive(current)) return `${baseUrl()}/en-vivo/empezar`;
  const p = livePlanById(plan);
  const metadata = { type: LIVE_PLAN_TYPE, plan, userId: user.id };
  const session = await getStripe().checkout.sessions.create({
    mode: "subscription",
    customer_email: user.email,
    line_items: [
      {
        price_data: {
          currency: "mxn",
          product_data: { name: `FixterGeek En vivo · plan ${p.name} (mensual)` },
          unit_amount: p.priceMxn * 100,
          recurring: { interval: "month" },
        },
        quantity: 1,
      },
    ],
    metadata,
    // La suscripción carga los mismos datos: sus eventos llegan sin la sesión.
    subscription_data: { metadata },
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
  if (type !== LIVE_PLAN_TYPE || !userId || !isLivePlanId(plan)) return false;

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
    await db.community.update({ where: { id: existing.id }, data });
    return true;
  }
  if (data.liveStatus === "canceled") return true;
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

/** Tras el Checkout (webhook o regreso a `/en-vivo/empezar`): trae la suscripción y la copia. */
export async function syncLiveFromCheckout(session: Stripe.Checkout.Session): Promise<boolean> {
  if (session.metadata?.type !== LIVE_PLAN_TYPE || !session.subscription) return false;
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
// La caja compartida sólo conoce su cupo total, así que el del plan se cuida en la puerta: antes de
// firmar el ticket se cuenta quién está en la sala. El anfitrión entra siempre.
export const seatsOf = (plan: string | null): number => (plan === "evento" ? 100 : 30);

export const isRoomFull = (headcount: number | null, plan: string | null) => headcount !== null && headcount >= seatsOf(plan);

/** Personas en la sala según la caja; `null` si no contestó (no se le cierra la puerta a nadie por eso). */
export async function roomHeadcount(room: string): Promise<number | null> {
  const r = await boxGet(`/admin/room/roster?room=${encodeURIComponent(room)}`, 4_000).catch(() => null);
  const list = r?.ok ? (r.json as { participants?: unknown } | null)?.participants : null;
  return Array.isArray(list) ? list.length : null;
}

// ── Liga de ponente ───────────────────────────────────────────────────────────
// Quien entra con la liga normal sólo ve y escribe en el chat; con la de ponente puede hablar y
// compartir pantalla. La llave sale del slug: no se guarda y no se puede adivinar.
export function speakerKey(slug: string, key = signingKey("live-speaker")): string {
  return crypto.createHmac("sha256", key).update(slug).digest("base64url").slice(0, 22);
}

export function isSpeakerKey(slug: string, given: string | null, key = signingKey("live-speaker")): boolean {
  if (!given) return false;
  const want = Buffer.from(speakerKey(slug, key));
  const got = Buffer.from(given);
  return want.length === got.length && crypto.timingSafeEqual(want, got);
}

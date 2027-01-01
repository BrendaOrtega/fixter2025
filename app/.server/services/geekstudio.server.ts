// Venta de Geek Studio en `/geekstudio`. Se compra sin cuenta: Stripe pide el correo y la clave es
// lo único que identifica a la persona. Stripe es la fuente de verdad; `RecLicense` es su copia.
import crypto from "node:crypto";
import type { RecLicense as License } from "@prisma/client";
import Stripe from "stripe";
import { getSetting } from "~/.server/config/settings.server";
import { db } from "~/.server/db";
import { sendCampaignEmail, startCampaign } from "~/.server/email-campaign.server";
import { isTesterCode } from "~/.server/services/geekstudio-testers.server";
import { toMembershipStatus } from "~/.server/services/membership.server";
import {
  addMonths,
  GEEKSTUDIO_OFFER,
  GEEKSTUDIO_PRICE,
  GEEKSTUDIO_VERSION,
  type GeekStudioPlan,
  isGeekStudioActive,
  longDate,
  mxn,
  needsOfferEmail,
  needsRenewalNotice,
  openOffer,
} from "~/lib/geekstudio";
import { emailButton, wrapEmailHtml } from "~/utils/emailShell";

export const GEEKSTUDIO_TYPE = "geekstudio";
const SITE = "https://www.fixtergeek.com";
const FROM = "FixterGeek <noreply@fixtergeek.com>";
const SALES_INBOX = "fixtergeek@gmail.com";

const getStripe = () => new Stripe(process.env.STRIPE_SECRET_KEY as string);
const baseUrl = () =>
  process.env.BASE_URL || (process.env.NODE_ENV === "development" ? `http://localhost:${process.env.PORT || 3000}` : SITE);

/** Se prende y se apaga en `/admin/ajustes`; tarda hasta 15 s en llegar a todos. */
export const geekStudioOnSale = () => getSetting("geekstudio.onSale");
/** La app sólo abre ligas https de fixtergeek.com. */
export const GEEKSTUDIO_DOWNLOAD_URL = `${SITE}/geekstudio/descargar`;
const accountUrl = (key: string) => `${SITE}/geekstudio/cuenta?key=${key}`;
const offerUrl = (key: string) => `${SITE}/geekstudio/oferta?key=${key}`;

// ── Clave ─────────────────────────────────────────────────────────────────────
// 32 símbolos sin I, L, O ni U (se confunden al copiarlos a mano): 16 dan 80 bits al azar.
const ALPHABET = "0123456789ABCDEFGHJKMNPQRSTVWXYZ";

export function newGeekStudioKey(): string {
  const chars = [...crypto.randomBytes(16)].map((b) => ALPHABET[b & 31]).join("");
  return `GEEK-${chars.match(/.{4}/g)!.join("-")}`;
}

export async function findGeekStudioLicense(key: string | null | undefined): Promise<License | null> {
  const clean = (key ?? "").trim().toUpperCase();
  if (!/^GEEK(-[0-9A-Z]{4}){4}$/.test(clean)) return null;
  return db.recLicense.findUnique({ where: { key: clean } });
}

// ── Compra ────────────────────────────────────────────────────────────────────
export async function createGeekStudioCheckout(plan: GeekStudioPlan, source?: string | null) {
  const metadata = { type: GEEKSTUDIO_TYPE, plan, consentAt: new Date().toISOString(), ...(source && { source: source.slice(0, 60) }) };
  const every = plan === "month" ? "cada mes" : "cada año";
  const session = await getStripe().checkout.sessions.create({
    mode: "subscription",
    locale: "es-419",
    line_items: [
      {
        price_data: {
          currency: "mxn",
          product_data: { name: "Geek Studio" },
          unit_amount: GEEKSTUDIO_PRICE[plan] * 100,
          recurring: { interval: plan },
        },
        quantity: 1,
      },
    ],
    custom_text: {
      submit: {
        message: `Se renueva ${every} por ${mxn(GEEKSTUDIO_PRICE[plan])}. Te avisamos por correo 7 días antes de cada cobro y puedes cancelar cuando quieras. Lo pagado no se devuelve.`,
      },
    },
    metadata,
    subscription_data: { metadata },
    success_url: `${baseUrl()}/geekstudio/gracias?session_id={CHECKOUT_SESSION_ID}`,
    cancel_url: `${baseUrl()}/geekstudio#precio`,
  });
  return session.url;
}

// ── Copia de la suscripción ───────────────────────────────────────────────────
const readSubscription = (id: string) => getStripe().subscriptions.retrieve(id, { expand: ["customer"] });

/**
 * Copia el estado actual de Stripe y, si la clave es nueva, la manda por correo. Siempre relee la
 * suscripción: un evento repetido o fuera de orden deja lo mismo. `null` si no es de Geek Studio o no se pagó.
 */
export async function syncGeekStudioSubscription(subscriptionId: string): Promise<License | null> {
  return saveSubscription(await readSubscription(subscriptionId));
}

async function saveSubscription(sub: Stripe.Subscription): Promise<License | null> {
  if (sub.metadata?.type !== GEEKSTUDIO_TYPE) return null;
  if (sub.status === "incomplete" || sub.status === "incomplete_expired") return null;

  const item = sub.items.data[0];
  // Con API ≥ 2025-03 el periodo vive en cada item y no en la raíz.
  const periodEnd = (item as any).current_period_end ?? (sub as any).current_period_end;
  const customer = sub.customer as Stripe.Customer | Stripe.DeletedCustomer;
  const email = customer.deleted ? null : customer.email;
  const data = {
    plan: item.price.recurring?.interval === "year" ? "year" : "month",
    status: toMembershipStatus(sub.status),
    periodEnd: new Date(periodEnd * 1000),
    startedAt: new Date(sub.start_date * 1000),
    cancelAtPeriodEnd: sub.cancel_at_period_end || !!sub.cancel_at,
    stripeCustomerId: customer.id,
    ...(email ? { email } : {}),
  };

  const where = { stripeSubscriptionId: sub.id };
  let license = await db.recLicense.findUnique({ where });
  if (license) {
    license = await db.recLicense.update({ where, data });
  } else {
    if (data.status === "canceled") return null;
    if (!email) throw new Error(`Geek Studio: la suscripción ${sub.id} no tiene correo`);
    try {
      license = await db.recLicense.create({ data: { ...data, ...where, email, key: newGeekStudioKey() } });
      await sendSaleNotice(license).catch((e) => console.error("[geekstudio] aviso de la venta:", e));
    } catch (e) {
      // El webhook y `/geekstudio/gracias` llegan a la vez: gana uno y el otro usa su clave.
      if ((e as { code?: string }).code !== "P2002") throw e;
      license = await db.recLicense.update({ where, data });
    }
  }
  if (!license.keyEmailed && license.status !== "canceled") {
    await sendKeyEmail(license).catch((e) => console.error("[geekstudio] correo de la clave:", e));
  }
  return license;
}

export async function syncGeekStudioFromCheckout(session: Stripe.Checkout.Session): Promise<License | null> {
  if (session.metadata?.type !== GEEKSTUDIO_TYPE || !session.subscription) return null;
  return syncGeekStudioSubscription(typeof session.subscription === "string" ? session.subscription : session.subscription.id);
}

/** Regreso de Stripe: la licencia de esa compra, sincronizada aquí por si el webhook no ha llegado. */
export async function geekStudioLicenseFromSession(sessionId: string | null): Promise<License | null> {
  if (!sessionId || !/^cs_\w+$/.test(sessionId)) return null;
  try {
    return await syncGeekStudioFromCheckout(await getStripe().checkout.sessions.retrieve(sessionId));
  } catch (e) {
    console.error("[geekstudio] no pude leer la compra:", e instanceof Error ? e.message : e);
    return null;
  }
}

/** Portal de Stripe: cancelar y cambiar de tarjeta. */
export async function createGeekStudioPortal(license: { stripeCustomerId: string }) {
  const portal = await getStripe().billingPortal.sessions.create({
    customer: license.stripeCustomerId,
    return_url: `${baseUrl()}/geekstudio`,
  });
  return portal.url;
}

// ── Validación desde la app ───────────────────────────────────────────────────
/** Respuesta de `POST /api/geekstudio/license`. Contrato fijo con la app: no cambiar. */
export async function checkGeekStudioLicense(key: string, now = new Date()) {
  const license = await findGeekStudioLicense(key);
  const latest = (await geekStudioOnSale()) ? { version: GEEKSTUDIO_VERSION, url: GEEKSTUDIO_DOWNLOAD_URL } : null;
  if (!license) {
    // Código de tester (GEEK-XXXXXX-XXXXXX): graba sin pagar y se renueva cada vez que la app pregunta.
    if (!/^GEEK(-[0-9A-Z]{6}){2}$/i.test(key.trim()) || !(await isTesterCode(key))) return null;
    return { active: true, plan: "tester", until: Math.floor(addMonths(now, 1).getTime() / 1000), offer: null, latest };
  }
  await db.recLicense.update({ where: { id: license.id }, data: { lastSeenAt: now } });
  return {
    active: isGeekStudioActive(license, now),
    plan: license.plan as GeekStudioPlan,
    until: Math.floor(license.periodEnd.getTime() / 1000),
    offer: openOffer(license, now) ? { amount: GEEKSTUDIO_OFFER, url: offerUrl(license.key) } : null,
    latest,
  };
}

// ── Paso a anual con la oferta ────────────────────────────────────────────────
export type AnnualResult = { ok: true; until: Date } | { ok: false; error: string };

/** Descuento de una sola vez: deja el primer año en $900 y la renovación en $999. */
async function offerCoupon(stripe: Stripe) {
  const off = GEEKSTUDIO_PRICE.year - GEEKSTUDIO_OFFER;
  const id = `geekstudio-anual-menos-${off}`;
  try {
    await stripe.coupons.create({ id, name: "Geek Studio: 12 meses por $900", amount_off: off * 100, currency: "mxn", duration: "once" });
  } catch (e) {
    if ((e as { code?: string }).code !== "resource_already_exists") throw e;
  }
  return id;
}

/**
 * Cobra $900 hoy y deja la renovación en $999 dentro de un año. Si el cobro falla, el mensual queda igual.
 * Si lanza un error, fue antes de cobrar.
 */
export async function acceptAnnualOffer(license: License, now = new Date()): Promise<AnnualResult> {
  const stripe = getStripe();
  const sub = await readSubscription(license.stripeSubscriptionId);
  const current = (await saveSubscription(sub)) ?? license;
  if (current.plan === "year") return { ok: true, until: current.periodEnd };
  const offer = openOffer(current, now);
  if (!offer) return { ok: false, error: "Esta oferta ya no está disponible. No se cobró nada." };

  const item = sub.items.data[0];
  const customer = current.stripeCustomerId;
  const coupon = await offerCoupon(stripe);
  const change = {
    items: [
      {
        id: item.id,
        price_data: {
          currency: "mxn",
          product: typeof item.price.product === "string" ? item.price.product : item.price.product.id,
          recurring: { interval: "year" as const },
          unit_amount: GEEKSTUDIO_PRICE.year * 100,
        },
      },
    ],
    proration_behavior: "none" as const,
    billing_cycle_anchor: "now" as const,
  };

  // Antes de cobrar, Stripe dice cuánto saldría: si no son $900 exactos, no se cobra.
  const preview = await stripe.invoices.createPreview({
    customer,
    subscription: sub.id,
    subscription_details: change,
    discounts: [{ coupon }],
  });
  if (preview.amount_due !== GEEKSTUDIO_OFFER * 100) {
    console.error(`[geekstudio] la oferta de ${sub.id} saldría en ${preview.amount_due}; no se cobró`);
    return { ok: false, error: "No pudimos preparar el cobro de $900. No se cobró nada. Escríbenos a brenda@fixter.org." };
  }

  try {
    await stripe.subscriptions.update(
      sub.id,
      { ...change, discounts: [{ coupon }], payment_behavior: "error_if_incomplete" },
      // La misma llave en un doble clic: Stripe cobra una sola vez.
      { idempotencyKey: `geekstudio-annual-${sub.id}-${offer.month}-${current.annualTries}` },
    );
  } catch (e) {
    if ((e as { statusCode?: number }).statusCode === 402) {
      // Stripe repite la misma respuesta para la misma llave: tras un rechazo, el siguiente intento lleva otra.
      await db.recLicense.updateMany({
        where: { id: current.id, annualTries: current.annualTries },
        data: { annualTries: current.annualTries + 1 },
      });
      return { ok: false, error: "Tu banco rechazó el cobro. Tu plan mensual sigue igual. Cambia tu tarjeta y vuelve a intentarlo." };
    }
    console.error("[geekstudio] paso a anual:", e instanceof Error ? e.message : e);
    return { ok: false, error: "No alcanzamos a confirmar el cobro. Vuelve a dar clic en un minuto: no se cobra dos veces." };
  }

  // Ya se cobró: si esta copia falla, el webhook la repone.
  const saved = await syncGeekStudioSubscription(sub.id).catch((e) => {
    console.error("[geekstudio] copia tras pasar a anual:", e);
    return null;
  });
  return { ok: true, until: saved?.plan === "year" ? saved.periodEnd : addMonths(now, 12) };
}

// ── Correos ───────────────────────────────────────────────────────────────────
type Email = { campaign: string; subject: string; preheader: string; body: string };

const p = (html: string) => `<p style="margin:0 0 16px 0;">${html}</p>`;
const link = (label: string, href: string) => `<a href="${href}" style="color:#186656;font-weight:bold;">${label}</a>`;

export function keyEmail(l: Pick<License, "key">): Email {
  return {
    campaign: "Geek Studio: clave de la licencia",
    subject: "Tu clave de Geek Studio",
    preheader: "Guarda este correo: aquí está la clave que activa Geek Studio en tu Mac.",
    body:
      p("Gracias por comprar Geek Studio. Esta es tu clave:") +
      `<p style="margin:0 0 20px 0;padding:16px;border:1px solid #85DDCB;border-radius:12px;font-size:18px;font-weight:bold;text-align:center;">${l.key}</p>` +
      `<p style="margin:0 0 16px 0;text-align:center;">${emailButton("Descargar Geek Studio", GEEKSTUDIO_DOWNLOAD_URL)}</p>` +
      p("Instala Geek Studio en tu Mac, ábrelo y pega la clave para activarlo.") +
      p(`Para cancelar o cambiar tu tarjeta entra a ${link("Administrar mi plan", accountUrl(l.key))}.`),
  };
}

export function renewalEmail(l: Pick<License, "key" | "plan" | "periodEnd">): Email {
  const amount = mxn(GEEKSTUDIO_PRICE[l.plan as GeekStudioPlan]);
  const date = longDate(l.periodEnd);
  const plan = l.plan === "year" ? "anual" : "mensual";
  return {
    campaign: "Geek Studio: aviso de renovación",
    subject: `Tu plan de Geek Studio se renueva el ${date} por ${amount}`,
    preheader: `Se cobrarán ${amount} a tu tarjeta el ${date}. Puedes cancelar antes.`,
    body:
      p(`Tu plan ${plan} de Geek Studio se renueva el <strong>${date}</strong>. Ese día se cobran <strong>${amount}</strong> a tu tarjeta.`) +
      p("Si quieres seguir usando Geek Studio, tu plan se renueva solo.") +
      p("Si prefieres cancelar, hazlo antes de esa fecha y no se te cobra. Sigues grabando hasta que termine lo que ya pagaste.") +
      `<p style="margin:0;text-align:center;">${emailButton("Cancelar o cambiar tarjeta", accountUrl(l.key))}</p>`,
  };
}

export function offerEmail(l: Pick<License, "key">, endsAt: Date): Email {
  return {
    campaign: "Geek Studio: oferta anual",
    subject: `Paga ${mxn(GEEKSTUDIO_OFFER)} y tienes 12 meses completos de Geek Studio`,
    preheader: `Puedes aceptarla antes del ${longDate(endsAt)}.`,
    body:
      p(`¿Vas a seguir grabando con Geek Studio este año? Paga <strong>${mxn(GEEKSTUDIO_OFFER)}</strong> y tienes 12 meses completos, contados desde el día en que pagas.`) +
      p(`Puedes aceptar antes del ${longDate(endsAt)}. Al terminar los 12 meses, tu plan se renueva por ${mxn(GEEKSTUDIO_PRICE.year)} al año, y te avisamos 7 días antes.`) +
      `<p style="margin:0 0 16px 0;text-align:center;">${emailButton("Ver la oferta", offerUrl(l.key))}</p>` +
      `<p style="margin:0;font-size:13px;color:#5c7076;">Antes de cobrar te mostramos el monto y la fecha de renovación. Si no quieres recibir ofertas de Geek Studio, ${link("escríbenos", "mailto:brenda@fixter.org?subject=Baja%20de%20ofertas%20de%20Geek%20Studio")}.</p>`,
  };
}

/** Una fila `Newsletter` por tipo de correo, para que sus aperturas y clics se junten ahí. */
async function campaignId({ campaign, subject }: Email) {
  const row = await db.newsletter.findFirst({ where: { title: campaign }, select: { id: true } });
  return row?.id ?? startCampaign({ title: campaign, subject });
}

type Mark = Partial<Pick<License, "keyEmailed" | "noticedPeriod" | "offeredMonth">>;

/** Aparta el envío antes de mandarlo (`before` → `after`): dos corridas a la vez mandan uno solo. */
async function sendOnce(l: License, before: Mark, after: Mark, email: Email): Promise<boolean> {
  const id = await campaignId(email);
  const claimed = await db.recLicense.updateMany({ where: { id: l.id, ...before }, data: after });
  if (!claimed.count) return false;
  try {
    await sendCampaignEmail(id, {
      to: l.email,
      from: FROM,
      subject: email.subject,
      // El pie del correo dice «Cancelar suscripción»: aquí lleva justo a eso.
      htmlBody: wrapEmailHtml(email.body, { preheader: email.preheader, promoFooter: false }).replace(/\{\{unsubscribe\}\}/g, accountUrl(l.key)),
    });
    return true;
  } catch (e) {
    // Un error de la base ocurre después de que SES aceptó el correo: ya salió, no se libera.
    if (e instanceof Error && e.name.startsWith("PrismaClient")) {
      console.error("[geekstudio] correo enviado, sin registrar:", e.message);
      return true;
    }
    await db.recLicense.updateMany({ where: { id: l.id, ...after }, data: before });
    throw e;
  }
}

const sendKeyEmail = (l: License) => sendOnce(l, { keyEmailed: false }, { keyEmailed: true }, keyEmail(l));

/** Aviso interno de cada compra nueva. No lleva la clave. */
async function sendSaleNotice(l: License) {
  const plan = l.plan === "year" ? "anual" : "mensual";
  const email: Email = {
    campaign: "Geek Studio: aviso de venta",
    subject: `Venta de Geek Studio: plan ${plan}, ${mxn(GEEKSTUDIO_PRICE[l.plan as GeekStudioPlan])}`,
    preheader: `Compró ${l.email}.`,
    body: p(`<strong>${l.email}</strong> compró el plan ${plan} de Geek Studio.`) + p(`Su plan se renueva el ${longDate(l.periodEnd)}.`),
  };
  await sendCampaignEmail(await campaignId(email), {
    to: SALES_INBOX,
    from: FROM,
    subject: email.subject,
    htmlBody: wrapEmailHtml(email.body, { preheader: email.preheader, promoFooter: false }).replace(/\{\{unsubscribe\}\}/g, SITE),
  });
}

/** Job diario: claves que no salieron, avisos de renovación y ofertas. */
export async function sendGeekStudioEmails(now = new Date()) {
  let sent = 0;
  const licenses = await db.recLicense.findMany({ where: { status: { in: ["active", "past_due"] } } });
  const optedOut = new Set((await db.emailBlacklist.findMany({ select: { email: true } })).map((b) => b.email.toLowerCase()));

  for (const l of licenses) {
    const attempt = async (due: boolean, send: () => Promise<boolean>) => {
      if (!due) return;
      try {
        if (await send()) sent++;
      } catch (e) {
        console.error(`[geekstudio] correo a la licencia ${l.id}:`, e);
      }
    };
    await attempt(!l.keyEmailed, () => sendKeyEmail(l));
    await attempt(needsRenewalNotice(l, now), () =>
      sendOnce(l, { noticedPeriod: l.noticedPeriod }, { noticedPeriod: l.periodEnd.toISOString() }, renewalEmail(l)),
    );
    // La baja sólo quita las ofertas: el aviso de cobro es obligatorio.
    await attempt(needsOfferEmail(l, now) && !optedOut.has(l.email.toLowerCase()), () => {
      const { month, endsAt } = openOffer(l, now)!;
      return sendOnce(l, { offeredMonth: l.offeredMonth }, { offeredMonth: month }, offerEmail(l, endsAt));
    });
  }
  return { sent };
}

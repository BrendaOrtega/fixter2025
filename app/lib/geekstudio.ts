// Geek Studio: precios y fechas. Todo puro; Stripe y la base viven en `geekstudio.server.ts`.

/** Versión que se descarga (venta y testers) y la que se le avisa a la app. Antes de subirla aquí, sube su instalador a `saleInstallerKey`. */
export const GEEKSTUDIO_VERSION = "0.8.3";

export type GeekStudioPlan = "month" | "year";

export const GEEKSTUDIO_PRICE: Record<GeekStudioPlan, number> = { month: 99, year: 999 };
/** Lo que paga hoy quien pasa de mensual a anual dentro de una ventana de oferta. */
export const GEEKSTUDIO_OFFER = 900;

export const isGeekStudioPlan = (v: unknown): v is GeekStudioPlan => v === "month" || v === "year";

const DAY = 24 * 60 * 60 * 1000;
/** Margen por si el webhook de la renovación tarda. */
const GRACE_DAYS = 3;
/** El job es diario: con 8 días de ventana el aviso sale siempre con al menos 7 completos. */
const NOTICE_DAYS = 8;
const RECENT_USE_DAYS = 30;

export type GeekStudioLicense = {
  plan: string;
  status: string;
  periodEnd: Date;
  startedAt: Date;
  cancelAtPeriodEnd: boolean;
  lastSeenAt: Date | null;
  noticedPeriod: string;
  offeredMonth: number;
};

/** Suma meses como Stripe: si el mes no tiene ese día, usa el último (31 ene → 28 feb). */
export function addMonths(date: Date, months: number): Date {
  const d = new Date(date);
  d.setUTCDate(1);
  d.setUTCMonth(d.getUTCMonth() + months);
  const lastDay = new Date(Date.UTC(d.getUTCFullYear(), d.getUTCMonth() + 1, 0)).getUTCDate();
  d.setUTCDate(Math.min(date.getUTCDate(), lastDay));
  return d;
}

/** Mes de cobro en curso, contando desde 1. */
export function billingMonth(startedAt: Date, now: Date): number {
  let month = 1;
  while (now >= addMonths(startedAt, month)) month++;
  return month;
}

/** Oferta anual abierta hoy: mes de cobro 1, 6, 12, 18… y hasta cuándo. `null` si no hay. */
export function openOffer(l: GeekStudioLicense, now: Date): { month: number; endsAt: Date } | null {
  if (l.plan !== "month" || l.status !== "active" || l.cancelAtPeriodEnd || !isGeekStudioActive(l, now)) return null;
  const month = billingMonth(l.startedAt, now);
  return month === 1 || month % 6 === 0 ? { month, endsAt: addMonths(l.startedAt, month) } : null;
}

export function isGeekStudioActive(l: Pick<GeekStudioLicense, "status" | "periodEnd">, now: Date): boolean {
  if (l.status !== "active" && l.status !== "past_due") return false;
  return now.getTime() < l.periodEnd.getTime() + GRACE_DAYS * DAY;
}

/** ¿Toca avisarle de su próxima renovación? */
export function needsRenewalNotice(l: GeekStudioLicense, now: Date): boolean {
  if (l.cancelAtPeriodEnd || !isGeekStudioActive(l, now)) return false;
  const left = l.periodEnd.getTime() - now.getTime();
  return left > 0 && left <= NOTICE_DAYS * DAY && l.noticedPeriod !== l.periodEnd.toISOString();
}

/** ¿Toca mandarle el correo de la oferta? Pasado el primer mes, sólo a quien usa la app. */
export function needsOfferEmail(l: GeekStudioLicense, now: Date): boolean {
  const offer = openOffer(l, now);
  if (!offer || l.offeredMonth === offer.month) return false;
  return offer.month === 1 || (!!l.lastSeenAt && now.getTime() - l.lastSeenAt.getTime() <= RECENT_USE_DAYS * DAY);
}

export const mxn = (n: number) => `$${n.toLocaleString("es-MX")} MXN`;

export const longDate = (d: Date) =>
  d.toLocaleDateString("es-MX", { timeZone: "America/Mexico_City", day: "numeric", month: "long", year: "numeric" });

/** Dónde vive el instalador de venta de esa versión en el almacén privado. */
export const saleInstallerKey = (version: string) => `geekstudio/venta/GeekStudio-${version}.dmg`;

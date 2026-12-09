// Planes de `/en-vivo`. Un solo destino (YouTube) en todos; cambian en cuánta gente cabe, la calidad
// y si la sala lleva la marca del cliente. Participantes: hablan y comparten pantalla (anfitrión
// incluido). Espectadores: entran con la liga, ven y escriben en el chat. El precio de los que
// vienen de `callBoxes` se lee de ahí para que la landing, el home y el cobro digan lo mismo.
import { callBoxes } from "~/components/community/CallBoxes";

type BoxId = (typeof callBoxes)[number]["id"];
const priceOf = (id: BoxId) => callBoxes.find((b) => b.id === id)!.priceMxn;

export type LivePlan = {
  id: string;
  name: string;
  priceMxn: number;
  /** Precio para quien paga en dólares (switch de las tarjetas). Stripe cobra en esa moneda. */
  priceUsd: number;
  /** `once`: pago único por una transmisión programada. `month`: suscripción. */
  billing: "once" | "month";
  /** Alto del video que sale a YouTube. Viaja firmado a la caja, que es quien lo hace cumplir. */
  height: 720 | 1080;
  speakers: number;
  viewers: number;
  /** Color y logo del cliente en la sala. Sin esto la sala sale con la marca de FixterGeek. */
  brand: boolean;
  /** La grabación se guarda y se ve en el panel. Sin esto, el video queda sólo en el canal de YouTube. */
  keepsRecording: boolean;
  /** Transmisiones por periodo de cobro; `null` = sin tope. Lo hace cumplir `airQuota` al dar «Grabar». */
  monthlyAirs: number | null;
  /** Horas de grabaciones guardadas en el panel (0 sin grabación). Lleno: transmite igual y ya no graba. */
  storageHours: number;
  forWho: string;
  onSale: boolean;
};

/** Lo que trae cualquier plan. */
export const liveFeatures = ["Público abierto en YouTube, sin tope", "Pantalla compartida y chat", "Desde tu navegador, sin instalar nada"];

const catalog = [
  { id: "pase", name: "Por llamada", priceMxn: 49, priceUsd: 2.99, billing: "once", height: 1080, speakers: 4, viewers: 0, brand: false, keepsRecording: false, monthlyAirs: null, storageHours: 0, forWho: "Una transmisión; tienes 30 días para programarla", onSale: true },
  { id: "solo", name: "Indi", priceMxn: 99, priceUsd: 5.99, billing: "month", height: 720, speakers: 6, viewers: 0, brand: false, keepsRecording: false, monthlyAirs: 4, storageHours: 0, forWho: "Para transmitir seguido con tus invitados", onSale: true },
  { id: "basico", name: "Pro", priceMxn: priceOf("asesoria"), priceUsd: 14.99, billing: "month", height: 1080, speakers: 10, viewers: 30, brand: true, keepsRecording: true, monthlyAirs: null, storageHours: 10, forWho: "Para clases y entrevistas con tu marca", onSale: true },
  { id: "taller", name: "Taller", priceMxn: priceOf("taller"), priceUsd: 34.99, billing: "month", height: 1080, speakers: 30, viewers: 70, brand: true, keepsRecording: true, monthlyAirs: null, storageHours: 40, forWho: "Para talleres y webinars con público en la sala", onSale: true },
  // Prueba gratis de 10 minutos, una por cuenta (`/en-vivo/probar`). No es tarjeta de precio.
  { id: "prueba", name: "Prueba", priceMxn: 0, priceUsd: 0, billing: "once", height: 720, speakers: 4, viewers: 0, brand: false, keepsRecording: false, monthlyAirs: null, storageHours: 0, forWho: "10 minutos para probar tu transmisión", onSale: false },
  // Sin venta hasta que haya más destinos que YouTube. Se conserva para que una suscripción con este plan siga abriendo su sala.
  { id: "evento", name: "Evento", priceMxn: priceOf("evento"), priceUsd: 54.99, billing: "month", height: 1080, speakers: 30, viewers: 100, brand: true, keepsRecording: true, monthlyAirs: null, storageHours: 100, forWho: "Para lanzamientos y webinars grandes", onSale: false },
] as const satisfies readonly LivePlan[];

export type LivePlanId = (typeof catalog)[number]["id"];

/** Los que se venden hoy, del más barato al más grande. */
export const livePlans: LivePlan[] = catalog.filter((p) => p.onSale);

/** Plan que existe (se venda hoy o no): para leer suscripciones y espacios ya creados. */
export const isKnownLivePlanId = (v: unknown): v is LivePlanId => catalog.some((p) => p.id === v);
/** Plan que se puede comprar hoy: lo único que acepta el cobro. */
export const isLivePlanId = (v: unknown): v is LivePlanId => livePlans.some((p) => p.id === v);
export const livePlanById = (id: LivePlanId): LivePlan => catalog.find((p) => p.id === id)!;
/** El plan de un espacio; uno desconocido se trata como el más chico. */
export const livePlanOf = (plan: string | null | undefined): LivePlan => (isKnownLivePlanId(plan) ? livePlanById(plan) : catalog[0]);

/** Horas en las que volver a arrancar cuenta como la misma transmisión (un corte no gasta otra). */
export const SAME_AIR_HOURS = 3;

/** Renglón de la tarjeta: cuántas transmisiones trae el plan. */
export const airsLabel = (p: Pick<LivePlan, "billing" | "monthlyAirs">): string =>
  p.billing === "once" ? "1 transmisión" : p.monthlyAirs ? `${p.monthlyAirs} transmisiones al mes` : "Transmisiones ilimitadas";

/** Minutos que ocupa una grabación guardada (de su arranque a su fin; en curso, hasta ahora). */
export const recordingMinutes = (r: { startedAt: Date | null; endedAt: Date; status: string }, now = Date.now()): number =>
  r.startedAt ? Math.max(0, ((r.status === "recording" ? now : r.endedAt.getTime()) - r.startedAt.getTime()) / 60_000) : 0;

/** Almacenamiento del plan contra lo ocupado; `null` si el plan no guarda grabaciones. */
export const storageOf = (p: Pick<LivePlan, "storageHours">, usedMinutes: number) =>
  p.storageHours > 0 ? { limitHours: p.storageHours, usedHours: Math.round((usedMinutes / 60) * 10) / 10, full: usedMinutes >= p.storageHours * 60 } : null;

export type LiveCurrency = "mxn" | "usd";
export const isLiveCurrency = (v: unknown): v is LiveCurrency => v === "mxn" || v === "usd";
/** Precio en la moneda elegida, en unidades (no centavos). */
export const priceIn = (p: Pick<LivePlan, "priceMxn" | "priceUsd">, cur: LiveCurrency) => (cur === "usd" ? p.priceUsd : p.priceMxn);
/** «$199» o «$10.99»: sin decimales cuando no los hay. */
export const formatPrice = (n: number) => `$${Number.isInteger(n) ? n : n.toFixed(2)}`;

export type LiveSeats = { speakers: number; viewers: number };

/** Cupos de la sala. Un plan desconocido recibe los más chicos. */
export const seatsOf = (plan: string | null): LiveSeats => {
  const { speakers, viewers } = livePlanOf(plan);
  return { speakers, viewers };
};

// ── Pase por llamada ──────────────────────────────────────────────────────────
// Quien lo compra elige la hora de su evento. La sala abre un rato antes para probar y cierra
// cuando ya pasó el tope de grabación más un margen.
export const PASS_LEAD_MIN = 60;
export const PASS_AFTER_MIN = 180;
// Días desde la compra para elegir la fecha del evento; un pase sin fecha caduca al pasarlos.
export const PASS_SCHEDULE_DAYS = 30;

// Prueba gratis: minutos al aire y días que vive la sala de prueba.
export const TRIAL_MINUTES = 10;
export const TRIAL_ROOM_DAYS = 7;

export { LIVE_SLUG_PREFIX, isLiveSlug } from "~/lib/live-slug";

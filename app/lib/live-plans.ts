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
  forWho: string;
  onSale: boolean;
};

/** Lo que trae cualquier plan. */
export const liveFeatures = ["Público abierto en YouTube, sin tope", "Pantalla compartida y chat", "Desde tu navegador, sin instalar nada"];

const catalog = [
  { id: "pase", name: "Por llamada", priceMxn: 49, billing: "once", height: 1080, speakers: 4, viewers: 0, brand: false, keepsRecording: false, monthlyAirs: null, forWho: "Una transmisión; tienes 30 días para programarla", onSale: true },
  { id: "solo", name: "Indi", priceMxn: 99, billing: "month", height: 720, speakers: 6, viewers: 0, brand: false, keepsRecording: false, monthlyAirs: 4, forWho: "Para transmitir seguido con tus invitados", onSale: true },
  { id: "basico", name: "Pro", priceMxn: priceOf("asesoria"), billing: "month", height: 1080, speakers: 10, viewers: 30, brand: true, keepsRecording: true, monthlyAirs: null, forWho: "Para clases y entrevistas con tu marca", onSale: true },
  { id: "taller", name: "Taller", priceMxn: priceOf("taller"), billing: "month", height: 1080, speakers: 30, viewers: 70, brand: true, keepsRecording: true, monthlyAirs: null, forWho: "Para talleres y webinars con público en la sala", onSale: true },
  // Prueba gratis de 10 minutos, una por cuenta (`/en-vivo/probar`). No es tarjeta de precio.
  { id: "prueba", name: "Prueba", priceMxn: 0, billing: "once", height: 720, speakers: 4, viewers: 0, brand: false, keepsRecording: false, monthlyAirs: null, forWho: "10 minutos para probar tu transmisión", onSale: false },
  // Sin venta hasta que haya más destinos que YouTube. Se conserva para que una suscripción con este plan siga abriendo su sala.
  { id: "evento", name: "Evento", priceMxn: priceOf("evento"), billing: "month", height: 1080, speakers: 30, viewers: 100, brand: true, keepsRecording: true, monthlyAirs: null, forWho: "Para lanzamientos y webinars grandes", onSale: false },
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

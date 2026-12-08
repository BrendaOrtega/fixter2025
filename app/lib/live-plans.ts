// Planes de `/en-vivo` (8-dic-2026): los dos de `callBoxes` que transmiten a YouTube. El precio y los
// límites se leen de ahí para que la landing, el home y el cobro digan lo mismo.
import { callBoxes } from "~/components/community/CallBoxes";

export type LivePlanId = "taller" | "evento";

const pick = (id: LivePlanId) => callBoxes.find((b) => b.id === id)!;

export const livePlans = [
  {
    id: "taller" as const,
    name: "Taller",
    priceMxn: pick("taller").priceMxn,
    forWho: "Para talleres, clases y webinars chicos",
    features: [
      "En vivo a tu canal de YouTube en 1080p",
      "Tu color de marca y tu logo en la sala",
      "30 personas dentro de la sala",
      "Grabación de hasta 2 horas",
      "Pantalla compartida y chat",
    ],
  },
  {
    id: "evento" as const,
    name: "Evento",
    priceMxn: pick("evento").priceMxn,
    forWho: "Para lanzamientos y webinars grandes",
    features: [
      "Todo lo del plan Taller",
      "100 personas dentro de la sala",
      "Quiz en vivo con tablero de puntos",
      "Público abierto por YouTube, sin tope",
    ],
  },
];

export const isLivePlanId = (v: unknown): v is LivePlanId => v === "taller" || v === "evento";
export const livePlanById = (id: LivePlanId) => livePlans.find((p) => p.id === id)!;

export { LIVE_SLUG_PREFIX, isLiveSlug } from "~/lib/live-slug";

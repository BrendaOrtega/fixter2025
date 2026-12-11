// Hackatón de creación de videos con IA: datos del evento en UN solo lugar.
// Lo usan la landing (`app/routes/hackaton-videos.tsx`), el registro
// (`app/.server/services/hackaton-videos.server.ts`) y los correos.
//
// ⚠️ TODO_BLISS: todo lo que vale `null` aquí NO está decidido. La landing enseña «por anunciar»
// y el correo no promete nada que no esté aquí. No inventar valores: los fija bliss.

export const HACKATON_VIDEOS_PATH = "/hackaton-videos";
export const HACKATON_VIDEOS_URL = `https://www.fixtergeek.com${HACKATON_VIDEOS_PATH}`;
export const HACKATON_VIDEOS_TITLE = "Hackatón de creación de videos con IA";

export const TODO_BLISS = {
  /** Inicio y fin en ISO con zona (p. ej. "2027-01-20T19:00:00-06:00"). null = sin fecha. */
  startsAt: "2026-12-22T19:00:00-06:00" as string | null,
  endsAt: null as string | null,
  /** Dónde se transmite, como se le dice a la gente (p. ej. "YouTube y la llamada del club"). */
  streamWhere: "En vivo en el Club de Agentes, con salida pública a YouTube y Facebook" as string | null,
  /** true = gratis; false = de pago (falta precio); null = sin decidir. */
  isFree: true as boolean | null,
  /** Lugares para participar (con caja de Ghosty). null = sin decidir; la landing no enseña cupo. */
  seats: null as number | null,
  /** Short del hackatón (mp4 vertical + póster). null = la landing enseña el celular animado en su lugar. */
  short: {
    src: "https://easybits-public.t3.storage.dev/699f35cbc8ad86037eda62b1/BFdXyl-X1fCS",
    poster: "https://easybits-public.t3.storage.dev/699f35cbc8ad86037eda62b1/ZwUl7Jm063sh",
  } as { src: string; poster: string } | null,
  /** Precio en MXN si no es gratis. */
  priceMxn: null as number | null,
  /** Niveles de patrocinio: nombre y monto en MXN. Vacío = sin definir (se pide propuesta). */
  sponsorTiers: [] as { name: string; amountMxn: number; perks: string }[],
};

/** Día de la llamada en CDMX (YYYYMMDD) para el pase del club; null mientras no haya fecha. */
export function hackatonCallDay(): string | null {
  if (!TODO_BLISS.startsAt) return null;
  const d = new Date(TODO_BLISS.startsAt);
  // CDMX es UTC−6 todo el año desde 2022 (misma cuenta que `cdmxDay` del club).
  const cdmx = new Date(d.getTime() - 6 * 60 * 60 * 1000);
  return cdmx.toISOString().slice(0, 10).replace(/-/g, "");
}

/** Texto de la fecha para la landing y el correo. */
export function hackatonWhenText(): string {
  if (!TODO_BLISS.startsAt) return "Fecha por anunciar";
  const d = new Date(TODO_BLISS.startsAt);
  return `${d.toLocaleDateString("es-MX", {
    weekday: "long",
    day: "numeric",
    month: "long",
    timeZone: "America/Mexico_City",
  })}, ${d.toLocaleTimeString("es-MX", { hour: "numeric", minute: "2-digit", timeZone: "America/Mexico_City" })} (CDMX)`;
}

export function hackatonPriceText(): string {
  if (TODO_BLISS.isFree === true) return "Gratis";
  if (TODO_BLISS.isFree === false && TODO_BLISS.priceMxn) return `$${TODO_BLISS.priceMxn.toLocaleString("es-MX")} MXN`;
  return "Costo por anunciar";
}

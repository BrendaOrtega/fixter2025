// Clics que sí ayudan a decidir, en una lista cerrada. Se guardan sin cookies, IP ni datos de la persona (`/api/click`).
export const CLICK_LABELS = [
  // Botones que llevan a Ghosty Video, por lugar
  "cta-menu", "cta-hero", "cta-pasos", "cta-cierre", "precios",
  // Cómo se reparte la atención en la home y el blog
  "yivi-linea", "yivi-franja", "geekstudio-hero",
  // Qué se toca en `/yivi`
  "video-corrido", "video-idea", "video-cholula", "video-tula", "video-mercadito", "sonido",
  "peticion-cambios", "peticion-marca", "peticion-voz", "peticion-equipo", "peticion-redes",
] as const;
export type ClickLabel = (typeof CLICK_LABELS)[number];

export type Arrival = { utmSource: string | null; utmMedium: string | null; utmCampaign: string | null };

const readArrival = (search: string): Arrival => {
  const q = new URLSearchParams(search);
  return { utmSource: q.get("utm_source"), utmMedium: q.get("utm_medium"), utmCampaign: q.get("utm_campaign") };
};
// De dónde llegó, leído al cargar y guardado sólo en memoria: al cambiar de página dentro del sitio la URL pierde los UTM.
const arrival: Arrival = typeof window === "undefined" ? readArrival("") : readArrival(window.location.search);

export function recordClick(label: ClickLabel) {
  try {
    navigator.sendBeacon("/api/click", JSON.stringify({ path: window.location.pathname, label, ...arrival }));
  } catch {
    // Medir nunca rompe un clic.
  }
}

const GHOSTY_VIDEO = "https://video.ghosty.studio";
/** Liga a Ghosty Video con el botón que se tocó (`utm_content`) y de dónde venía la visita (`utm_campaign`). */
export function ghostyVideoUrl(path: string, place: ClickLabel, from: string | null = null) {
  const url = new URL(path, GHOSTY_VIDEO);
  url.searchParams.set("utm_source", "fixtergeek");
  url.searchParams.set("utm_medium", "yivi");
  url.searchParams.set("utm_content", place);
  if (from) url.searchParams.set("utm_campaign", from.slice(0, 60));
  return url.href;
}
export const arrivedFrom = () => arrival.utmSource;

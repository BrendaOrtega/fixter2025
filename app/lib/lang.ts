// Idioma de las pantallas de transmisión en vivo del club (5-dic-2026). Lo pidió el App Review de
// Meta: el revisor tiene que ver la app en inglés. No es i18n del sitio: sólo el panel
// «Transmisión», el selector de Página de Facebook y la sala de llamada. Español por defecto.
export type Lang = "es" | "en";

export const pickLang = (v: unknown): Lang => (v === "en" ? "en" : "es");

/** Elige el texto del idioma: `tr(lang, "Grabar", "Record")`. */
export const tr = (lang: Lang, es: string, en: string) => (lang === "en" ? en : es);

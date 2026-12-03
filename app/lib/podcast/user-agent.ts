// Qué app pidió un episodio, a partir de su User-Agent. Sirve para las estadísticas del anfitrión
// (descargas por app). Núcleo puro: no importa nada de la app.

export type PodcastApp =
  | "apple"
  | "spotify"
  | "overcast"
  | "pocketcasts"
  | "castbox"
  | "podcastaddict"
  | "browser"
  | "bot"
  | "other";

export const PODCAST_APP_LABELS: Record<PodcastApp, string> = {
  apple: "Apple Podcasts",
  spotify: "Spotify",
  overcast: "Overcast",
  pocketcasts: "Pocket Casts",
  castbox: "Castbox",
  podcastaddict: "Podcast Addict",
  browser: "Navegador",
  bot: "Bot",
  other: "Otra app",
};

// El orden importa: la app gana sobre el navegador, y un bot que se dice «Mozilla» sigue siendo bot.
const RULES: Array<[PodcastApp, RegExp]> = [
  ["bot", /bot\b|crawler|spider|curl\/|wget|python-|go-http|okhttp|axios|node-fetch|facebookexternalhit|feedfetcher|headless/i],
  ["spotify", /spotify/i],
  ["overcast", /overcast/i],
  ["pocketcasts", /pocket ?casts/i],
  ["castbox", /castbox/i],
  ["podcastaddict", /podcastaddict|podcast ?addict/i],
  // La app de Podcasts de Apple se presenta como «Podcasts/…», «AppleCoreMedia» o «iTMS».
  ["apple", /applecoremedia|^podcasts\/|\bpodcasts\/\d|itms|apple ?podcasts|watchos/i],
  ["browser", /mozilla\/|chrome\/|safari\/|firefox\//i],
];

export function podcastAppFrom(ua: string | null | undefined): PodcastApp {
  if (!ua || !ua.trim()) return "other";
  for (const [app, re] of RULES) if (re.test(ua)) return app;
  return "other";
}

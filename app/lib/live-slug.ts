/** Los espacios de transmisión de `/en-vivo` llevan este prefijo en el slug: así se distinguen de una comunidad. */
export const LIVE_SLUG_PREFIX = "vivo-";
export const isLiveSlug = (slug: string) => slug.startsWith(LIVE_SLUG_PREFIX);

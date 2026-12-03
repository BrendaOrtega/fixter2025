// Reglas para contar una descarga como la cuenta IAB: una por episodio, por IP y por día, y sólo
// cuando la petición arranca desde el byte 0 (los reproductores piden el archivo en pedazos).
// Núcleo puro: no importa nada de la app.

/** Una petición cuenta si no trae `Range` o si su rango empieza en 0. */
export function countsAsDownload(range: string | null | undefined): boolean {
  if (!range) return true;
  const m = range.trim().match(/^bytes=(\d*)-/i);
  if (!m) return false;
  return m[1] === "0";
}

/** Día de la descarga en UTC (AAAA-MM-DD): la llave para no contar dos veces la misma IP. */
export function downloadDay(at: Date): string {
  return at.toISOString().slice(0, 10);
}

/** Toma la IP del cliente de las cabeceras del proxy; `null` si no hay ninguna. */
export function clientIpFrom(get: (name: string) => string | null): string | null {
  const forwarded = get("x-forwarded-for")?.split(",")[0]?.trim();
  return get("fly-client-ip") || get("cf-connecting-ip") || forwarded || get("x-real-ip") || null;
}

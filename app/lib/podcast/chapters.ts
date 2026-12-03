// Capítulos de un episodio a partir de su descripción (las líneas «mm:ss Título» que ya escribimos
// para YouTube). Salen en el formato JSON de Podcasting 2.0 (`application/json+chapters`).
// Núcleo puro: no importa nada de la app.

export type Chapter = { startTime: number; title: string };

const LINE = /^\s*(?:(\d{1,2}):)?(\d{1,2}):(\d{2})\s+[-–—·]?\s*(.+?)\s*$/;

/** Convierte «1:02:03», «12:28» o «00:00» a segundos; `null` si no es un tiempo. */
export function parseTimestamp(raw: string): number | null {
  const m = raw.trim().match(/^(?:(\d{1,2}):)?(\d{1,2}):(\d{2})$/);
  if (!m) return null;
  const [, h, min, s] = m;
  if (Number(s) > 59) return null;
  return Number(h ?? 0) * 3600 + Number(min) * 60 + Number(s);
}

/**
 * Saca los capítulos de un texto. Sólo cuentan si empiezan en 0 y van en orden, igual que la
 * regla de YouTube: así una hora suelta en un párrafo no se vuelve capítulo.
 */
export function parseChapters(text: string): Chapter[] {
  const out: Chapter[] = [];
  for (const line of text.split(/\r?\n/)) {
    const m = line.match(LINE);
    if (!m) continue;
    const [, h, min, s, title] = m;
    if (Number(s) > 59) continue;
    const startTime = Number(h ?? 0) * 3600 + Number(min) * 60 + Number(s);
    if (out.length && startTime <= out[out.length - 1].startTime) continue;
    out.push({ startTime, title });
  }
  if (!out.length || out[0].startTime !== 0) return [];
  return out;
}

/** El documento JSON que piden `podcast:chapters` y las apps (versión 1.2.0 del formato). */
export function chaptersJson(chapters: Chapter[]) {
  return { version: "1.2.0", chapters: chapters.map((c) => ({ startTime: c.startTime, title: c.title })) };
}

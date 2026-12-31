// Subir un video a YouTube por la Data API v3 (núcleo sin imports de la app: recibe el token y un `fetch`).
//
// Subida «reanudable» por pedazos: el archivo nunca está entero en memoria y un corte de red sigue desde donde iba, sin
// crear un segundo video. Programar = privado + `publishAt`: YouTube lo hace público solo a esa hora.
// Docs: https://developers.google.com/youtube/v3/docs/videos/insert
const UPLOAD = "https://www.googleapis.com/upload/youtube/v3/videos?uploadType=resumable&part=snippet,status";
const API = "https://www.googleapis.com/youtube/v3";
export const CHUNK = 8 * 1024 * 1024; // múltiplo de 256 KB, como lo pide YouTube
export const MAX_BYTES = 512 * 1024 * 1024;

export type Privacy = "public" | "unlisted" | "private";
export type Upload = { url: string; title: string; description?: string; privacy?: Privacy; publishAt?: Date | null };

export class YouTubeUploadError extends Error {
  constructor(message: string, readonly reason = "", readonly status = 0) {
    super(message);
  }
}

const SAY: Record<string, string> = {
  quotaExceeded: "YouTube ya no recibe más videos de la app por hoy. Intenta mañana.",
  uploadLimitExceeded: "Tu canal llegó a su límite de videos por hoy en YouTube.",
  youtubeSignupRequired: "Esa cuenta de Google no tiene canal de YouTube.",
  invalidPublishAt: "YouTube no aceptó esa fecha.",
};

async function fail(r: Response): Promise<YouTubeUploadError> {
  const j = (await r.json().catch(() => ({}))) as { error?: { message?: string; errors?: { reason?: string }[] } };
  const reason = j.error?.errors?.[0]?.reason ?? "";
  return new YouTubeUploadError(SAY[reason] ?? j.error?.message ?? `YouTube respondió ${r.status}`, reason, r.status);
}

/** YouTube no acepta < ni > y corta el título a 100 letras y la descripción a 5,000 bytes. */
export const cleanTitle = (s: string) => [...s.replace(/[<>]/g, "").replace(/\s+/g, " ").trim()].slice(0, 100).join("");
export function cleanDescription(s: string): string {
  let out = s.replace(/[<>]/g, "").trim();
  while (Buffer.byteLength(out) > 5000) out = [...out].slice(0, -20).join("");
  return out;
}

/** Hasta qué byte tiene ya YouTube («bytes=0-524287» → 524288); 0 si nada. */
export const received = (range: string | null) => { const m = /bytes=0-(\d+)/.exec(range ?? ""); return m ? Number(m[1]) + 1 : 0; };

/** Abre una subida reanudable y regresa su dirección. Quien la tenga sólo puede mandar ESTE video: no lleva el token. */
export async function openUpload(f: typeof fetch, token: string, v: Omit<Upload, "url">, total: number): Promise<string> {
  const start = await f(UPLOAD, {
    method: "POST",
    headers: { authorization: `Bearer ${token}`, "content-type": "application/json; charset=UTF-8", "x-upload-content-type": "video/mp4", "x-upload-content-length": String(total) },
    body: JSON.stringify({
      snippet: { title: cleanTitle(v.title) || "Mi video", description: cleanDescription(v.description ?? ""), categoryId: "22" },
      status: { selfDeclaredMadeForKids: false, ...(v.publishAt ? { privacyStatus: "private", publishAt: v.publishAt.toISOString() } : { privacyStatus: v.privacy ?? "public" }) },
    }),
    signal: AbortSignal.timeout(30_000),
  });
  const to = start.headers.get("location");
  if (!start.ok || !to) throw await fail(start);
  return to;
}

export async function uploadVideo(f: typeof fetch, token: string, v: Upload, o: { wait?: (ms: number) => Promise<void>; beat?: (sent: number, total: number) => void } = {}): Promise<{ id: string; privacy: string }> {
  const wait = o.wait ?? ((ms: number) => new Promise<void>((r) => setTimeout(r, ms)));
  // El tamaño sale del propio archivo: un GET de un byte, porque una liga firmada no siempre deja HEAD
  const probe = await f(v.url, { headers: { range: "bytes=0-0" }, signal: AbortSignal.timeout(20_000) });
  const total = Number(/\/(\d+)$/.exec(probe.headers.get("content-range") ?? "")?.[1]);
  await probe.arrayBuffer().catch(() => null);
  if (probe.status !== 206 || !total) throw new YouTubeUploadError("No pude leer el video.");
  if (total > MAX_BYTES) throw new YouTubeUploadError("El video pesa demasiado para subirlo.");
  const to = await openUpload(f, token, v, total);
  let sent = 0, misses = 0, ask = false;
  for (;;) {
    try {
      let r: Response;
      if (ask) r = await f(to, { method: "PUT", headers: { "content-range": `bytes */${total}` }, signal: AbortSignal.timeout(30_000) });
      else {
        const end = Math.min(sent + CHUNK, total) - 1, part = await f(v.url, { headers: { range: `bytes=${sent}-${end}` }, signal: AbortSignal.timeout(60_000) });
        if (part.status !== 206) throw new Error(`el archivo contestó ${part.status}`);
        r = await f(to, { method: "PUT", headers: { "content-range": `bytes ${sent}-${end}/${total}`, "content-type": "video/mp4" }, body: await part.arrayBuffer(), signal: AbortSignal.timeout(120_000) });
      }
      if (r.ok) {
        const j = (await r.json()) as { id?: string; status?: { privacyStatus?: string } };
        if (!j.id) throw new YouTubeUploadError("YouTube no dijo cuál es el video.", "sin_id");
        return { id: j.id, privacy: j.status?.privacyStatus ?? "" };
      }
      if (r.status === 308) { const now = received(r.headers.get("range")); if (now > sent) misses = 0; else if (!ask) misses++; sent = now; ask = false; o.beat?.(sent, total); if (misses > 4) throw new YouTubeUploadError("YouTube dejó de recibir el video.", "atorado"); continue; }
      if (r.status < 500) throw await fail(r);
      throw new Error(`YouTube respondió ${r.status}`);
    } catch (e) {
      if (e instanceof YouTubeUploadError) throw e;
      // Un corte: se pregunta cuánto llegó antes de mandar más
      if (++misses > 4) throw new YouTubeUploadError("Se cortó la subida a YouTube.", "red");
      ask = true;
      await wait(1000 * 2 ** misses);
    }
  }
}

/** Borra el video (cancelar uno programado). Si ya no existe, da lo mismo. */
export async function deleteVideo(f: typeof fetch, token: string, id: string): Promise<void> {
  const r = await f(`${API}/videos?id=${encodeURIComponent(id)}`, { method: "DELETE", headers: { authorization: `Bearer ${token}` }, signal: AbortSignal.timeout(20_000) });
  if (!r.ok && r.status !== 404) throw await fail(r);
}

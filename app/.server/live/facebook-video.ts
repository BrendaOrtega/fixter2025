// Copia de ghosty-studio/app/lib/video/publish/facebook-video.ts (31-dic-2026).
// Publicar un video en una Página de Facebook (núcleo sin imports de la app: recibe el token y un `fetch`).
//
// Vertical de 3 a 90 s → Reel. Lo demás → video de la Página. Facebook baja el archivo de una liga: por aquí no pasa.
// Programar es de Facebook mismo: entre 10 minutos y 29 días.
// Docs: https://developers.facebook.com/docs/video-api/guides/reels-publishing
const GRAPH = "https://graph.facebook.com/v23.0";

export type PageVideo = { url: string; title: string; description: string; seconds: number; width: number; height: number; publishAt?: Date | null };
export class FacebookVideoError extends Error {
  constructor(message: string, readonly code = 0, /** No se sabe si alcanzó a salir */ readonly unsure = false) {
    super(message);
  }
}
type Answer = { id?: string; video_id?: string; upload_url?: string; success?: boolean; permalink_url?: string; error?: { message?: string; code?: number; error_user_msg?: string } };

export const isReel = (v: Pick<PageVideo, "seconds" | "width" | "height">): boolean => v.seconds >= 3 && v.seconds <= 90 && Math.abs(v.width / v.height - 9 / 16) < 0.02;

async function call(f: typeof fetch, url: string, init: RequestInit, last = false): Promise<Answer> {
  let r: Response;
  try { r = await f(url, { ...init, signal: AbortSignal.timeout(90_000) }); } catch { throw new FacebookVideoError("Facebook no contestó.", 0, last); }
  const j = (await r.json().catch(() => ({}))) as Answer;
  if (r.ok && !j.error) return j;
  const code = j.error?.code ?? 0;
  // 190: el permiso de la Página ya no sirve. 368: Facebook frenó a la Página por sus propias reglas
  throw new FacebookVideoError(code === 190 ? "Facebook ya no nos da permiso en esa Página. Conéctala otra vez." : j.error?.error_user_msg ?? j.error?.message ?? `Facebook respondió ${r.status}`, code, last && r.status >= 500);
}
const form = (token: string, body: Record<string, string>): RequestInit => ({ method: "POST", headers: { "content-type": "application/x-www-form-urlencoded" }, body: new URLSearchParams({ ...body, access_token: token }) });
const unix = (d: Date) => String(Math.floor(+d / 1000));

export async function postVideo(f: typeof fetch, page: { id: string; token: string }, v: PageVideo): Promise<{ id: string; url: string }> {
  const later = v.publishAt ? unix(v.publishAt) : null, text = v.description || v.title;
  let id: string | undefined;
  if (isReel(v)) {
    const s = await call(f, `${GRAPH}/${page.id}/video_reels`, form(page.token, { upload_phase: "start" }));
    if (!s.video_id || !s.upload_url) throw new FacebookVideoError("Facebook no abrió la subida.");
    id = s.video_id;
    await call(f, s.upload_url, { method: "POST", headers: { authorization: `OAuth ${page.token}`, file_url: v.url } });
    await call(f, `${GRAPH}/${page.id}/video_reels`, form(page.token, { upload_phase: "finish", video_id: id, title: v.title, description: text, video_state: later ? "SCHEDULED" : "PUBLISHED", ...(later && { scheduled_publish_time: later }) }), true);
  } else {
    id = (await call(f, `${GRAPH}/${page.id}/videos`, form(page.token, { file_url: v.url, title: v.title, description: text, ...(later ? { published: "false", scheduled_publish_time: later } : {}) }), true)).id;
    if (!id) throw new FacebookVideoError("Facebook no dijo cuál es el video.", 0, true);
  }
  // La liga es un adorno: si no la da, se arma con el id
  const at = await call(f, `${GRAPH}/${id}?${new URLSearchParams({ fields: "permalink_url", access_token: page.token })}`, {}).then((j) => j.permalink_url, () => undefined);
  return { id, url: at ? new URL(at, "https://www.facebook.com").toString() : `https://www.facebook.com/${id}` };
}

/** Quita un video programado. */
export const dropVideo = (f: typeof fetch, token: string, id: string) => call(f, `${GRAPH}/${id}?${new URLSearchParams({ access_token: token })}`, { method: "DELETE" });

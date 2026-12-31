// Los canales de YouTube de quienes publican desde Yivi (video.ghosty.studio). Decisión de bliss, 28-dic-2026: se usa el
// permiso de FixterGeek, igual que WhatsApp va por Formmy.
//
// El token NUNCA sale de aquí: Studio firma lo que pide (`api/partners/youtube`) y FixterGeek sube, programa o borra.
// Conectar: Studio pide una liga → Google → `/login?auth=google` con un `state` que empieza con `yivi.` → la persona vuelve
// a Yivi con un pase de un solo uso → Yivi lo confirma con SU sesión. Sin ese último paso, una liga mandada a otra persona
// conectaría el canal de ella a la cuenta de quien la mandó.
//
// La firma usa la credencial de partner que ya comparten las dos apps (GHOSTY_PARTNER_KEY / _SECRET), con el prefijo «yt.»
// para que una firma de otra ruta no valga aquí.
import crypto from "node:crypto";
import { db } from "~/.server/db";
import { decryptSecret, encryptSecret, signingKey } from "~/.server/live/secret-vault.server";
import { myChannel } from "~/.server/live/youtube-live";
import { YouTubeUploadError, deleteVideo, uploadVideo, type Privacy } from "~/.server/live/youtube-upload";
import { YOUTUBE_SCOPE, revokeGoogleToken, youtubeConfigured } from "./club-live.server";

const PREFIX = "yivi.", CONNECT_MS = 15 * 60_000, WINDOW_S = 300, STALE_MS = 10 * 60_000;
const TOKEN_URL = "https://oauth2.googleapis.com/token";
const redirectUri = () => `${process.env.NODE_ENV === "production" ? "https://www.fixtergeek.com" : "http://localhost:3000"}/login?auth=google`;
const same = (a: string, b: string) => a.length === b.length && crypto.timingSafeEqual(Buffer.from(a), Buffer.from(b));

export class YiviError extends Error {
  constructor(message: string, readonly status = 400, readonly code = "error") {
    super(message);
  }
}

// ── La firma de Studio ────────────────────────────────────────────────────────
export function validSignature(h: Headers, raw: string, now = Date.now()): boolean {
  const key = process.env.GHOSTY_PARTNER_KEY, secret = process.env.GHOSTY_PARTNER_KEY_SECRET, ts = h.get("x-ghosty-ts") ?? "";
  if (!key || !secret || h.get("x-ghosty-key") !== key || !/^\d{9,11}$/.test(ts) || Math.abs(now / 1000 - Number(ts)) > WINDOW_S) return false;
  return same(h.get("x-ghosty-sig") ?? "", crypto.createHmac("sha256", secret).update(`yt.${ts}.${key}.${raw}`).digest("hex"));
}

// ── Conectar ──────────────────────────────────────────────────────────────────
type State = { owner: string; to: string; exp: number };
const sign = (body: string, key: Buffer) => crypto.createHmac("sha256", key).update(body).digest("base64url");
export const isYiviState = (s: string | null) => !!s?.startsWith(PREFIX);
export function signState(st: State, key = signingKey("yivi-state")): string {
  const body = Buffer.from(JSON.stringify(st)).toString("base64url");
  return `${PREFIX}${body}.${sign(body, key)}`;
}
export function openState(raw: string | null, key = signingKey("yivi-state"), now = Date.now()): State | null {
  if (!isYiviState(raw)) return null;
  const [body, sig] = raw!.slice(PREFIX.length).split(".");
  if (!body || !sig || !same(sign(body, key), sig)) return null;
  const st = JSON.parse(Buffer.from(body, "base64url").toString()) as State;
  return st.exp > now ? st : null;
}
/** Sólo se regresa a Yivi. */
export function safeReturn(raw: unknown): string | null {
  try { const u = new URL(String(raw)); return u.protocol === "https:" && u.hostname === "video.ghosty.studio" ? u.toString() : null; } catch { return null; }
}

/** `to` va firmado en el `state`: quien llama ya comprobó que es de la casa. */
export function connect(owner: string, to: string | null, lang?: unknown): string {
  if (!to) throw new YiviError("regreso inválido");
  if (!youtubeConfigured()) throw new YiviError("YouTube no está configurado", 503);
  return `https://accounts.google.com/o/oauth2/v2/auth?${new URLSearchParams({
    client_id: process.env.GOOGLE_CLIENT_ID as string, redirect_uri: redirectUri(), response_type: "code",
    access_type: "offline", prompt: "select_account consent", include_granted_scopes: "false",
    scope: `openid email ${YOUTUBE_SCOPE}`, hl: lang === "en" ? "en" : "es-419", state: signState({ owner, to, exp: Date.now() + CONNECT_MS }),
  })}`;
}

/** Cierra el OAuth. Deja el canal en espera y regresa a Yivi con su pase; `null` si el `state` no es nuestro o caducó. */
export async function finishYivi(o: { code: string | null; state: string | null; error: string | null }): Promise<string | null> {
  const st = openState(o.state);
  if (!st) return null;
  const back = (q: Record<string, string>) => { const u = new URL(st.to); for (const [k, v] of Object.entries(q)) u.searchParams.set(k, v); return u.toString(); };
  if (o.error || !o.code) return back({ youtube: "cancelado" });
  try {
    const r = await fetch(TOKEN_URL, { method: "POST", headers: { "content-type": "application/x-www-form-urlencoded" }, body: new URLSearchParams({ client_id: process.env.GOOGLE_CLIENT_ID as string, client_secret: process.env.GOOGLE_SECRET as string, grant_type: "authorization_code", code: o.code, redirect_uri: redirectUri() }), signal: AbortSignal.timeout(15_000) });
    const t = (await r.json().catch(() => ({}))) as { refresh_token?: string; access_token?: string; scope?: string };
    // Google deja desmarcar el permiso y aun así da token
    if (!t.scope?.split(" ").includes(YOUTUBE_SCOPE) || !t.refresh_token || !t.access_token) return back({ youtube: "sin_permiso" });
    const ch = await myChannel(fetch, t.access_token);
    if (!ch) return back({ youtube: "sin_canal" });
    const pass = crypto.randomBytes(24).toString("base64url");
    await db.yiviConnect.deleteMany({ where: { expiresAt: { lt: new Date() } } });
    await db.yiviConnect.create({ data: { id: pass, owner: st.owner, channelId: ch.id, name: ch.title, tokenEnc: Uint8Array.from(encryptSecret(t.refresh_token)), expiresAt: new Date(Date.now() + CONNECT_MS) } });
    return back({ youtube: "listo", pase: pass });
  } catch (e) {
    console.error("[yivi-youtube] regreso de Google:", e instanceof Error ? e.message : e);
    return back({ youtube: "error" });
  }
}

export async function confirm(owner: string, pass: unknown) {
  const p = typeof pass === "string" ? await db.yiviConnect.findUnique({ where: { id: pass } }) : null;
  // El pase de otra cuenta no se gasta: sólo no vale aquí
  if (!p || p.owner !== owner || p.expiresAt < new Date()) throw new YiviError("Esa conexión ya caducó. Conéctalo otra vez.", 410, "caduco");
  const id = `${owner}:${p.channelId}`, data = { owner, channelId: p.channelId, name: p.name, tokenEnc: p.tokenEnc, lost: false };
  await db.yiviChannel.upsert({ where: { id }, create: { id, ...data }, update: data });
  await db.yiviConnect.deleteMany({ where: { id: p.id } });
  return { id: p.channelId, name: p.name };
}

export const channels = async (owner: string) => (await db.yiviChannel.findMany({ where: { owner }, orderBy: { createdAt: "asc" } })).map((c) => ({ id: c.channelId, name: c.name, lost: c.lost }));

export async function unlink(owner: string, channelId: string) {
  const c = await db.yiviChannel.findUnique({ where: { id: `${owner}:${channelId}` } });
  if (!c) return;
  // Se borra aunque Google no conteste; se revoca si nadie más usa el mismo canal
  await db.yiviChannel.delete({ where: { id: c.id } });
  if (!(await revokeGoogleToken(decryptSecret(c.tokenEnc)))) console.error("[yivi-youtube] Google no confirmó la revocación");
}

export async function accessToken(owner: string, channelId: string): Promise<string> {
  const id = `${owner}:${channelId}`, c = await db.yiviChannel.findUnique({ where: { id } });
  if (!c) throw new YiviError("Ese canal ya no está conectado.", 404, "sin_canal");
  const r = await fetch(TOKEN_URL, { method: "POST", headers: { "content-type": "application/x-www-form-urlencoded" }, body: new URLSearchParams({ client_id: process.env.GOOGLE_CLIENT_ID as string, client_secret: process.env.GOOGLE_SECRET as string, grant_type: "refresh_token", refresh_token: decryptSecret(c.tokenEnc) }), signal: AbortSignal.timeout(15_000) });
  const t = (await r.json().catch(() => ({}))) as { access_token?: string; error?: string };
  if (t.access_token) return t.access_token;
  if (t.error === "invalid_grant") { await db.yiviChannel.update({ where: { id }, data: { lost: true } }); throw new YiviError("YouTube ya no nos da permiso en ese canal. Conéctalo otra vez.", 409, "reconectar"); }
  throw new YiviError("Google no contestó. Intenta en un momento.", 502);
}

// ── Publicar ──────────────────────────────────────────────────────────────────
const view = (p: { state: string; videoId: string | null; privacy: string | null; error: string | null; updatedAt: Date }) => ({
  // Un reinicio a media subida: no se repite solo, porque quizá sí alcanzó a salir
  state: p.state === "sending" && Date.now() - +p.updatedAt > STALE_MS ? "unknown" : p.state,
  videoId: p.videoId, privacy: p.privacy, error: p.error, url: p.videoId ? `https://youtu.be/${p.videoId}` : null,
});

/** El archivo sólo puede venir del almacenamiento de Studio. */
export function safeSource(raw: unknown): string | null {
  try { const u = new URL(String(raw)); return u.protocol === "https:" && (u.hostname === "t3.storage.dev" || u.hostname.endsWith(".t3.storage.dev") || u.hostname.endsWith(".tigris.dev")) ? u.toString() : null; } catch { return null; }
}

type Body = { op?: unknown; owner?: unknown; id?: unknown; channel?: unknown; pass?: unknown; returnTo?: unknown; lang?: unknown; url?: unknown; title?: unknown; description?: unknown; privacy?: unknown; publishAt?: unknown };
const str = (v: unknown, max: number) => (typeof v === "string" ? v.slice(0, max) : "");

async function publish(owner: string, b: Body) {
  const id = str(b.id, 60), channel = str(b.channel, 60), url = safeSource(b.url), title = str(b.title, 300).trim(), at = b.publishAt ? new Date(String(b.publishAt)) : null;
  if (!/^[\w-]{10,60}$/.test(id) || !url || !title) throw new YiviError("faltan datos del video");
  if (at && !(+at > Date.now() + 5 * 60_000)) throw new YiviError("La fecha tiene que ser al menos 5 minutos después de ahora.", 422, "fecha");
  const privacy: Privacy = b.privacy === "unlisted" || b.privacy === "private" ? b.privacy : "public";
  const token = await accessToken(owner, channel);
  // El id lo pone Studio y es la llave: el mismo pedido dos veces es un solo video
  try { await db.yiviPost.create({ data: { id, owner, channelId: channel, state: "sending" } }); } catch (e) { const was = await db.yiviPost.findUnique({ where: { id } }); if (was?.owner === owner) return view(was); throw e; }
  void uploadVideo(fetch, token, { url, title, description: str(b.description, 6000), privacy, publishAt: at }, { beat: () => void db.yiviPost.update({ where: { id }, data: { updatedAt: new Date() } }).catch(() => {}) })
    .then((v) => db.yiviPost.update({ where: { id }, data: { state: at ? "scheduled" : "published", videoId: v.id, privacy: v.privacy } }))
    .catch((e) => { console.error("[yivi-youtube] subida:", e instanceof Error ? e.message : e); const cut = e instanceof YouTubeUploadError && ["red", "sin_id", "atorado"].includes(e.reason); return db.yiviPost.update({ where: { id }, data: { state: cut ? "unknown" : "failed", error: e instanceof YouTubeUploadError ? e.message : "No se pudo subir a YouTube." } }); })
    .catch((e) => console.error("[yivi-youtube] no pude anotar cómo quedó:", e instanceof Error ? e.message : e));
  return { state: "sending", videoId: null, privacy: null, error: null, url: null };
}

async function ownPost(owner: string, id: unknown) {
  const p = typeof id === "string" ? await db.yiviPost.findUnique({ where: { id } }) : null;
  if (!p || p.owner !== owner) throw new YiviError("No encuentro esa publicación.", 404, "no_existe");
  return p;
}

export async function handleYivi(b: Body): Promise<unknown> {
  const owner = str(b.owner, 60);
  if (!/^[\w-]{10,60}$/.test(owner)) throw new YiviError("falta owner");
  switch (b.op) {
    case "connect": return { url: connect(owner, safeReturn(b.returnTo), b.lang) };
    case "confirm": return { channel: await confirm(owner, b.pass) };
    case "channels": return { channels: await channels(owner) };
    case "unlink": await unlink(owner, str(b.channel, 60)); return { ok: true };
    case "publish": return { post: await publish(owner, b) };
    case "post": return { post: view(await ownPost(owner, b.id)) };
    case "cancel": {
      const p = await ownPost(owner, b.id);
      if (p.state !== "scheduled" || !p.videoId) throw new YiviError("Sólo se puede cancelar lo que está programado.", 409, "no_programado");
      await deleteVideo(fetch, await accessToken(owner, p.channelId), p.videoId);
      return { post: view(await db.yiviPost.update({ where: { id: p.id }, data: { state: "canceled" } })) };
    }
    default: throw new YiviError("op desconocida");
  }
}

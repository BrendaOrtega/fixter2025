// Publicar desde Geek Studio (31-dic-2026). La Mac habla sólo con FixterGeek y nunca ve un permiso de YouTube o Facebook.
//
// Quién es: la Mac guarda una llave al azar en su llavero y aquí sólo se usa su huella (`geek_…`), sin cuenta ni correo.
// Conectar: la red regresa a `geekstudio://connected` con un pase de un solo uso, que sólo vale con la llave de la Mac que lo
// pidió. Así, una liga de conexión mandada a otra persona no liga su canal.
// YouTube: aquí se abre la subida y la Mac manda el archivo directo a YouTube; por aquí no pasa el video.
// Facebook: sus Páginas llegan por la app «Ghosty Publica» de Studio (firmado). Facebook baja el video de una copia temporal.
//
// Reusa las tablas de Yivi: el dueño empieza con `geek_` y las Páginas llevan `fb:` antes de su id.
import crypto from "node:crypto";
import { db } from "~/.server/db";
import { FacebookVideoError, postVideo } from "~/.server/live/facebook-video";
import { decryptSecret, encryptSecret } from "~/.server/live/secret-vault.server";
import { YouTubeUploadError, openUpload, type Privacy } from "~/.server/live/youtube-upload";
import { geekPostFile } from "~/.server/tigrs";
import { YiviError as PublishError, accessToken, channels, confirm, connect, unlink } from "./yivi-youtube.server";

export { PublishError };
const RETURN = "geekstudio://connected", FB = "fb:", STALE_MS = 30 * 60_000, DAY_MS = 86_400_000;
/** YouTube deja 100 subidas al día para toda la app, junto con Yivi. */
export const PER_MAC = 10, PER_DAY = 50;
const MAX_BYTES = { youtube: 20e9, facebook: 1e9 };

/** La huella de la Mac, o `null` si la llave no tiene forma de llave. */
export function ownerOf(h: Headers): string | null {
  const key = /^Bearer ([\w-]{43})$/.exec(h.get("authorization") ?? "")?.[1];
  return key ? `geek_${crypto.createHash("sha256").update(key).digest("hex").slice(0, 40)}` : null;
}

async function studio<T>(body: Record<string, unknown>): Promise<T> {
  const key = process.env.GHOSTY_PARTNER_KEY, secret = process.env.GHOSTY_PARTNER_KEY_SECRET;
  if (!key || !secret) throw new PublishError("Facebook no está disponible por ahora.", 503, "sin_llave");
  const raw = JSON.stringify(body), ts = String(Math.floor(Date.now() / 1000));
  const sig = crypto.createHmac("sha256", secret).update(`fb.${ts}.${key}.${raw}`).digest("hex");
  const r = await fetch("https://www.ghosty.studio/api/partners/facebook", { method: "POST", headers: { "content-type": "application/json", "x-ghosty-key": key, "x-ghosty-ts": ts, "x-ghosty-sig": sig }, body: raw, signal: AbortSignal.timeout(25_000) }).catch(() => null);
  const j = (await r?.json().catch(() => null)) as (T & { error?: string; code?: string }) | null;
  if (!r?.ok || !j) throw new PublishError(r?.status === 410 && j?.error ? j.error : "Facebook no está disponible por ahora. Intenta en un momento.", r?.status === 410 ? 410 : 502, j?.code ?? "facebook");
  return j;
}

async function accounts(owner: string) {
  return (await channels(owner)).map(({ id, name, lost }) => (id.startsWith(FB) ? { network: "facebook", id: id.slice(FB.length), name, lost } : { network: "youtube", id, name, lost }));
}

async function confirmPages(owner: string, pass: string) {
  const { pages } = await studio<{ pages: { id: string; name: string; token: string }[] }>({ op: "claim", owner, pass });
  for (const p of pages) {
    const id = `${owner}:${FB}${p.id}`, data = { owner, channelId: FB + p.id, name: p.name.slice(0, 120), tokenEnc: Uint8Array.from(encryptSecret(p.token)), lost: false };
    await db.yiviChannel.upsert({ where: { id }, create: { id, ...data }, update: data });
  }
}

type Post = { id: string; channelId: string; state: string; videoId: string | null; privacy: string | null; error: string | null; updatedAt: Date };
const view = (p: Post) => ({
  id: p.id, privacy: p.privacy, error: p.error,
  // Un reinicio a medias: no se repite solo, porque quizá sí alcanzó a salir
  state: p.state === "sending" && Date.now() - +p.updatedAt > STALE_MS ? "unknown" : p.state,
  // De Facebook se guarda la liga completa; de YouTube, el id
  url: !p.videoId ? null : p.videoId.startsWith("https://") ? p.videoId : `https://youtu.be/${p.videoId}`,
});

type Body = Record<string, unknown>;
const str = (v: unknown, max: number) => (typeof v === "string" ? v.slice(0, max).trim() : "");
const num = (v: unknown) => (typeof v === "number" && Number.isFinite(v) && v > 0 ? v : 0);
const network = (b: Body): "youtube" | "facebook" => { if (b.network === "youtube" || b.network === "facebook") return b.network; throw new PublishError("Falta la red."); };
const facts = (b: Body) => ({ title: str(b.title, 250), description: str(b.description, 6000), seconds: num(b.seconds), width: num(b.width), height: num(b.height) });

/** Aparta la publicación y dice a dónde manda la Mac el archivo. */
async function start(owner: string, b: Body) {
  const net = network(b), id = str(b.id, 60), account = str(b.account, 60), bytes = Math.floor(num(b.bytes)), v = facts(b);
  if (!/^[\w-]{16,60}$/.test(id) || !bytes || !v.title || !v.seconds || !v.width || !v.height) throw new PublishError("Faltan datos del video.");
  if (bytes > MAX_BYTES[net]) throw new PublishError(net === "facebook" ? "Facebook recibe videos de hasta 1 GB. Expórtalo en calidad Ligera." : "El video pesa demasiado para subirlo.", 413, "peso");
  if (await db.yiviPost.findUnique({ where: { id } })) throw new PublishError("Ese video ya se está publicando.", 409, "repetido");
  const since = { gt: new Date(Date.now() - DAY_MS) }, live = { not: "failed" };
  if ((await db.yiviPost.count({ where: { owner, createdAt: since, state: live } })) >= PER_MAC) throw new PublishError(`Llegaste a ${PER_MAC} publicaciones en un día. Intenta mañana.`, 429, "limite");
  if (net === "youtube" && (await db.yiviPost.count({ where: { owner: { startsWith: "geek_" }, channelId: { startsWith: "UC" }, createdAt: since, state: live } })) >= PER_DAY) throw new PublishError("YouTube ya no recibe más videos de la app por hoy. Intenta mañana.", 429, "limite");
  if (net === "facebook") {
    await page(owner, account);
    await db.yiviPost.create({ data: { id, owner, channelId: FB + account, state: "sending" } });
    return { upload: await geekPostFile.put(id) };
  }
  const privacy: Privacy = b.privacy === "unlisted" || b.privacy === "private" ? b.privacy : "public";
  const token = await accessToken(owner, account);
  const upload = await openUpload(fetch, token, { title: v.title, description: v.description, privacy }, bytes);
  await db.yiviPost.create({ data: { id, owner, channelId: account, state: "sending" } });
  return { upload };
}

async function page(owner: string, id: string) {
  const c = await db.yiviChannel.findUnique({ where: { id: `${owner}:${FB}${id}` } });
  if (!c || c.lost) throw new PublishError("Conecta esa Página otra vez.", 409, "reconectar");
  return c;
}

/** La Mac terminó de mandar el archivo. En YouTube ya quedó; a Facebook se le pide que lo baje y lo publique. */
async function finish(owner: string, b: Body) {
  const p = await own(owner, b.id), mark = (data: { state: string; videoId?: string; privacy?: string; error?: string }) => db.yiviPost.update({ where: { id: p.id }, data });
  if (p.state !== "sending") return view(p);
  if (b.failed) return view(await mark({ state: "failed", error: "No terminó de subir." }));
  if (!p.channelId.startsWith(FB)) {
    const videoId = str(b.videoId, 20);
    if (!/^[\w-]{11}$/.test(videoId)) throw new PublishError("YouTube no dijo cuál es el video.");
    return view(await mark({ state: "published", videoId, privacy: str(b.privacy, 12) || "public" }));
  }
  const v = facts(b), c = await page(owner, p.channelId.slice(FB.length));
  if (!v.title || !v.seconds || !v.width || !v.height) throw new PublishError("Faltan datos del video.");
  if (!(await geekPostFile.size(p.id))) throw new PublishError("El video no terminó de subir.", 409, "archivo");
  // Dos avisos de la misma Mac publican una sola vez
  if (!(await db.yiviPost.updateMany({ where: { id: p.id, state: "sending", privacy: null }, data: { privacy: "public" } })).count) return view(p);
  void postVideo(fetch, { id: p.channelId.slice(FB.length), token: decryptSecret(c.tokenEnc) }, { url: await geekPostFile.read(p.id), ...v })
    .then((r) => mark({ state: "published", videoId: r.url }), async (e) => {
      console.error("[geekstudio] Facebook:", e instanceof Error ? e.message : e);
      const known = e instanceof FacebookVideoError;
      if (known && e.code === 190) await db.yiviChannel.update({ where: { id: c.id }, data: { lost: true } });
      return mark({ state: known && e.unsure ? "unknown" : "failed", error: known ? e.message.slice(0, 300) : "No se pudo publicar en Facebook." });
    })
    .catch((e) => console.error("[geekstudio] no pude anotar cómo quedó:", e instanceof Error ? e.message : e));
  return view(p);
}

async function own(owner: string, id: unknown) {
  const p = typeof id === "string" ? await db.yiviPost.findUnique({ where: { id } }) : null;
  if (!p || p.owner !== owner) throw new PublishError("No encuentro esa publicación.", 404, "no_existe");
  return p;
}

export async function handlePublish(owner: string, b: Body): Promise<unknown> {
  switch (b.op) {
    case "accounts":
      void geekPostFile.sweep().catch((e) => console.error("[geekstudio] no pude limpiar:", e instanceof Error ? e.message : e));
      return { accounts: await accounts(owner) };
    case "connect":
      return network(b) === "youtube" ? { url: connect(owner, RETURN) } : await studio<{ url: string }>({ op: "connect", owner });
    case "confirm": {
      const pass = str(b.pass, 60);
      if (network(b) === "youtube") await confirm(owner, pass);
      else await confirmPages(owner, pass);
      return { accounts: await accounts(owner) };
    }
    case "unlink": {
      const id = str(b.account, 60);
      if (network(b) === "youtube") await unlink(owner, id);
      else await db.yiviChannel.deleteMany({ where: { id: `${owner}:${FB}${id}` } });
      return { accounts: await accounts(owner) };
    }
    case "start":
      return await start(owner, b).catch((e) => { throw e instanceof YouTubeUploadError ? new PublishError(e.message, 422, e.reason || "youtube") : e; });
    case "finish": return { post: await finish(owner, b) };
    case "post": return { post: view(await own(owner, b.id)) };
    default: throw new PublishError("Operación desconocida.");
  }
}

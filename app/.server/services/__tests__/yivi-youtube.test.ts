import crypto from "node:crypto";
import { beforeEach, describe, expect, it, vi } from "vitest";

// Base de mentiras: tres tablas en memoria con lo que usa el servicio
const t = vi.hoisted(() => {
  const table = () => { const rows = new Map<string, any>(); const hit = (r: any, w: any) => Object.entries(w).every(([k, v]) => (v && typeof v === "object" && "lt" in (v as object) ? r[k] < (v as any).lt : r[k] === v)); return { rows,
    findUnique: async ({ where }: any) => rows.get(where.id) ?? null, findMany: async ({ where }: any) => [...rows.values()].filter((r) => hit(r, where)),
    create: async ({ data }: any) => { if (rows.has(data.id)) throw new Error("repetido"); const r = { videoId: null, privacy: null, error: null, updatedAt: new Date(), createdAt: new Date(), ...data }; rows.set(data.id, r); return r; },
    update: async ({ where, data }: any) => { const r = { ...rows.get(where.id), updatedAt: new Date(), ...data }; rows.set(where.id, r); return r; },
    upsert: async ({ where, create, update }: any) => { const r = { createdAt: new Date(), ...(rows.get(where.id) ?? create), ...update }; rows.set(where.id, r); return r; },
    delete: async ({ where }: any) => rows.delete(where.id), deleteMany: async ({ where }: any) => { for (const [k, r] of rows) if (hit(r, where)) rows.delete(k); return { count: 0 }; } }; };
  return { yiviChannel: table(), yiviConnect: table(), yiviPost: table() };
});
vi.mock("~/.server/db", () => ({ db: t }));

import { CHUNK, cleanDescription, cleanTitle, uploadVideo } from "~/.server/live/youtube-upload";
import { finishYivi, handleYivi, openState, safeReturn, safeSource, signState, validSignature } from "../yivi-youtube.server";

const ME = "cuenta_de_bliss_1", OTHER = "cuenta_ajena_222", TO = "https://video.ghosty.studio/conectado?to=x";
const j = (b: unknown, status = 200, headers = {}) => new Response(JSON.stringify(b), { status, headers });

/** YouTube y el almacenamiento, de mentiras. `cut`: el pedazo n se pierde de camino. */
function world({ size = CHUNK * 2 + 10, cut = -1, err = null as any } = {}) {
  const calls: { url: string; method: string; headers: Headers; body: any }[] = []; let have = 0, puts = 0;
  const f = vi.fn(async (input: any, init: any = {}) => {
    const url = String(input), h = new Headers(init.headers), c = { url, method: init.method ?? "GET", headers: h, body: init.body }; calls.push(c);
    if (url.includes("t3.storage.dev")) { const [a, b] = h.get("range")!.slice(6).split("-").map(Number); return new Response(new Uint8Array(Math.min(b, size - 1) - a + 1), { status: 206, headers: { "content-range": `bytes ${a}-${b}/${size}` } }); }
    if (url.endsWith("/token")) return j({ access_token: "at", refresh_token: "rt", scope: "openid https://www.googleapis.com/auth/youtube" });
    if (url.endsWith("/revoke")) return j({});
    if (url.includes("/channels")) return j({ items: [{ id: "UC1", snippet: { title: "Mi canal" } }] });
    if (c.method === "DELETE") return new Response(null, { status: 204 });
    if (url.includes("uploadType=resumable")) return err ? j({ error: { message: "no", errors: [{ reason: err }] } }, 403) : new Response("", { status: 200, headers: { location: "https://up/1" } });
    const range = h.get("content-range")!;
    if (!range.startsWith("bytes */")) { if (puts++ === cut) throw new Error("se cortó"); have = Number(/-(\d+)\//.exec(range)![1]) + 1; }
    return have >= size ? j({ id: "vid1", status: { privacyStatus: "private" } }) : new Response(null, { status: 308, headers: have ? { range: `bytes=0-${have - 1}` } : {} });
  });
  return { f: f as unknown as typeof fetch, calls };
}
const src = "https://t3.storage.dev/ghosty-teams/a.mp4?firma=1", nap = async () => {};

beforeEach(() => { for (const x of Object.values(t)) x.rows.clear(); vi.stubEnv("STREAM_KEYS_MASTER", "a".repeat(64)); vi.stubEnv("GOOGLE_CLIENT_ID", "cid"); vi.stubEnv("GOOGLE_SECRET", "s"); vi.stubEnv("GHOSTY_PARTNER_KEY", "gpk_1"); vi.stubEnv("GHOSTY_PARTNER_KEY_SECRET", "gps_1"); });

describe("subir a YouTube", () => {
  it("va por pedazos y programar es privado con fecha", async () => {
    const w = world(), at = new Date(Date.now() + 864e5);
    expect(await uploadVideo(w.f, "tok", { url: src, title: "Hola", publishAt: at }, { wait: nap })).toEqual({ id: "vid1", privacy: "private" });
    expect(w.calls.filter((c) => c.method === "PUT").map((c) => c.headers.get("content-range"))).toEqual([`bytes 0-${CHUNK - 1}/${CHUNK * 2 + 10}`, `bytes ${CHUNK}-${CHUNK * 2 - 1}/${CHUNK * 2 + 10}`, `bytes ${CHUNK * 2}-${CHUNK * 2 + 9}/${CHUNK * 2 + 10}`]);
    expect(JSON.parse(w.calls.find((c) => c.method === "POST")!.body).status).toEqual({ selfDeclaredMadeForKids: false, privacyStatus: "private", publishAt: at.toISOString() });
  });
  it("un corte pregunta cuánto llegó y sigue: un solo video", async () => {
    const w = world({ cut: 1 }); await uploadVideo(w.f, "tok", { url: src, title: "Hola" }, { wait: nap });
    expect(w.calls.some((c) => c.headers.get("content-range")?.startsWith("bytes */"))).toBe(true); expect(w.calls.filter((c) => c.method === "POST")).toHaveLength(1);
  });
  it("el límite del día se dice con palabras", async () => { await expect(uploadVideo(world({ err: "quotaExceeded" }).f, "t", { url: src, title: "x" }, { wait: nap })).rejects.toThrow(/por hoy/); });
  it("título y descripción caben", () => { expect(cleanTitle("<b>" + "ñ".repeat(200))).toHaveLength(100); expect(Buffer.byteLength(cleanDescription("ñ".repeat(4000)))).toBeLessThanOrEqual(5000); });
});

describe("la firma y las ligas", () => {
  const h = (raw: string, prefix = "yt.", ts = Math.floor(Date.now() / 1000)) => new Headers({ "x-ghosty-key": "gpk_1", "x-ghosty-ts": String(ts), "x-ghosty-sig": crypto.createHmac("sha256", "gps_1").update(`${prefix}${ts}.gpk_1.${raw}`).digest("hex") });
  it("sólo la de Studio, para esta ruta y reciente", () => {
    expect(validSignature(h("{}"), "{}")).toBe(true); expect(validSignature(h("{}"), "{ }")).toBe(false); expect(validSignature(h("{}", ""), "{}")).toBe(false);
    expect(validSignature(h("{}", "yt.", 1_700_000_000), "{}")).toBe(false); expect(validSignature(new Headers(), "{}")).toBe(false);
  });
  it("sólo regresa a Yivi y sólo lee de nuestro almacenamiento", () => {
    expect(safeReturn(TO)).toBe(TO); for (const u of ["https://evil.com", "http://video.ghosty.studio", "https://video.ghosty.studio.evil.com", null]) expect(safeReturn(u)).toBeNull();
    expect(safeSource(src)).toBe(src); for (const u of ["http://169.254.169.254/", "https://evil.com/t3.storage.dev", "https://xt3.storage.dev/a"]) expect(safeSource(u)).toBeNull();
  });
  it("un state caducado o alterado no abre", () => { const s = signState({ owner: ME, to: TO, exp: Date.now() + 1000 }); expect(openState(s)?.owner).toBe(ME); expect(openState(s + "x")).toBeNull(); expect(openState(signState({ owner: ME, to: TO, exp: 1 }))).toBeNull(); });
});

describe("conectar y publicar", () => {
  const join = async () => { const back = new URL((await finishYivi({ code: "c", state: signState({ owner: ME, to: TO, exp: Date.now() + 9e5 }), error: null }))!); return back.searchParams.get("pase"); };
  it("el canal no queda hasta confirmarlo con la misma cuenta, y el pase sirve una vez", async () => {
    vi.stubGlobal("fetch", world().f); const pass = await join();
    expect(await handleYivi({ op: "channels", owner: ME })).toEqual({ channels: [] });
    await expect(handleYivi({ op: "confirm", owner: OTHER, pass })).rejects.toThrow(/caducó/);
    expect(await handleYivi({ op: "confirm", owner: ME, pass })).toEqual({ channel: { id: "UC1", name: "Mi canal" } });
    await expect(handleYivi({ op: "confirm", owner: ME, pass })).rejects.toThrow(/caducó/);
    expect(JSON.stringify(await handleYivi({ op: "channels", owner: ME }))).not.toMatch(/rt|token/);
  });
  it("publica una vez aunque se pida dos, y cancela sólo lo programado", async () => {
    const w = world(); vi.stubGlobal("fetch", w.f); await handleYivi({ op: "confirm", owner: ME, pass: await join() });
    const ask = { op: "publish", owner: ME, id: "post_123456", channel: "UC1", url: src, title: "Hola", publishAt: new Date(Date.now() + 864e5).toISOString() };
    await handleYivi(ask); await handleYivi(ask);
    await vi.waitFor(async () => expect(await handleYivi({ op: "post", owner: ME, id: ask.id })).toMatchObject({ post: { state: "scheduled", url: "https://youtu.be/vid1" } }));
    expect(w.calls.filter((c) => c.url.includes("uploadType"))).toHaveLength(1);
    await expect(handleYivi({ op: "post", owner: OTHER, id: ask.id })).rejects.toThrow(/No encuentro/); await expect(handleYivi({ ...ask, id: "post_ajeno_1", owner: OTHER })).rejects.toThrow(/conectado/);
    expect(await handleYivi({ op: "cancel", owner: ME, id: ask.id })).toMatchObject({ post: { state: "canceled" } }); await expect(handleYivi({ op: "cancel", owner: ME, id: ask.id })).rejects.toThrow(/programado/);
  });
  it("una fecha pasada no sale, y desconectar borra y revoca", async () => {
    const w = world(); vi.stubGlobal("fetch", w.f); await handleYivi({ op: "confirm", owner: ME, pass: await join() });
    await expect(handleYivi({ op: "publish", owner: ME, id: "post_123457", channel: "UC1", url: src, title: "x", publishAt: "2020-01-01" })).rejects.toThrow(/5 minutos/);
    await handleYivi({ op: "unlink", owner: ME, channel: "UC1" }); expect(await handleYivi({ op: "channels", owner: ME })).toEqual({ channels: [] }); expect(w.calls.some((c) => c.url.endsWith("/revoke"))).toBe(true);
  });
});

import { beforeEach, describe, expect, it, vi } from "vitest";

// Base, almacén y redes de mentiras: nada sale a internet
const t = vi.hoisted(() => {
  const hit = (r: any, w: any): boolean => Object.entries(w).every(([k, v]: any) => v && typeof v === "object" ? (!("gt" in v) || r[k] > v.gt) && (!("lt" in v) || r[k] < v.lt) && (!("not" in v) || r[k] !== v.not) && (!("startsWith" in v) || r[k].startsWith(v.startsWith)) : r[k] === v);
  const table = () => { const rows = new Map<string, any>(); return { rows,
    findUnique: async ({ where }: any) => rows.get(where.id) ?? null, findMany: async ({ where }: any) => [...rows.values()].filter((r) => hit(r, where)), count: async ({ where }: any) => [...rows.values()].filter((r) => hit(r, where)).length,
    create: async ({ data }: any) => { const r = { videoId: null, privacy: null, error: null, updatedAt: new Date(), createdAt: new Date(), ...data }; rows.set(data.id, r); return r; },
    update: async ({ where, data }: any) => { const r = { ...rows.get(where.id), ...data }; rows.set(where.id, r); return r; },
    updateMany: async ({ where, data }: any) => { let count = 0; for (const [k, r] of rows) if (hit(r, where)) { rows.set(k, { ...r, ...data }); count++; } return { count }; },
    upsert: async ({ where, create, update }: any) => { const r = { createdAt: new Date(), ...(rows.get(where.id) ?? create), ...update }; rows.set(where.id, r); return r; },
    delete: async ({ where }: any) => rows.delete(where.id), deleteMany: async ({ where }: any) => { let count = 0; for (const [k, r] of rows) if (hit(r, where)) { rows.delete(k); count++; } return { count }; } }; };
  return { db: { yiviChannel: table(), yiviConnect: table(), yiviPost: table() }, size: 5 };
});
vi.mock("~/.server/db", () => ({ db: t.db }));
vi.mock("~/.server/tigrs", () => ({ geekPostFile: { put: async (id: string) => `https://s3/put/${id}`, read: async (id: string) => `https://s3/read/${id}`, size: async () => t.size, sweep: async () => 0 } }));

import { action } from "~/routes/api/geekstudio.publish";
import { finishYivi } from "../yivi-youtube.server";
import { PER_MAC, handlePublish, ownerOf } from "../geekstudio-publish.server";

const j = (b: unknown, status = 200, headers = {}) => new Response(JSON.stringify(b), { status, headers });
const KEY = "k".repeat(43), ME = ownerOf(new Headers({ authorization: `Bearer ${KEY}` }))!, OTHER = `geek_${"0".repeat(40)}`;
const video = { title: "Mi clase", description: "Hola", bytes: 1000, seconds: 30, width: 1920, height: 1080 };
const id = (n = 0) => `publicacion-numero-${n}`;
let calls: { url: string; init: any }[] = [];

beforeEach(() => {
  for (const x of Object.values(t.db)) x.rows.clear();
  calls = []; t.size = 5;
  Object.assign(process.env, { STREAM_KEYS_MASTER: "ab".repeat(32), GOOGLE_CLIENT_ID: "g", GOOGLE_SECRET: "s", GHOSTY_PARTNER_KEY: "gpk_x", GHOSTY_PARTNER_KEY_SECRET: "gps_x" });
  vi.stubGlobal("fetch", vi.fn(async (input: any, init: any = {}) => {
    const url = String(input); calls.push({ url, init });
    if (url.endsWith("/token")) return j({ access_token: "at", refresh_token: "rt", scope: "https://www.googleapis.com/auth/youtube" });
    if (url.includes("/channels")) return j({ items: [{ id: "UCmio", snippet: { title: "Mi canal" } }] });
    if (url.includes("uploadType=resumable")) return new Response("", { headers: { location: "https://up/1" } });
    if (url.includes("ghosty.studio")) { const b = JSON.parse(init.body); return b.op === "connect" ? j({ url: "https://facebook/login" }) : b.pass === "bueno" ? j({ pages: [{ id: "111", name: "Mi Página", token: "tok_pagina" }] }) : j({ error: "Esa conexión ya caducó.", code: "caduco" }, 410); }
    if (url.includes("/111/videos")) return j({ id: "9" });
    if (url.includes("graph.facebook.com")) return j({ permalink_url: "/watch/?v=9" });
    return j({});
  }));
});
const youtube = async (owner = ME) => {
  const { url } = (await handlePublish(owner, { op: "connect", network: "youtube" })) as any;
  const back = new URL((await finishYivi({ code: "c", state: new URL(url).searchParams.get("state"), error: null }))!);
  return back;
};

describe("publicar desde Geek Studio", () => {
  it("la llave de la Mac se reconoce y no se guarda", () => {
    expect(ME).toMatch(/^geek_[a-f0-9]{40}$/);
    expect(ME).not.toContain(KEY);
    expect(ownerOf(new Headers({ authorization: "Bearer corta" }))).toBeNull();
  });
  it("sin llave o con basura no entra", async () => {
    const go = (h: any, body: string) => action({ request: new Request("https://x/api", { method: "POST", headers: h, body }) } as any);
    expect((await go({}, "{}")).status).toBe(401);
    expect((await go({ authorization: `Bearer ${KEY}` }, "no")).status).toBe(400);
    expect(await (await go({ authorization: `Bearer ${KEY}` }, '{"op":"accounts"}')).json()).toEqual({ accounts: [] });
  });
  it("YouTube: regresa a la app, el pase no sirve en otra Mac y sale público", async () => {
    const back = await youtube(), pass = back.searchParams.get("pase")!;
    expect(back.protocol).toBe("geekstudio:");
    await expect(handlePublish(OTHER, { op: "confirm", network: "youtube", pass })).rejects.toThrow("caducó");
    expect(await handlePublish(ME, { op: "confirm", network: "youtube", pass })).toEqual({ accounts: [{ network: "youtube", id: "UCmio", name: "Mi canal", lost: false }] });
    const out = await handlePublish(ME, { op: "start", id: id(), network: "youtube", account: "UCmio", ...video });
    expect(out).toEqual({ upload: "https://up/1" });
    const sent = calls.find((c) => c.url.includes("resumable"))!;
    expect(JSON.parse(sent.init.body).status.privacyStatus).toBe("public");
    expect(sent.init.headers["x-upload-content-length"]).toBe("1000");
    // Otra Mac no puede cerrar ni ver lo mío
    await expect(handlePublish(OTHER, { op: "finish", id: id(), videoId: "abcdefghijk" })).rejects.toThrow("No encuentro");
    expect(await handlePublish(ME, { op: "finish", id: id(), videoId: "abcdefghijk", privacy: "public" })).toMatchObject({ post: { state: "published", url: "https://youtu.be/abcdefghijk" } });
  });
  it("nadie publica en un canal ajeno", async () => {
    const pass = (await youtube()).searchParams.get("pase")!;
    await handlePublish(ME, { op: "confirm", network: "youtube", pass });
    await expect(handlePublish(OTHER, { op: "start", id: id(), network: "youtube", account: "UCmio", ...video })).rejects.toThrow("ya no está conectado");
    expect(calls.some((c) => c.url.includes("resumable"))).toBe(false);
  });
  it("Facebook: sube la copia, publica una sola vez y da la liga", async () => {
    await expect(handlePublish(ME, { op: "confirm", network: "facebook", pass: "malo" })).rejects.toThrow("caducó");
    expect(await handlePublish(ME, { op: "confirm", network: "facebook", pass: "bueno" })).toEqual({ accounts: [{ network: "facebook", id: "111", name: "Mi Página", lost: false }] });
    expect(await handlePublish(ME, { op: "start", id: id(), network: "facebook", account: "111", ...video })).toEqual({ upload: `https://s3/put/${id()}` });
    t.size = 0;
    await expect(handlePublish(ME, { op: "finish", id: id(), ...video })).rejects.toThrow("no terminó de subir");
    t.size = 5;
    await Promise.all([handlePublish(ME, { op: "finish", id: id(), ...video }), handlePublish(ME, { op: "finish", id: id(), ...video })]);
    await vi.waitFor(async () => expect(await handlePublish(ME, { op: "post", id: id() })).toMatchObject({ post: { state: "published", url: "https://www.facebook.com/watch/?v=9" } }));
    expect(calls.filter((c) => c.url.includes("/111/videos"))).toHaveLength(1);
    // El permiso de la Página se guarda cifrado
    expect(Buffer.from([...t.db.yiviChannel.rows.values()][0].tokenEnc).toString()).not.toContain("tok_pagina");
  });
  it("frena a quien publica de más y no repite un video", async () => {
    await handlePublish(ME, { op: "confirm", network: "facebook", pass: "bueno" });
    for (let i = 0; i < PER_MAC; i++) await handlePublish(ME, { op: "start", id: id(i), network: "facebook", account: "111", ...video });
    await expect(handlePublish(ME, { op: "start", id: id(0), network: "facebook", account: "111", ...video })).rejects.toThrow("ya se está publicando");
    await expect(handlePublish(ME, { op: "start", id: id(99), network: "facebook", account: "111", ...video })).rejects.toThrow("Intenta mañana");
    // Lo que falló no cuenta
    await handlePublish(ME, { op: "finish", id: id(1), failed: true });
    await handlePublish(ME, { op: "start", id: id(99), network: "facebook", account: "111", ...video });
  });
});

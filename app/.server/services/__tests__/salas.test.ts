import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { clearSalasSettingsCache, salasCallsEnabled, salasIdentity, salasRecorder, salasRoom, salasSettings, salasSfuRoom, salasTicket } from "../salas.server";

const cfg = { base: "https://salas.test", tenant: "fixtergeek", key: "llave" };

function fakeSalas(answers: Record<string, { status?: number; json: unknown }>) {
  const calls: { method: string; url: string; auth: string | null; body?: unknown }[] = [];
  vi.stubGlobal("fetch", vi.fn(async (url: string, init?: RequestInit) => {
    const method = init?.method ?? "GET";
    const path = new URL(url).pathname;
    calls.push({ method, url, auth: new Headers(init?.headers).get("authorization"), body: init?.body ? JSON.parse(String(init.body)) : undefined });
    const a = answers[`${method} ${path}`];
    return new Response(JSON.stringify(a?.json ?? { error: "no" }), { status: a ? a.status ?? 200 : 404 });
  }));
  return calls;
}

beforeEach(() => clearSalasSettingsCache());
afterEach(() => {
  vi.unstubAllGlobals();
  vi.unstubAllEnvs();
});

describe("switch", () => {
  it("pide CLUB_CALLS=salas Y la llave", () => {
    expect(salasCallsEnabled({})).toBe(false);
    expect(salasCallsEnabled({ CLUB_CALLS: "salas" })).toBe(false);
    expect(salasCallsEnabled({ CLUB_CALLS: "box", SALAS_KEY: "k" })).toBe(false);
    expect(salasCallsEnabled({ CLUB_CALLS: "salas", SALAS_KEY: "k" })).toBe(true);
  });
  it("identidad estable por correo y sala del SFU con el tenant", () => {
    expect(salasIdentity("Bliss@Example.com ")).toBe(salasIdentity("bliss@example.com"));
    expect(salasIdentity("a@x.com")).not.toBe(salasIdentity("b@x.com"));
    expect(salasSfuRoom("fx-club-de-agentes-20261213", {})).toBe("fixtergeek--fx-club-de-agentes-20261213");
  });
});

describe("API", () => {
  const room = "fx-club-de-agentes-20261213";
  const base = `/api/rooms/fixtergeek/${room}`;

  it("ticket: Bearer del tenant y devuelve la URL de la sala", async () => {
    const calls = fakeSalas({ [`POST ${base}/tickets`]: { json: { ticket: "t1", role: "viewer", expiresAt: 1, url: `https://salas.test/r/fixtergeek/${room}?t=t1` } } });
    const t = await salasTicket(room, { identity: "u-1", name: "Ana", role: "viewer" }, cfg);
    expect(t?.url).toBe(`https://salas.test/r/fixtergeek/${room}?t=t1`);
    expect(calls[0]).toMatchObject({ method: "POST", auth: "Bearer llave", body: { identity: "u-1", name: "Ana", role: "viewer" } });
  });

  it("ticket: null si salas falla", async () => {
    fakeSalas({});
    expect(await salasTicket(room, { identity: "u-1", name: "Ana", role: "viewer" }, cfg)).toBeNull();
  });

  it("ajustes: no repite lo mismo dentro de 10 min, sí si cambia", async () => {
    const calls = fakeSalas({ [`POST ${base}/settings`]: { json: { ok: true } } });
    expect(await salasSettings(room, { title: "Club", mode: "webinar", skin: null }, cfg, 0)).toBe(true);
    expect(await salasSettings(room, { title: "Club", mode: "webinar" }, cfg, 1000)).toBe(true);
    expect(calls).toHaveLength(1);
    expect(calls[0].body).toEqual({ title: "Club", mode: "webinar" });
    await salasSettings(room, { title: "Otro", mode: "webinar" }, cfg, 2000);
    expect(calls).toHaveLength(2);
  });

  it("foto de la sala y pase de grabador", async () => {
    fakeSalas({
      [`GET ${base}`]: { json: { people: [{ identity: "a", canPublish: true }, { identity: "b", canPublish: false }] } },
      [`POST ${base}/recorder`]: { json: { ws: "wss://sfu", token: "jwt", room: `fixtergeek--${room}` } },
    });
    expect((await salasRoom(room, cfg))?.people).toHaveLength(2);
    expect(await salasRecorder(room, cfg)).toEqual({ ws: "wss://sfu", token: "jwt", room: `fixtergeek--${room}` });
  });
});

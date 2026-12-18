import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("~/.server/db", () => ({ db: {} }));
vi.mock("~/.server/services/club-call-box.server", () => ({ boxPost: vi.fn() }));
vi.mock("~/.server/services/club-live.server", () => ({ signLiveEnvelope: vi.fn((c: { room: string }, secret: string) => `env:${c.room}:${secret}`) }));

import { boxPost } from "~/.server/services/club-call-box.server";
import { signLiveEnvelope } from "~/.server/services/club-live.server";
import { candidatesFor, parseLegacyTransmitters, startOnTransmitter, stopOnTransmitter, txFits, type Transmitter } from "../live-transmitters.server";

const A: Transmitter = { url: "https://tx-a.test", token: "ta", secret: "sa" };
const B: Transmitter = { url: "https://tx-b.test", token: "tb", secret: "sb" };
const T: Transmitter = { url: "https://tx-t.test", token: "tt", secret: "st", trialOnly: true };

/** Transmisores falsos: su estado por URL y lo que contestan al arrancar. */
function fakeBoxes(states: Record<string, { recording: boolean; room?: string; id?: string; cpus?: number } | null>, startFails: string[] = [], oldBoxes: string[] = []) {
  const calls: { url: string; body?: Record<string, unknown> }[] = [];
  vi.stubGlobal("fetch", vi.fn(async (url: string, init?: RequestInit) => {
    const u = new URL(url);
    const body = init?.body ? JSON.parse(String(init.body)) : undefined;
    calls.push({ url, body });
    const json = (data: unknown, status = 200) => new Response(JSON.stringify(data), { status });
    // Salas de gs: el pase de grabador sale de `/recorder` con la sala del SFU.
    if (u.pathname.endsWith("/recorder")) return json({ ws: "wss://sfu.salas.test", token: "x.y.z", room: "fixtergeek--fx-uno" });
    if (u.pathname === "/rec/state") return states[u.origin] ? json(states[u.origin]) : json({ error: "caída" }, 502);
    if (u.pathname === "/admin/recording/start") {
      if (startFails.includes(u.origin)) return json({ recording: true, room: "fx-otra", id: "x" });
      states[u.origin] = { recording: true, room: body.room, id: "rec1" };
      // Un transmisor nuevo repite el prefijo de subida; uno viejo lo ignora.
      const upload = body.upload && !oldBoxes.includes(u.origin) ? { upload: { prefix: body.upload.prefix, renditions: ["1080p", "480p"] } } : {};
      return json({ ...states[u.origin], ...upload, startedAt: "2026-12-08T20:00:00.000Z" });
    }
    if (u.pathname === "/admin/recording/stop") { states[u.origin] = { recording: false }; return json({ file: "rec1.mp4" }); }
    return json({ ok: true });
  }));
  return calls;
}

beforeEach(() => {
  vi.mocked(boxPost).mockReset();
  vi.mocked(boxPost).mockImplementation(async (path: string) =>
    path === "/admin/recorder/token" ? { ok: true, status: 200, json: { ws: "wss://salas.test", token: "a.b.c" } } : { ok: true, status: 200, json: { ok: true } });
});
afterEach(() => vi.unstubAllGlobals());

describe("parseLegacyTransmitters", () => {
  it("lee la lista y descarta las entradas mal formadas", () => {
    const raw = JSON.stringify([{ url: "https://tx-a.test/", token: "ta", secret: "sa" }, { url: "http://sin-tls.test", token: "x", secret: "y" }, { url: "https://sin-secreto.test", token: "x" }, { ...T }]);
    expect(parseLegacyTransmitters(raw)).toEqual([A, T]);
    expect(parseLegacyTransmitters("no es json")).toEqual([]);
    expect(parseLegacyTransmitters("")).toEqual([]);
  });
});

describe("candidatesFor", () => {
  it("la prueba toma primero el reservado; el pago nunca lo toma", () => {
    expect(candidatesFor([A, T, B], true)).toEqual([T, A, B]);
    expect(candidatesFor([A, T, B], false)).toEqual([A, B]);
  });
});

describe("startOnTransmitter", () => {
  const req = { room: "fx-uno", title: "Clase", urls: ["rtmp://a.rtmp.youtube.com/live2/k"], height: 720 as const, maxMinutes: 10 };

  it("arranca en el primero libre, con el pase de la caja de salas y un sobre firmado con SU secreto", async () => {
    const calls = fakeBoxes({ [A.url]: { recording: true, room: "fx-otra" }, [B.url]: { recording: false } });
    const r = await startOnTransmitter(req, [A, B]);
    expect(r).toEqual({ ok: true, url: B.url, file: "rec1.mp4", startedAt: "2026-12-08T20:00:00.000Z" });
    const start = calls.find((c) => c.url === `${B.url}/admin/recording/start`)!;
    expect(start.body).toMatchObject({ room: "fx-uno", live: true, liveEnvelope: "env:fx-uno:sb", remote: { ws: "wss://salas.test", token: "a.b.c" } });
    expect(vi.mocked(signLiveEnvelope).mock.calls.at(-1)![0]).toMatchObject({ height: 720, maxMinutes: 10 });
    expect(boxPost).toHaveBeenCalledWith("/admin/recorder/remote", { room: "fx-uno", url: B.url }, expect.any(Number), "fx-uno");
  });

  it("con subida: manda el prefijo; sin destinos graba sin sobre ni «En vivo»", async () => {
    const prefix = "fixtergeek/videos/club/c/r/hls";
    const calls = fakeBoxes({ [A.url]: { recording: false, cpus: 4 } });
    expect(await startOnTransmitter({ room: "fx-uno", title: "Clase", urls: [], upload: { prefix } }, [A])).toMatchObject({ ok: true, url: A.url });
    const start = calls.find((c) => c.url.endsWith("/admin/recording/start"))!;
    expect(start.body).toMatchObject({ live: false, upload: { prefix } });
    expect(start.body).not.toHaveProperty("liveEnvelope");
  });

  it("un transmisor viejo que ignora la subida se para, se le borra el MP4 y se intenta el siguiente", async () => {
    const prefix = "fixtergeek/videos/club/c/r/hls";
    const calls = fakeBoxes({ [A.url]: { recording: false }, [B.url]: { recording: false } }, [], [A.url]);
    expect(await startOnTransmitter({ ...req, upload: { prefix } }, [A, B])).toMatchObject({ ok: true, url: B.url });
    expect(calls.some((c) => c.url === `${A.url}/admin/recording/stop`)).toBe(true);
    expect(calls.find((c) => c.url === `${A.url}/admin/recording/delete`)?.body).toEqual({ file: "rec1.mp4" });
  });

  it("pregunta en orden y se detiene en el primero libre: los de desborde no se despiertan", async () => {
    const C: Transmitter = { url: "https://tx-c.test", token: "tc", secret: "sc" };
    const calls = fakeBoxes({ [A.url]: { recording: false }, [B.url]: { recording: false }, [C.url]: { recording: false } });
    expect(await startOnTransmitter(req, [A, B, C])).toMatchObject({ ok: true, url: A.url });
    expect(calls.some((c) => c.url.startsWith(B.url) || c.url.startsWith(C.url))).toBe(false);
  });

  it("si la sala ya la transmite uno, contesta ése y no arranca otro", async () => {
    const calls = fakeBoxes({ [A.url]: { recording: true, room: "fx-uno", id: "ya" }, [B.url]: { recording: false } });
    expect(await startOnTransmitter(req, [A, B])).toMatchObject({ ok: true, url: A.url, file: "ya.mp4" });
    expect(calls.some((c) => c.url.endsWith("/admin/recording/start"))).toBe(false);
  });

  it("una transmisión de pago no toma el reservado para pruebas; una prueba sí", async () => {
    fakeBoxes({ [A.url]: { recording: true, room: "fx-otra" }, [T.url]: { recording: false } });
    expect(await startOnTransmitter(req, [A, T])).toEqual({ ok: false, reason: "none" });
    expect(await startOnTransmitter({ ...req, trial: true }, [A, T])).toMatchObject({ ok: true, url: T.url });
  });

  it("un transmisor que no contesta no cuenta como libre", async () => {
    fakeBoxes({ [A.url]: null });
    expect(await startOnTransmitter(req, [A])).toEqual({ ok: false, reason: "none" });
  });

  it("si otro le gana el transmisor, prueba el siguiente", async () => {
    fakeBoxes({ [A.url]: { recording: false }, [B.url]: { recording: false } }, [A.url]);
    expect(await startOnTransmitter(req, [A, B])).toMatchObject({ ok: true, url: B.url });
  });

  // Vivo del club del 10-dic: 1080p a YouTube + Facebook en un transmisor de 3 vCPU se trabó.
  it("1080p al aire no va a un transmisor chico (ni a uno que no dice sus núcleos): contesta `capacity` sin arrancar", async () => {
    const calls = fakeBoxes({ [A.url]: { recording: false, cpus: 3 }, [B.url]: { recording: false } });
    const big = { room: "fx-uno", title: "Club", urls: ["rtmp://a.rtmp.youtube.com/live2/k", "rtmps://live-api-s.facebook.com:443/rtmp/k"] };
    expect(await startOnTransmitter(big, [A, B])).toMatchObject({ ok: false, reason: "capacity" });
    expect(calls.some((c) => c.url.endsWith("/admin/recording/start"))).toBe(false);
  });

  it("1080p al aire sí va a uno de 8 vCPU; con `allowSmall` toma el chico; 720p cabe en cualquiera", async () => {
    const big = { room: "fx-uno", title: "Club", urls: ["rtmp://a.rtmp.youtube.com/live2/k"] };
    fakeBoxes({ [A.url]: { recording: false, cpus: 3 }, [B.url]: { recording: false, cpus: 8 } });
    expect(await startOnTransmitter(big, [A, B])).toMatchObject({ ok: true, url: B.url });
    fakeBoxes({ [A.url]: { recording: false, cpus: 3 } });
    expect(await startOnTransmitter({ ...big, allowSmall: true }, [A])).toMatchObject({ ok: true, url: A.url });
    fakeBoxes({ [A.url]: { recording: false, cpus: 3 } });
    expect(await startOnTransmitter({ ...big, height: 720 }, [A])).toMatchObject({ ok: true, url: A.url });
  });

  it("txFits: sólo grabar 1080p pide 4 vCPU; al aire, 6", () => {
    expect(txFits({ cpus: 4 }, { urls: [] })).toBe(true);
    expect(txFits({ cpus: 4 }, { urls: ["rtmp://x/k"] })).toBe(false);
    expect(txFits({ cpus: 6 }, { urls: ["rtmp://x/k"] })).toBe(true);
    expect(txFits(null, { urls: [] })).toBe(false);
    expect(txFits(null, { urls: ["rtmp://x/k"], height: 720 })).toBe(true);
  });

  it("sin pase de la caja de salas no arranca nada", async () => {
    vi.mocked(boxPost).mockResolvedValue({ ok: false, status: 404, json: {} });
    const calls = fakeBoxes({ [A.url]: { recording: false } });
    expect(await startOnTransmitter(req, [A])).toEqual({ ok: false, reason: "pass" });
    expect(calls.some((c) => c.url.endsWith("/admin/recording/start"))).toBe(false);
  });
});

describe("stopOnTransmitter", () => {
  it("detiene, borra el MP4 y le avisa a la caja de salas", async () => {
    const calls = fakeBoxes({ [A.url]: { recording: true, room: "fx-uno", id: "rec1" } });
    expect(await stopOnTransmitter(A.url, "fx-uno", "rec1.mp4", [A])).toEqual({ ok: true });
    expect(calls.map((c) => new URL(c.url).pathname)).toEqual(["/rec/state", "/admin/recording/stop", "/admin/recording/delete"]);
    expect(boxPost).toHaveBeenCalledWith("/admin/recorder/remote", { room: "fx-uno", url: null }, expect.any(Number), "fx-uno");
  });

  it("si ya había parado solo, sólo limpia; y no toca la grabación de otra sala", async () => {
    const calls = fakeBoxes({ [A.url]: { recording: true, room: "fx-otra" } });
    expect(await stopOnTransmitter(A.url, "fx-uno", "viejo.mp4", [A])).toEqual({ ok: true });
    expect(calls.map((c) => new URL(c.url).pathname)).toEqual(["/rec/state", "/admin/recording/delete"]);
  });
});

describe("modo salas (CLUB_CALLS=salas)", () => {
  const req = { room: "fx-uno", title: "Clase", urls: ["rtmp://a.rtmp.youtube.com/live2/k"], height: 720 as const };
  beforeEach(() => {
    vi.stubEnv("CLUB_CALLS", "salas");
    vi.stubEnv("SALAS_KEY", "llave-de-prueba");
    vi.stubEnv("SALAS_BASE", "https://salas.test");
  });
  afterEach(() => vi.unstubAllEnvs());

  it("arranca con el pase de salas, en la sala del SFU y sin avisarle a ninguna caja de salas", async () => {
    const calls = fakeBoxes({ [A.url]: { recording: false } });
    expect(await startOnTransmitter(req, [A])).toMatchObject({ ok: true, url: A.url });
    const pass = calls.find((c) => c.url.endsWith("/recorder"))!;
    expect(pass.url).toBe("https://salas.test/api/rooms/fixtergeek/fx-uno/recorder");
    const start = calls.find((c) => c.url === `${A.url}/admin/recording/start`)!;
    expect(start.body).toMatchObject({ room: "fixtergeek--fx-uno", liveEnvelope: "env:fixtergeek--fx-uno:sa", remote: { ws: "wss://sfu.salas.test", token: "x.y.z" } });
    expect(boxPost).not.toHaveBeenCalled();
  });

  it("reconoce que ya transmite la sala del SFU y no arranca otro", async () => {
    const calls = fakeBoxes({ [A.url]: { recording: true, room: "fixtergeek--fx-uno", id: "ya" } });
    expect(await startOnTransmitter(req, [A])).toMatchObject({ ok: true, url: A.url, file: "ya.mp4" });
    expect(calls.some((c) => c.url.endsWith("/recorder") || c.url.endsWith("/admin/recording/start"))).toBe(false);
  });

  it("detiene la sala del SFU sin tocar `/admin/recorder/remote`", async () => {
    const calls = fakeBoxes({ [A.url]: { recording: true, room: "fixtergeek--fx-uno", id: "rec1" } });
    expect(await stopOnTransmitter(A.url, "fx-uno", null, [A])).toEqual({ ok: true });
    expect(calls.map((c) => new URL(c.url).pathname)).toEqual(["/rec/state", "/admin/recording/stop", "/admin/recording/delete"]);
    expect(boxPost).not.toHaveBeenCalled();
  });
});

describe("transmisor que se está despertando (17-dic-2026)", () => {
  it("si el arranque contesta 502 mientras despierta, espera a /health y reintenta", async () => {
    let starts = 0;
    vi.stubGlobal("fetch", vi.fn(async (url: string, init?: RequestInit) => {
      const u = new URL(url);
      const json = (data: unknown, status = 200) => new Response(JSON.stringify(data), { status });
      if (u.pathname === "/rec/state") return json({ recording: false, cpus: 8 });
      if (u.pathname === "/health") return new Response("ok");
      if (u.pathname === "/admin/recording/start") {
        starts++;
        if (starts === 1) return json({ error: "upstream unreachable" }, 502);
        const body = JSON.parse(String(init?.body));
        return json({ recording: true, room: body.room, id: "rec1", startedAt: "2026-12-17T20:00:00.000Z" });
      }
      return json({ ok: true });
    }));
    const r = await startOnTransmitter({ room: "fx-uno", title: "t", urls: [] }, [A]);
    expect(r.ok).toBe(true);
    expect(starts).toBe(2);
  });
});

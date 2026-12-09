import { describe, expect, it, vi } from "vitest";

vi.mock("~/.server/db", () => ({ db: {} }));
vi.mock("~/.server/services/club-call-box.server", () => ({ boxPost: vi.fn() }));
vi.mock("~/.server/services/club-live.server", () => ({ signLiveEnvelope: vi.fn() }));

import { boxUrlOf, CLONE_ENV, parseEnv } from "../call-boxes.server";
import { fits } from "../call-room-boxes.server";
import { freePaid, reapable } from "../live-transmitters.server";

describe("clonar el env de una caja", () => {
  const env = [
    "LK_API_KEY=fxcall",
    "LK_API_SECRET=secreto-de-la-fuente",
    "ADMIN_TOKEN=x",
    "EVENT_TICKET_SECRET=y",
    "BOX_OWNER_KEY=z",
    "BOX_PLAN=evento",
    "BOX_MAX_PARTICIPANTS=100",
    "BOX_ROOM_PREFIX=fx-",
    "HLS_BUCKET=videos",
    "HLS_SECRET_ACCESS_KEY=k",
    "RTMP_TARGETS=rtmp://a.rtmp.youtube.com/live2/llave-del-club",
    "PUBLIC_WS_URL=wss://llamadas.fixtergeek.com",
    "TURN_DOMAIN=llamadas.fixtergeek.com",
    "NODE_PORT=40001",
    "EASYBITS_SANDBOX_ID=sb_x",
    "TURN_SERVE=1",
    "TURN_CERT_B64=pem",
    "TURN_KEY_B64=pem",
  ].join("\n");

  it("se queda con el plan y las llaves de subida, nunca con RTMP, dominio, TURN ni secretos de la fuente", () => {
    const out = parseEnv(env);
    expect(out).toEqual({ LK_API_KEY: "fxcall", BOX_PLAN: "evento", BOX_MAX_PARTICIPANTS: "100", BOX_ROOM_PREFIX: "fx-", HLS_BUCKET: "videos", HLS_SECRET_ACCESS_KEY: "k" });
    for (const k of ["RTMP_TARGETS", "PUBLIC_WS_URL", "TURN_DOMAIN", "LK_API_SECRET", "ADMIN_TOKEN", "EVENT_TICKET_SECRET", "BOX_OWNER_KEY", "NODE_PORT", "TURN_SERVE", "TURN_CERT_B64", "TURN_KEY_B64", "LK_TCP_PORT"]) expect(CLONE_ENV.test(k)).toBe(false);
  });

  it("URL pública del 8088", () => {
    expect(boxUrlOf("sb_de4ee500-aa31")).toBe("https://sb-de4ee500-aa31-8088.sandboxes.easybits.cloud");
  });
});

describe("¿cabe una sala nueva en la caja?", () => {
  const limits = { maxParticipants: 100, maxRooms: 5 };
  it("cabe con lugar de sobra", () => {
    expect(fits({ limits, usage: { participants: 20, rooms: [{ room: "a", participants: 20 }] } }, [], 30)).toBe(true);
  });
  it("un Taller lleno (100) no cabe junto a la llamada del club", () => {
    expect(fits({ limits, usage: { participants: 25, rooms: [{ room: "club", participants: 25 }] } }, [], 100)).toBe(false);
  });
  it("lo apartado por salas recién asignadas cuenta aunque la gente no haya llegado", () => {
    // El taller apartó 100 y van 10: quedan 90 por llegar.
    expect(fits({ limits, usage: { participants: 10, rooms: [{ room: "taller", participants: 10 }] } }, [{ room: "taller", need: 100 }], 30)).toBe(false);
  });
  it("tope de salas", () => {
    const rooms = ["a", "b", "c", "d", "e"].map((room) => ({ room, participants: 1 }));
    expect(fits({ limits, usage: { participants: 5, rooms } }, [], 1)).toBe(false);
  });
  it("sin límites, todo cabe", () => {
    expect(fits({ limits: { maxParticipants: null, maxRooms: null }, usage: { participants: 999, rooms: [] } }, [], 500)).toBe(true);
  });
});

describe("transmisores bajo demanda", () => {
  const busy = new Set(["https://tx1"]);
  it("cuenta los de pago libres (sin los reservados a pruebas ni los ocupados)", () => {
    expect(freePaid([{ url: "https://tx1" }, { url: "https://tx2" }, { url: "https://tx3", trialOnly: true }], busy)).toBe(1);
  });

  const day = 24 * 60 * 60_000;
  const now = Date.UTC(2026, 11, 10);
  const row = (id: string, o: Partial<{ auto: boolean; trialOnly: boolean; idleDays: number }> = {}) => ({
    id, url: `https://${id}`, auto: o.auto ?? true, trialOnly: o.trialOnly ?? false, enabled: true,
    createdAt: new Date(now - 30 * day), lastUsed: new Date(now - (o.idleDays ?? 2) * day),
  });

  it("tira los automáticos sin uso en 24 h pero deja uno libre", () => {
    const out = reapable([row("tx1", { auto: false }), row("a1"), row("a2")], new Set(), now);
    expect(out.length).toBe(2); // queda tx1 libre
    expect(reapable([row("a1"), row("a2")], new Set(), now)).toHaveLength(1); // queda uno
  });
  it("no tira uno ocupado, uno usado hoy, ni uno de los de siempre", () => {
    expect(reapable([row("tx1", { auto: false }), row("a1", { idleDays: 0.5 })], new Set(), now)).toEqual([]);
    expect(reapable([row("tx1", { auto: false }), row("a1")], new Set(["https://a1"]), now)).toEqual([]);
  });
});

import { describe, expect, it, vi } from "vitest";

vi.mock("~/.server/db", () => ({ db: {} }));

import {
  BASE_ENV_KEY,
  GOLDEN_BOX,
  resolveBaseEnv,
  SOURCE,
  type CachedBaseEnv,
} from "../call-boxes.server";

const goodEnv = { LK_API_KEY: "fxcall", HLS_BUCKET: "videos", BOX_PLAN: "evento" };
const legacyEnv = { LK_API_KEY: "fxcall", HLS_BUCKET: "videos", BOX_PLAN: "viejo" };

function deps(opts: {
  boxes?: string[];
  envs?: Record<string, Record<string, string> | Error>;
  cached?: CachedBaseEnv | null;
  listFails?: boolean;
}) {
  const saved: CachedBaseEnv[] = [];
  const read: string[] = [];
  return {
    saved,
    read,
    d: {
      listBoxes: async () => {
        if (opts.listFails) throw new Error("router caído");
        return (opts.boxes ?? []).map((name, i) => ({ sandboxId: `sb_${i}`, name, status: "suspended" }));
      },
      readEnv: async (box: { name?: string }) => {
        read.push(box.name!);
        const e = opts.envs?.[box.name!] ?? {};
        if (e instanceof Error) throw e;
        return e;
      },
      loadCached: async () => opts.cached ?? null,
      saveCached: async (c: CachedBaseEnv) => {
        saved.push(c);
      },
      now: () => new Date("2026-12-17T20:30:00Z"),
    },
  };
}

describe("la golden box es la fuente del env", () => {
  it("los dos tipos prefieren call-golden", () => {
    expect(SOURCE.tx[0]).toBe(GOLDEN_BOX);
    expect(SOURCE.rooms[0]).toBe(GOLDEN_BOX);
    expect(GOLDEN_BOX).toBe("call-golden");
    expect(BASE_ENV_KEY).toBe("boxes.baseEnv");
  });

  it("con la golden viva, nace de ella sin aviso y guarda el env en la bóveda", async () => {
    const t = deps({ boxes: ["call-espera-prueba", "call-golden"], envs: { "call-golden": goodEnv, "call-espera-prueba": legacyEnv } });
    const r = await resolveBaseEnv("tx", t.d);
    expect(r).toEqual({ ok: true, env: goodEnv, from: "call-golden" });
    expect(t.read).toEqual(["call-golden"]);
    expect(t.saved).toEqual([{ env: goodEnv, from: "call-golden", at: "2026-12-17T20:30:00.000Z" }]);
  });

  it("no reescribe la bóveda si el env no cambió", async () => {
    const t = deps({ boxes: ["call-golden"], envs: { "call-golden": goodEnv }, cached: { env: goodEnv, from: "call-golden", at: "x" } });
    expect((await resolveBaseEnv("rooms", t.d)).ok).toBe(true);
    expect(t.saved).toEqual([]);
  });

  it("sin golden cae a la fuente vieja y deja aviso claro", async () => {
    const t = deps({ boxes: ["call-espera-prueba"], envs: { "call-espera-prueba": legacyEnv } });
    const r = await resolveBaseEnv("tx", t.d);
    expect(r.ok && r.from).toBe("call-espera-prueba");
    expect(r.ok && r.warning).toMatch(/call-golden falló \(no existe call-golden\); nació de call-espera-prueba/);
  });

  it("si la golden no da env válido, también cae a la vieja", async () => {
    const t = deps({ boxes: ["call-golden", "call-espera-prueba"], envs: { "call-golden": { LK_API_KEY: "x" }, "call-espera-prueba": legacyEnv } });
    const r = await resolveBaseEnv("rooms", t.d);
    expect(r.ok && r.from).toBe("call-espera-prueba");
    expect(r.ok && r.warning).toMatch(/no pude leer el env de call-golden/);
  });

  it("tx prueba call-tx-1 al final si tampoco está call-espera-prueba", async () => {
    const t = deps({ boxes: ["call-tx-1"], envs: { "call-tx-1": legacyEnv } });
    const r = await resolveBaseEnv("tx", t.d);
    expect(r.ok && r.from).toBe("call-tx-1");
  });

  it("si ninguna caja contesta, nace del env de la bóveda con aviso", async () => {
    const cached = { env: goodEnv, from: "call-golden", at: "2026-12-17T20:00:00.000Z" };
    const t = deps({ boxes: ["call-golden"], envs: { "call-golden": new Error("timeout") }, cached });
    const r = await resolveBaseEnv("tx", t.d);
    expect(r.ok && r.env).toEqual(goodEnv);
    expect(r.ok && r.warning).toMatch(/call-golden no contestó \(timeout\).*bóveda/);
    expect(t.saved).toEqual([]);
  });

  it("si el router ni lista, la bóveda alcanza", async () => {
    const t = deps({ listFails: true, cached: { env: goodEnv, from: "call-golden", at: "x" } });
    const r = await resolveBaseEnv("rooms", t.d);
    expect(r.ok && r.env).toEqual(goodEnv);
  });

  it("sin cajas y sin bóveda, error que dice todo lo que se intentó", async () => {
    const t = deps({ boxes: [] });
    const r = await resolveBaseEnv("tx", t.d);
    expect(r.ok).toBe(false);
    if (!r.ok) {
      expect(r.error).toContain("no existe call-golden");
      expect(r.error).toContain("no existe call-espera-prueba");
      expect(r.error).toContain("boxes.baseEnv");
    }
  });
});

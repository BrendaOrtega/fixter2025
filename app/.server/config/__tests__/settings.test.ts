import { beforeEach, describe, expect, it, vi } from "vitest";

const rows = new Map<string, { key: string; value: unknown; updatedBy?: string }>();
vi.mock("~/.server/db", () => ({
  db: {
    appSetting: {
      findUnique: vi.fn(async ({ where }: { where: { key: string } }) => rows.get(where.key) ?? null),
      findMany: vi.fn(async () => [...rows.values()]),
      create: vi.fn(async ({ data }: { data: { key: string; value: unknown } }) => (rows.set(data.key, data), data)),
      upsert: vi.fn(async ({ where, create, update }: { where: { key: string }; create: { key: string; value: unknown }; update: object }) => {
        rows.set(where.key, rows.has(where.key) ? { ...rows.get(where.key)!, ...update } : create);
      }),
    },
  },
}));

import { clearSettingsCache, getSetting, setSetting } from "../settings.server";

beforeEach(() => {
  rows.clear();
  clearSettingsCache();
  delete process.env.LIVE_TX_UPLOAD;
});

describe("ajustes en la DB", () => {
  it("sin fila ni env: el valor por defecto", async () => {
    expect(await getSetting("live.selfUpload")).toBe(false);
  });

  it("migración: adopta la env vieja una vez y la guarda", async () => {
    process.env.LIVE_TX_UPLOAD = "1";
    expect(await getSetting("live.selfUpload")).toBe(true);
    expect(rows.get("live.selfUpload")).toMatchObject({ value: true, updatedBy: "migración env" });
  });

  it("la fila manda sobre la env", async () => {
    process.env.LIVE_TX_UPLOAD = "1";
    rows.set("live.selfUpload", { key: "live.selfUpload", value: false });
    expect(await getSetting("live.selfUpload")).toBe(false);
  });

  it("un valor guardado inválido no truena: usa el de por defecto", async () => {
    rows.set("live.selfUpload", { key: "live.selfUpload", value: "sí" });
    expect(await getSetting("live.selfUpload")).toBe(false);
  });

  it("escribir valida con el esquema, guarda quién y limpia la caché", async () => {
    expect(await getSetting("live.selfUpload")).toBe(false);
    expect(await setSetting("live.selfUpload", "sí", "a@b.c")).toMatchObject({ ok: false });
    expect(await setSetting("live.selfUpload", true, "a@b.c")).toEqual({ ok: true });
    expect(rows.get("live.selfUpload")).toMatchObject({ value: true, updatedBy: "a@b.c" });
    expect(await getSetting("live.selfUpload")).toBe(true);
  });
});

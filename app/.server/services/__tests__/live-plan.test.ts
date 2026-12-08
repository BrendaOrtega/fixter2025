import { describe, expect, it, vi } from "vitest";

vi.mock("~/.server/db", () => ({ db: {} }));

import { inkOn, isLiveActive, isRoomFull, isSpeakerKey, logoProblem, seatsOf, skinFromAccent, speakerKey } from "~/.server/services/live-plan.server";
import { isLivePlanId, livePlans } from "~/lib/live-plans";
import { isLiveSlug } from "~/lib/live-slug";

const day = 24 * 60 * 60 * 1000;
const now = new Date("2026-12-08T12:00:00Z");

describe("isLiveActive", () => {
  it("abre con plan pagado y fecha vigente", () => {
    expect(isLiveActive({ livePlan: "taller", liveStatus: "active", livePeriodEnd: new Date(now.getTime() + day) }, now)).toBe(true);
  });
  it("conserva la sala mientras Stripe reintenta el cobro", () => {
    expect(isLiveActive({ livePlan: "evento", liveStatus: "past_due", livePeriodEnd: null }, now)).toBe(true);
  });
  it("cierra si se canceló, si venció o si no hay plan", () => {
    expect(isLiveActive({ livePlan: "taller", liveStatus: "canceled", livePeriodEnd: null }, now)).toBe(false);
    expect(isLiveActive({ livePlan: "taller", liveStatus: "active", livePeriodEnd: new Date(now.getTime() - day) }, now)).toBe(false);
    expect(isLiveActive({ livePlan: null, liveStatus: "active", livePeriodEnd: null }, now)).toBe(false);
    expect(isLiveActive(null, now)).toBe(false);
  });
});

describe("marca de la sala", () => {
  it("arma el skin con tinta legible sobre el color", () => {
    expect(skinFromAccent("#7c3aed")).toEqual({ preset: "fixter", colors: { accent: "#7C3AED", accentInk: "#FFFFFF" } });
    expect(inkOn("#85DDCB")).toBe("#0E1317");
  });
  it("rechaza lo que no es un hex de 6 dígitos", () => {
    expect(skinFromAccent("red")).toBeNull();
    expect(skinFromAccent("#fff")).toBeNull();
    expect(skinFromAccent("url(x)")).toBeNull();
  });
});

describe("logo y cupo", () => {
  it("cambiar el color conserva el logo ya subido", () => {
    const current = { preset: "fixter", colors: { accent: "#000000", accentInk: "#FFFFFF" }, logoUrl: "https://www.fixtergeek.com/en-vivo/logo/vivo-ana?v=1" };
    expect(skinFromAccent("#7c3aed", current)?.logoUrl).toBe(current.logoUrl);
    expect(skinFromAccent("#7c3aed", null)).not.toHaveProperty("logoUrl");
  });
  it("rechaza un logo que no es imagen, que pesa de más o que es enorme", () => {
    expect(logoProblem(null, 10_000)).toMatch(/PNG o JPG/);
    expect(logoProblem({ width: 400, height: 200 }, 2_000_000)).toMatch(/1 MB/);
    expect(logoProblem({ width: 5000, height: 200 }, 10_000)).toMatch(/máximo/);
    expect(logoProblem({ width: 400, height: 200 }, 10_000)).toBeNull();
  });
  it("llena la sala al llegar al cupo del plan y deja pasar si la caja no contestó", () => {
    expect([seatsOf("taller"), seatsOf("evento")]).toEqual([30, 100]);
    expect(isRoomFull(29, "taller")).toBe(false);
    expect(isRoomFull(30, "taller")).toBe(true);
    expect(isRoomFull(30, "evento")).toBe(false);
    expect(isRoomFull(null, "taller")).toBe(false);
  });
});

describe("liga de ponente", () => {
  const key = Buffer.from("llave-de-prueba");
  it("sólo abre con la llave de ESA sala", () => {
    const k = speakerKey("vivo-ana", key);
    expect(isSpeakerKey("vivo-ana", k, key)).toBe(true);
    expect(isSpeakerKey("vivo-luis", k, key)).toBe(false);
    expect(isSpeakerKey("vivo-ana", null, key)).toBe(false);
    expect(isSpeakerKey("vivo-ana", "x", key)).toBe(false);
  });
});

describe("planes", () => {
  it("son los dos que transmiten a YouTube, con el precio de las cajas", () => {
    expect(livePlans.map((p) => [p.id, p.priceMxn])).toEqual([["taller", 449], ["evento", 990]]);
    expect(isLivePlanId("asesoria")).toBe(false);
  });
  it("los espacios se reconocen por el prefijo del slug", () => {
    expect(isLiveSlug("vivo-ana")).toBe(true);
    expect(isLiveSlug("club-de-agentes")).toBe(false);
  });
});

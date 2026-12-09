import { describe, expect, it, vi } from "vitest";

vi.mock("~/.server/db", () => ({ db: {} }));

import { hasLivePlan, inkOn, isLiveActive, passState, passWindow, doorRole, isSpeakerKey, logoProblem, seatsOf, skinFromAccent, speakerKey } from "~/.server/services/live-plan.server";
import { isKnownLivePlanId, isLivePlanId, livePlans } from "~/lib/live-plans";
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
    expect(seatsOf("basico")).toEqual({ speakers: 10, viewers: 30 });
    expect(seatsOf("pase")).toEqual({ speakers: 4, viewers: 0 });
    expect(seatsOf("solo")).toEqual({ speakers: 6, viewers: 0 });
    // Un plan desconocido recibe los cupos más chicos.
    expect(seatsOf("otro")).toEqual(seatsOf("pase"));
    // Plan sin espectadores: sin invitación no se entra, conteste o no la caja.
    expect(doorRole({ speakers: 1, viewers: 0 }, "solo", false)).toBeNull();
    expect(doorRole(null, "solo", false)).toBeNull();
    expect(doorRole({ speakers: 5, viewers: 0 }, "solo", true)).toBe("speaker");
    expect(doorRole({ speakers: 6, viewers: 0 }, "solo", true)).toBeNull();
    // Participantes y espectadores se cuentan aparte.
    expect(doorRole({ speakers: 9, viewers: 30 }, "basico", true)).toBe("speaker");
    expect(doorRole({ speakers: 10, viewers: 0 }, "basico", false)).toBe("viewer");
    expect(doorRole({ speakers: 0, viewers: 30 }, "basico", false)).toBeNull();
    // Ponente sin lugar entre los participantes: pasa como espectador mientras quepa.
    expect(doorRole({ speakers: 10, viewers: 29 }, "basico", true)).toBe("viewer");
    expect(doorRole({ speakers: 10, viewers: 30 }, "basico", true)).toBeNull();
    expect(doorRole(null, "basico", false)).toBe("viewer");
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
  it("se venden cuatro: una transmisión suelta y tres mensuales", () => {
    expect(livePlans.map((p) => [p.id, p.priceMxn, p.billing, p.height, p.speakers, p.viewers])).toEqual([
      ["pase", 49, "once", 1080, 4, 0],
      ["solo", 99, "month", 720, 6, 0],
      ["basico", 249, "month", 1080, 10, 30],
      ["taller", 599, "month", 1080, 30, 70],
    ]);
    // Marca propia y grabación en el panel llegan desde Pro.
    expect(livePlans.map((p) => [p.brand, p.keepsRecording])).toEqual([[false, false], [false, false], [true, true], [true, true]]);
    expect(isLivePlanId("asesoria")).toBe(false);
    // Evento no se vende, pero una suscripción que ya lo tenga se sigue reconociendo.
    expect(isLivePlanId("evento")).toBe(false);
    expect(isKnownLivePlanId("evento")).toBe(true);
  });
  it("el pase abre sólo alrededor de la hora que eligió quien lo compró", () => {
    const now = new Date("2026-12-10T18:00:00Z");
    const at = (min: number) => new Date(now.getTime() + min * 60_000);
    const pass = (startsAt: Date | null) => ({
      livePlan: "pase", liveStatus: "active", liveStartsAt: startsAt, livePeriodEnd: startsAt ? passWindow(startsAt).closesAt : null,
    });
    // Pagado y sin hora: no abre, pero tampoco se le cobra otro.
    expect(passState(pass(null), now)).toBe("unscheduled");
    // Sin hora, `livePeriodEnd` es el límite para programar: vigente y vencido.
    const noDate = (endMin: number) => ({ livePlan: "pase", liveStatus: "active", liveStartsAt: null, livePeriodEnd: new Date(now.getTime() + endMin * 60_000) });
    expect(passState(noDate(60), now)).toBe("unscheduled");
    expect(passState(noDate(-1), now)).toBe("expired");
    expect(hasLivePlan(noDate(60), now)).toBe(true);
    expect(hasLivePlan(noDate(-1), now)).toBe(false);
    expect(isLiveActive(noDate(-1), now)).toBe(false);
    expect(isLiveActive(pass(null), now)).toBe(false);
    expect(hasLivePlan(pass(null), now)).toBe(true);
    // Mañana: programado, cerrado.
    expect(passState(pass(at(24 * 60)), now)).toBe("scheduled");
    expect(isLiveActive(pass(at(24 * 60)), now)).toBe(false);
    // Empieza en 30 min: ya abrió para probar.
    expect(passState(pass(at(30)), now)).toBe("open");
    expect(isLiveActive(pass(at(30)), now)).toBe(true);
    // Empezó hace 2 h: sigue abierta. Hace 4 h: ya se usó y puede comprar otro.
    expect(isLiveActive(pass(at(-120)), now)).toBe(true);
    expect(passState(pass(at(-240)), now)).toBe("used");
    expect(hasLivePlan(pass(at(-240)), now)).toBe(false);
    // Una suscripción no es un pase.
    expect(passState({ livePlan: "solo", liveStatus: "active", livePeriodEnd: null }, now)).toBeNull();
  });
  it("los espacios se reconocen por el prefijo del slug", () => {
    expect(isLiveSlug("vivo-ana")).toBe(true);
    expect(isLiveSlug("club-de-agentes")).toBe(false);
  });
});

describe("prueba gratis", () => {
  const trial = (end: number) => ({ livePlan: "prueba", liveStatus: "active", livePeriodEnd: new Date(now.getTime() + end), liveStartsAt: null });

  it("abre su sala mientras no venza y no cuenta como pase ni como plan pagado", async () => {
    const { isTrial } = await import("~/.server/services/live-plan.server");
    expect(isTrial(trial(day))).toBe(true);
    expect(isLiveActive(trial(day), now)).toBe(true);
    expect(isLiveActive(trial(-day), now)).toBe(false);
    expect(passState(trial(day), now)).toBeNull();
    // Quien está en prueba puede comprar: no se le manda al panel «sin cobrar dos veces».
    expect(hasLivePlan(trial(day), now)).toBe(false);
  });

  it("no está a la venta y sale a 720p con 4 participantes", () => {
    expect(isLivePlanId("prueba")).toBe(false);
    expect(isKnownLivePlanId("prueba")).toBe(true);
    expect(livePlans.some((p) => p.id === "prueba")).toBe(false);
    expect(seatsOf("prueba")).toEqual({ speakers: 4, viewers: 0 });
  });

  it("los 10 minutos corren desde el primer arranque y se pueden reanudar mientras queden", async () => {
    const { trialAir } = await import("~/.server/services/live-plan.server");
    const t = now.getTime();
    expect(trialAir(null, t)).toEqual({ state: "ready", minutesLeft: 10 });
    expect(trialAir(new Date(t - 4 * 60_000), t)).toEqual({ state: "running", minutesLeft: 6 });
    expect(trialAir(new Date(t - 9.2 * 60_000), t)).toEqual({ state: "running", minutesLeft: 1 });
    expect(trialAir(new Date(t - 9.8 * 60_000), t).state).toBe("used");
    expect(trialAir(new Date(t - 60 * 60_000), t)).toEqual({ state: "used", minutesLeft: 0 });
  });

  it("Indi trae 4 transmisiones por periodo; un rearranque en menos de 3 horas no gasta otra; Pro no tiene tope", async () => {
    const { airQuota } = await import("~/.server/services/live-plan.server");
    const t = now.getTime();
    const H = 3_600_000;
    const end = new Date(t + 10 * 24 * H); // el periodo empezó hace ~20 días
    expect(airQuota("basico", [], end, t)).toBeNull();
    expect(airQuota("taller", [], end, t)).toBeNull();
    expect(airQuota("solo", [], end, t)).toEqual({ limit: 4, used: 0, left: 4, counts: true });
    expect(airQuota("solo", undefined, null, t)).toEqual({ limit: 4, used: 0, left: 4, counts: true });
    // Una del periodo anterior no cuenta; tres de este sí.
    const dates = [new Date(t - 40 * 24 * H), new Date(t - 15 * 24 * H), new Date(t - 8 * 24 * H), new Date(t - 5 * H)];
    expect(airQuota("solo", dates, end, t)).toEqual({ limit: 4, used: 3, left: 1, counts: true });
    // Se cortó hace una hora: volver a arrancar es la misma transmisión.
    expect(airQuota("solo", [...dates, new Date(t - 1 * H)], end, t)).toEqual({ limit: 4, used: 4, left: 0, counts: false });
    // Cuatro usadas y la última fue ayer: ya no arranca otra.
    expect(airQuota("solo", [...dates, new Date(t - 24 * H)], end, t)).toMatchObject({ left: 0, counts: true });
    // Fin de periodo vencido (no llegó la renovación): cuenta el mes en curso, no se queda trabado.
    const stale = new Date(t - 45 * 24 * H);
    expect(airQuota("solo", [new Date(t - 50 * 24 * H), new Date(t - 2 * 24 * H)], stale, t)).toMatchObject({ used: 1, left: 3 });
  });

  it("almacenamiento: Pro 10 h y Taller 40 h; lleno al llegar al tope", async () => {
    const { storageOf, livePlanById, recordingMinutes } = await import("~/lib/live-plans");
    expect(storageOf(livePlanById("solo"), 500)).toBeNull();
    expect(storageOf(livePlanById("basico"), 9 * 60)).toEqual({ limitHours: 10, usedHours: 9, full: false });
    expect(storageOf(livePlanById("basico"), 10 * 60)?.full).toBe(true);
    expect(storageOf(livePlanById("taller"), 10 * 60)?.full).toBe(false);
    const t = Date.UTC(2026, 11, 8, 12);
    expect(recordingMinutes({ startedAt: new Date(t - 90 * 60_000), endedAt: new Date(t), status: "ready" }, t)).toBe(90);
    expect(recordingMinutes({ startedAt: new Date(t - 30 * 60_000), endedAt: new Date(t - 60 * 60_000), status: "recording" }, t)).toBe(30);
    expect(recordingMinutes({ startedAt: null, endedAt: new Date(t), status: "ready" }, t)).toBe(0);
  });

  it("precios en USD y formato", async () => {
    const { priceIn, formatPrice, livePlanById, isLiveCurrency } = await import("~/lib/live-plans");
    expect(priceIn(livePlanById("basico"), "mxn")).toBe(livePlanById("basico").priceMxn);
    expect(priceIn(livePlanById("basico"), "usd")).toBe(14.99);
    expect(formatPrice(199)).toBe("$199");
    expect(formatPrice(5.99)).toBe("$5.99");
    expect(isLiveCurrency("usd")).toBe(true);
    expect(isLiveCurrency("eur")).toBe(false);
  });

  it("liga pública: la llave sólo abre su grabación", async () => {
    const { recordingShareKey, isRecordingShareKey } = await import("~/.server/services/live-plan.server");
    const key = Buffer.from("k".repeat(32));
    const a = "64b7f0c2a1b2c3d4e5f60718";
    const b = "64b7f0c2a1b2c3d4e5f60719";
    const k = recordingShareKey(a, key);
    expect(isRecordingShareKey(a, k, key)).toBe(true);
    expect(isRecordingShareKey(b, k, key)).toBe(false);
    expect(isRecordingShareKey(a, k.slice(0, -1) + (k.endsWith("A") ? "B" : "A"), key)).toBe(false);
    expect(isRecordingShareKey(a, null, key)).toBe(false);
  });
});

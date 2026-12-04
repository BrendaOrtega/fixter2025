import { describe, expect, it } from "vitest";
import { cdmxDay } from "../club-invites.server";
import { MAX_BEAT_SECONDS, boundSeconds, isNewVisit, isQuiet, summarizeActivity, VISIT_GAP_MS } from "../club-activity.server";

describe("día de CDMX de la actividad", () => {
  it("la noche en CDMX sigue siendo el mismo día aunque en UTC ya sea mañana", () => {
    // Jueves 3-dic-2026, 21:30 CDMX = 03:30Z del viernes 4.
    expect(cdmxDay(new Date("2026-12-04T03:30:00Z"))).toBe("20261203");
  });
  it("cambia de día a la medianoche de CDMX (06:00Z)", () => {
    expect(cdmxDay(new Date("2026-12-04T05:59:59Z"))).toBe("20261203");
    expect(cdmxDay(new Date("2026-12-04T06:00:00Z"))).toBe("20261204");
  });
});

describe("boundSeconds", () => {
  const max = MAX_BEAT_SECONDS.recording_play;
  it("acepta un latido normal", () => {
    expect(boundSeconds(30, max, 30_000)).toBe(30);
    expect(boundSeconds(29.9, max, 30_000)).toBe(29);
  });
  it("basura, cero y negativos valen 0", () => {
    for (const v of [undefined, null, "abc", NaN, Infinity, -5, 0, {}, []]) expect(boundSeconds(v, max, 30_000)).toBe(0);
  });
  it("nunca más que el tope del tipo", () => {
    expect(boundSeconds(99_999, max, null)).toBe(max);
    expect(boundSeconds(99_999, MAX_BEAT_SECONDS.call_join, 10 * 60_000)).toBe(MAX_BEAT_SECONDS.call_join);
  });
  it("nunca más que el tiempo que pasó desde el latido anterior (más 5 s de holgura)", () => {
    expect(boundSeconds(60, max, 10_000)).toBe(15);
    expect(boundSeconds(60, max, 0)).toBe(5);
    // Reloj hacia atrás: no resta.
    expect(boundSeconds(60, max, -4000)).toBe(5);
  });
  it("las visitas no acumulan segundos", () => {
    expect(boundSeconds(30, MAX_BEAT_SECONDS.visit, null)).toBe(0);
  });
});

describe("isNewVisit", () => {
  const t = Date.parse("2026-12-04T18:00:00Z");
  it("la primera siempre cuenta", () => expect(isNewVisit(undefined, t)).toBe(true));
  it("dentro de los 10 minutos no cuenta otra", () => {
    expect(isNewVisit(t, t + VISIT_GAP_MS - 1)).toBe(false);
    expect(isNewVisit(t, t + VISIT_GAP_MS)).toBe(true);
  });
});

describe("summarizeActivity", () => {
  const at = (iso: string) => new Date(iso);
  const groups = [
    { userId: "u1", kind: "visit", refId: "", count: 7, seconds: 0, lastAt: at("2026-12-03T20:00:00Z") },
    { userId: "u1", kind: "recording_play", refId: "r1", count: 2, seconds: 600, lastAt: at("2026-12-02T20:00:00Z") },
    { userId: "u1", kind: "recording_play", refId: "r2", count: 1, seconds: 95, lastAt: at("2026-12-04T01:00:00Z") },
    { userId: "u1", kind: "call_join", refId: "fx-club-20261201", count: 3, seconds: 5400, lastAt: at("2026-12-02T03:00:00Z") },
    { userId: "u1", kind: "call_join", refId: "fx-club-20261203", count: 1, seconds: 1800, lastAt: at("2026-12-04T03:00:00Z") },
    { userId: "u2", kind: "visit", refId: "", count: 1, seconds: 0, lastAt: at("2026-11-01T00:00:00Z") },
    // Segundos sin play (fila rara): suma minutos pero no cuenta como grabación reproducida.
    { userId: "u2", kind: "recording_play", refId: "r1", count: 0, seconds: 40, lastAt: at("2026-11-01T00:05:00Z") },
    { userId: "u3", kind: "otra_cosa", refId: "", count: 9, seconds: 9, lastAt: at("2026-12-04T00:00:00Z") },
  ];
  const out = summarizeActivity(groups);

  it("junta visitas, grabaciones distintas y llamadas distintas por persona", () => {
    expect(out.u1).toEqual({
      visits: 7,
      lastVisit: "2026-12-03T20:00:00.000Z",
      recordings: 2,
      recordingMinutes: 12, // 695 s
      lastPlay: "2026-12-04T01:00:00.000Z",
      calls: 2, // entrar tres veces a la misma sala es una llamada
      callMinutes: 120,
      lastCall: "2026-12-04T03:00:00.000Z",
      lastActivity: "2026-12-04T03:00:00.000Z",
    });
  });
  it("sin play no cuenta la grabación", () => {
    expect(out.u2.recordings).toBe(0);
    expect(out.u2.recordingMinutes).toBe(1);
    expect(out.u2.lastActivity).toBe("2026-11-01T00:05:00.000Z");
  });
  it("ignora tipos desconocidos y a quien no tiene filas", () => {
    expect(out.u3.lastActivity).toBeNull();
    expect(out.u4).toBeUndefined();
    expect(summarizeActivity([])).toEqual({});
  });
});

describe("isQuiet", () => {
  const now = new Date("2026-12-04T18:00:00Z");
  it("sin registro es sin actividad", () => expect(isQuiet(null, now)).toBe(true));
  it("30 días exactos todavía cuenta como activo; más, no", () => {
    expect(isQuiet("2026-11-04T18:00:00.000Z", now)).toBe(false);
    expect(isQuiet("2026-11-04T17:59:59.000Z", now)).toBe(true);
    expect(isQuiet("2026-12-04T17:00:00.000Z", now)).toBe(false);
  });
});

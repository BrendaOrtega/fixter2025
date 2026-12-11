import { describe, expect, it, vi } from "vitest";
vi.mock("~/.server/db", () => ({ db: {} }));
vi.mock("~/.server/services/club-call-box.server", () => ({ boxGet: vi.fn() }));
vi.mock("~/.server/tigrs", () => ({ readClubRecordingText: vi.fn() }));
vi.mock("ai", () => ({ generateObject: vi.fn() }));
vi.mock("@ai-sdk/anthropic", () => ({ anthropic: vi.fn() }));
import { transcriptPendingMessage } from "../club-moments";

// Vivo del 10-dic: 89 min de llamada y una hora de «todavía no está listo» sin saber si avanzaba.
describe("Momentos: qué se dice mientras whisper trabaja", () => {
  const startedAt = new Date("2026-12-11T01:23:00Z"), endedAt = new Date("2026-12-11T02:52:00Z");
  it("con avance de la caja: porcentaje y lo que falta", () => {
    expect(transcriptPendingMessage({ startedAt, endedAt }, { status: "transcribing", progress: 45, etaSec: 1500 })).toBe(
      "La transcripción va en 45 %; faltan ~25 min. Los Momentos se pueden generar en cuanto termine."
    );
  });
  it("sin avance (caja anterior): estima por la duración de la llamada", () => {
    const now = endedAt.getTime() + 20 * 60_000;
    expect(transcriptPendingMessage({ startedAt, endedAt }, { status: "not_found" }, now)).toBe(
      "La transcripción sigue en proceso: una llamada de 89 min tarda ~62 min y lleva 20; faltan ~42 min."
    );
  });
  it("si ya pasó el doble de lo esperado, lo dice como problema", () => {
    const now = endedAt.getTime() + 200 * 60_000;
    expect(transcriptPendingMessage({ startedAt, endedAt }, null, now)).toMatch(/ya debió terminar .* Avísale a soporte/);
  });
  it("falló: lo dice con el motivo", () => {
    expect(transcriptPendingMessage({ startedAt, endedAt }, { status: "failed", error: "whisper exit 1" })).toMatch(/falló en la caja \(whisper exit 1\)/);
  });
});

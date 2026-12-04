import { describe, expect, it, vi } from "vitest";
vi.mock("~/.server/db", () => ({ db: {} }));
import { badgesFor, FOUNDERS_UNTIL, THRESHOLDS } from "../badges.server";

const base: import("../badges.server").MemberStats = {
  posts: 0,
  comments: 0,
  likesReceived: 0,
  joinedAt: null,
  hasActiveMembership: true,
  isStudentGift: false,
  isHost: false,
};
const keys = (s: Partial<typeof base>) =>
  badgesFor({ ...base, ...s }).map((b) => b.key);

describe("badgesFor", () => {
  it("un miembro sin actividad que entró ya en 2027 no tiene insignias", () => {
    expect(keys({ joinedAt: FOUNDERS_UNTIL })).toEqual([]);
    expect(keys({ joinedAt: new Date(FOUNDERS_UNTIL.getTime() + 1) })).toEqual([]);
  });
  it("entrar en 2026 da Fundador, hasta el último minuto del 31-dic en CDMX", () => {
    expect(FOUNDERS_UNTIL.toISOString()).toBe("2027-01-01T06:00:00.000Z");
    expect(keys({ joinedAt: new Date("2026-11-10T20:00:00Z") })).toEqual(["founder"]);
    expect(keys({ joinedAt: new Date("2026-12-15T20:00:00Z") })).toEqual(["founder"]);
    expect(keys({ joinedAt: new Date("2027-01-01T05:59:59Z") })).toEqual(["founder"]);
  });
  it("Fundador dice cuándo entró, ya no «primer mes»", () => {
    const [b] = badgesFor({ ...base, joinedAt: new Date("2026-11-10T20:00:00Z") });
    expect(b.hint).toBe("Entró al club en 2026");
  });
  it("sin membresía vigente no hay Fundador, aunque haya entrado en 2026", () => {
    expect(keys({ joinedAt: new Date("2026-11-10T20:00:00Z"), hasActiveMembership: false })).toEqual([]);
  });
  it("el anfitrión conserva Anfitrión sin membresía", () => {
    expect(keys({ isHost: true, hasActiveMembership: false })).toEqual(["host"]);
  });
  it("el regalo de estudiante da Estudiante", () => {
    expect(keys({ isStudentGift: true })).toEqual(["student"]);
  });
  it("una publicación basta para Primera publicación", () => {
    expect(keys({ posts: 1 })).toEqual(["first-post"]);
  });
  it("Conversador y Ayudador piden su umbral completo", () => {
    expect(keys({ comments: THRESHOLDS.comments - 1, likesReceived: THRESHOLDS.likes - 1 })).toEqual([]);
    expect(keys({ comments: THRESHOLDS.comments, likesReceived: THRESHOLDS.likes })).toEqual([
      "talker",
      "helper",
    ]);
  });
  it("Anfitrión va primero", () => {
    expect(keys({ isHost: true, posts: 3 })[0]).toBe("host");
  });
});

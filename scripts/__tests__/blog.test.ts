import { expect, test } from "vitest";
import { parseWhen } from "../blog.mjs";

const now = new Date("2027-01-02T00:00:00Z");
test("sin zona es hora de México; con zona se respeta", () => {
  expect(parseWhen("2027-01-04 09:45", now).toISOString()).toBe("2027-01-04T15:45:00.000Z");
  expect(parseWhen("2027-07-04T09:45", now).toISOString()).toBe("2027-07-04T15:45:00.000Z");
  expect(parseWhen("2027-01-04T09:45Z", now).toISOString()).toBe("2027-01-04T09:45:00.000Z");
});
test("rechaza lo pasado, lo incompleto y los días que no existen", () => {
  for (const bad of ["2026-12-31 10:00", "2027-02-30 10:00", "2027-01-04", "mañana", undefined]) expect(() => parseWhen(bad as string, now)).toThrow();
});

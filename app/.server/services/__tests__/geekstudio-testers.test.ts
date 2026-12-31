import { scryptSync } from "node:crypto";
import { expect, it } from "vitest";
import { spread } from "~/components/geekstudio/CodeInput";
import { isTesterCode } from "~/.server/services/geekstudio-testers.server";

it("acepta el código como lo escriba la persona y rechaza lo demás", async () => {
  const stored = `ab:${scryptSync("dosmangos", "ab", 32).toString("hex")}`;
  for (const ok of ["dosmangos", " Dos Mangos ", "DOS-MANGOS"]) expect(await isTesterCode(ok, stored)).toBe(true);
  for (const bad of ["", "dosmango", "dosmangos1", null, "x".repeat(500)]) expect(await isTesterCode(bad, stored)).toBe(false);
});

it("reparte el código en las tres casillas", () => {
  const none = ["", "", ""];
  expect(spread(none, 0, "geek-studio-tester")).toEqual({ parts: ["GEEK", "STUDIO", "TESTER"], at: 2 });
  expect(spread(none, 0, "GEE")).toEqual({ parts: ["GEE", "", ""], at: 0 });
  expect(spread(none, 0, "GEEK")).toEqual({ parts: ["GEEK", "", ""], at: 1 });
  expect(spread(["GEEK", "STUDI", ""], 1, "STUDIO")).toEqual({ parts: ["GEEK", "STUDIO", ""], at: 2 });
  expect(spread(["GEEK", "STUDIO", "TESTER"], 1, "STUDI").parts).toEqual(["GEEK", "STUDI", "TESTER"]);
});

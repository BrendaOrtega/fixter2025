import { scryptSync } from "node:crypto";
import { expect, it } from "vitest";
import { isTesterCode } from "~/.server/services/geekstudio-testers.server";

it("acepta el código como lo escriba la persona y rechaza lo demás", async () => {
  const stored = `ab:${scryptSync("dosmangos", "ab", 32).toString("hex")}`;
  for (const ok of ["dosmangos", " Dos Mangos ", "DOS-MANGOS"]) expect(await isTesterCode(ok, stored)).toBe(true);
  for (const bad of ["", "dosmango", "dosmangos1", null, "x".repeat(500)]) expect(await isTesterCode(bad, stored)).toBe(false);
});

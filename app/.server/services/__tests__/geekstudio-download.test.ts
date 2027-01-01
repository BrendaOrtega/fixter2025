import { expect, it } from "vitest";
import { saleInstallerKey } from "~/lib/geekstudio";

it("el instalador de venta sólo sale con una versión completa", () => {
  expect(saleInstallerKey("0.8.2")).toBe("geekstudio/venta/GeekStudio-0.8.2.dmg");
  for (const bad of [undefined, "", "0.8", "../x", "0.8.2/../../secreto"]) expect(saleInstallerKey(bad)).toBeNull();
});

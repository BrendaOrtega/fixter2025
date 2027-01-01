import { describe, expect, it, vi } from "vitest";

const create = vi.hoisted(() => vi.fn(async () => ({})));
vi.mock("../db", () => ({ db: { pageClick: { create } } }));
import { parseClick, recordPageClick } from "../page-click.server";
import { ghostyVideoUrl } from "~/lib/clicks";

const head = (h: Record<string, string> = {}) => new Headers({ "user-agent": "Mozilla/5.0 Chrome/120.0 Safari/537.36", "sec-fetch-site": "same-origin", ...h });
const body = (o: object = {}) => JSON.stringify({ path: "/yivi", label: "cta-hero", utmSource: "youtube", ...o });

describe("clics medidos", () => {
  it("guarda página, botón y origen, nada más", () => {
    expect(parseClick(head(), body({ email: "x@y.z" }))).toEqual({ path: "/yivi", label: "cta-hero", utmSource: "youtube", utmMedium: null, utmCampaign: null });
  });
  it("rechaza botones fuera de la lista, rutas raras, bots, otros sitios y cuerpos grandes o rotos", () => {
    expect(parseClick(head(), body({ label: "otro" }))).toBeNull();
    expect(parseClick(head(), body({ path: "https://x.com" }))).toBeNull();
    expect(parseClick(head({ "user-agent": "Googlebot/2.1" }), body())).toBeNull();
    expect(parseClick(head({ "sec-fetch-site": "cross-site" }), body())).toBeNull();
    expect(parseClick(head(), body({ utmSource: "a".repeat(700) }))).toBeNull();
    for (const bad of ["", "null", "3", "{"]) expect(parseClick(head(), bad)).toBeNull();
  });
  it("si la base falla, no truena", async () => {
    create.mockRejectedValueOnce(new Error("caída"));
    vi.spyOn(console, "error").mockImplementationOnce(() => {});
    await expect(recordPageClick(new Request("https://x.com/api/click", { method: "POST", headers: head(), body: body() }))).resolves.toBeUndefined();
  });
  it("la liga lleva el botón y de dónde venía la visita", () => {
    const u = new URL(ghostyVideoUrl("/anuncios-con-ia", "precios", "youtube"));
    expect([u.pathname, u.searchParams.get("utm_source"), u.searchParams.get("utm_content"), u.searchParams.get("utm_campaign")]).toEqual(["/anuncios-con-ia", "fixtergeek", "precios", "youtube"]);
  });
});

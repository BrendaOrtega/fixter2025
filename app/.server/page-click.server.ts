import { isbot } from "isbot";
import { CLICK_LABELS, type ClickLabel } from "~/lib/clicks";
import { db } from "./db";

const MAX_BODY = 600;
const text = (v: unknown, max: number) => (typeof v === "string" ? v.trim().slice(0, max) || null : null);

/** Lee un clic; null si no viene del sitio, es un bot o trae algo fuera de la lista. */
export function parseClick(headers: Headers, body: string) {
  if (body.length > MAX_BODY || isbot(headers.get("user-agent") || "")) return null;
  const site = headers.get("sec-fetch-site");
  if (site && site !== "same-origin") return null;
  let q: Record<string, unknown>;
  try {
    q = JSON.parse(body);
  } catch {
    return null;
  }
  if (!q || typeof q !== "object") return null;
  const path = text(q.path, 120);
  if (!path || !/^\/[\w\-/.]*$/.test(path) || !CLICK_LABELS.includes(q.label as ClickLabel)) return null;
  return {
    path,
    label: q.label as ClickLabel,
    utmSource: text(q.utmSource, 120),
    utmMedium: text(q.utmMedium, 120),
    utmCampaign: text(q.utmCampaign, 120),
  };
}

export async function recordPageClick(request: Request) {
  if (Number(request.headers.get("content-length") ?? 0) > MAX_BODY * 4) return;
  const click = parseClick(request.headers, await request.text());
  if (click) await db.pageClick.create({ data: click }).catch((e: Error) => console.error("[page-click]", e?.message));
}

// POST /api/partners/youtube — Studio publica en YouTube por el permiso de FixterGeek. Firmado (`validSignature`).
// {op: connect|confirm|channels|unlink|publish|post|cancel, owner, …}. Detalle: app/.server/services/yivi-youtube.server.ts
import type { ActionFunctionArgs } from "react-router";
import { YiviError, handleYivi, validSignature } from "~/.server/services/yivi-youtube.server";

const json = (body: unknown, status = 200) => Response.json(body, { status, headers: { "cache-control": "no-store" } });

export async function action({ request }: ActionFunctionArgs) {
  if (request.method !== "POST") return json({ error: "Sólo POST." }, 405);
  const raw = await request.text();
  if (raw.length > 32_000 || !validSignature(request.headers, raw)) return json({ error: "Firma inválida." }, 401);
  try {
    return json(await handleYivi(JSON.parse(raw)));
  } catch (e) {
    if (e instanceof YiviError) return json({ error: e.message, code: e.code }, e.status);
    console.error("[yivi-youtube]", e instanceof Error ? e.message : e);
    return json({ error: "No se pudo. Intenta en un momento.", code: "error" }, 500);
  }
}

// POST /api/geekstudio/publish — Geek Studio conecta cuentas y publica. {op: accounts|connect|confirm|unlink|start|finish|post, …}
// Lleva la llave de la Mac en `Authorization`. Detalle: app/.server/services/geekstudio-publish.server.ts
import type { ActionFunctionArgs } from "react-router";
import { PublishError, handlePublish, ownerOf } from "~/.server/services/geekstudio-publish.server";

const json = (body: unknown, status = 200) => Response.json(body, { status, headers: { "cache-control": "no-store" } });

export async function action({ request }: ActionFunctionArgs) {
  if (request.method !== "POST") return json({ error: "Sólo POST." }, 405);
  const owner = ownerOf(request.headers), raw = await request.text();
  if (!owner) return json({ error: "Falta la llave de esta Mac." }, 401);
  let body: unknown = null;
  try { body = raw.length < 32_000 ? JSON.parse(raw) : null; } catch { /* se contesta abajo */ }
  if (!body || typeof body !== "object") return json({ error: "Petición inválida." }, 400);
  try {
    return json(await handlePublish(owner, body as Record<string, unknown>));
  } catch (e) {
    if (e instanceof PublishError) return json({ error: e.message, code: e.code }, e.status);
    console.error("[geekstudio] publicar:", e instanceof Error ? e.message : e);
    return json({ error: "No se pudo. Intenta en un momento.", code: "error" }, 500);
  }
}

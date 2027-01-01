// POST /api/geekstudio/license: la app Geek Studio valida su clave. Contrato fijo con la app (`checkGeekStudioLicense`).
import type { ActionFunctionArgs } from "react-router";
import { checkGeekStudioLicense } from "~/.server/services/geekstudio.server";

const json = (body: unknown, status = 200) => Response.json(body, { status, headers: { "cache-control": "no-store" } });

export const loader = () => json({ error: "method_not_allowed" }, 405);

export async function action({ request }: ActionFunctionArgs) {
  if (request.method !== "POST") return json({ error: "method_not_allowed" }, 405);
  const body = await request.json().catch(() => null);
  if (typeof body?.key !== "string" || !body.key || typeof body.version !== "string") return json({ error: "bad_request" }, 400);
  const result = await checkGeekStudioLicense(body.key);
  return result ? json(result) : json({ error: "not_found" }, 404);
}

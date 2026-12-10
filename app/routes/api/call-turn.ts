// acme.sh (fierro A) sube aquí el certificado de turn.fixtergeek.com al emitirlo y en cada
// renovación (`/root/fixter-turn-push.sh`). Se aplica a la caja con el job horario. Ver call-turn.server.ts.
import type { Route } from "./+types/call-turn";
import { pushAllowed, saveTurnCert } from "~/.server/services/call-turn.server";

export const action = async ({ request }: Route.ActionArgs) => {
  if (request.method !== "POST")
    return Response.json({ error: "method" }, { status: 405 });
  if (!(await pushAllowed(request.headers.get("authorization"))))
    return Response.json({ error: "unauthorized" }, { status: 401 });
  const body = (await request.json().catch(() => ({}))) as {
    domain?: string;
    cert?: string;
    key?: string;
  };
  const r = await saveTurnCert(body);
  if (!r.ok) return Response.json({ error: r.error }, { status: 400 });
  // Se aplica en cuanto la caja esté vacía (job `call_boxes_reap`, cada hora).
  void import("~/.server/services/call-turn.server")
    .then((m) => m.applyMainTurn())
    .then((s) => console.log("[turn]", s))
    .catch(() => {});
  return Response.json({ ok: true, hash: r.hash });
};

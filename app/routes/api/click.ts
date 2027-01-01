// Recibe los clics de `recordClick` (app/lib/clicks.ts). Siempre contesta 204: quien mide no necesita respuesta.
import type { ActionFunctionArgs } from "react-router";
import { recordPageClick } from "~/.server/page-click.server";

export const action = async ({ request }: ActionFunctionArgs) => {
  if (request.method === "POST") await recordPageClick(request);
  return new Response(null, { status: 204 });
};

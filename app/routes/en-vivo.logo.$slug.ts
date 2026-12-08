// `/en-vivo/logo/:slug`: el logo de un espacio de `/en-vivo`. GET lo sirve con 200 desde fixtergeek.com
// (la caja sólo pinta logos de dominios de casa); POST es del dueño: pide la liga firmada para subirlo
// directo a Tigris, avisa cuando terminó o lo quita. Mismo patrón que las portadas del podcast.
import { type ActionFunctionArgs, type LoaderFunctionArgs } from "react-router";
import { db } from "~/.server/db";
import { getUserOrNull } from "~/.server/dbGetters";
import { getPutFileUrl } from "~/.server/tigrs";
import { objectBytes, objectImageSize, streamImage } from "~/.server/podcast.server";
import { liveLogoKey, liveLogoUrl, logoProblem, type LiveSkin } from "~/.server/services/live-plan.server";
import { isLiveSlug } from "~/lib/live-slug";

const findSpace = (slug: string) =>
  isLiveSlug(slug) ? db.community.findFirst({ where: { slug, livePlan: { not: null } }, select: { id: true, slug: true, ownerId: true, callSkin: true } }) : null;

export const loader = async ({ params, request }: LoaderFunctionArgs) => {
  const space = await findSpace(params.slug as string);
  if (!space || !(space.callSkin as LiveSkin | null)?.logoUrl) throw new Response("Sin logo", { status: 404 });
  return streamImage(liveLogoKey(space.id), request);
};

export const action = async ({ params, request }: ActionFunctionArgs) => {
  const user = await getUserOrNull(request);
  const space = await findSpace(params.slug as string);
  if (!user || !space || space.ownerId !== user.id) return Response.json({ error: "Sólo el dueño de la sala cambia su logo." }, { status: 403 });
  const intent = String((await request.formData()).get("intent") ?? "");
  const key = liveLogoKey(space.id);
  const skin = (space.callSkin as LiveSkin | null) ?? { preset: "fixter" as const, colors: { accent: "#85DDCB", accentInk: "#0E1317" } };

  if (intent === "upload-url") return Response.json({ putUrl: await getPutFileUrl(key) });
  if (intent === "upload-done") {
    // Se revisa el archivo que de verdad llegó a Tigris, no lo que dijo el navegador.
    const problem = logoProblem(await objectImageSize(key), await objectBytes(key));
    if (problem) return Response.json({ error: problem });
    await db.community.update({ where: { id: space.id }, data: { callSkin: { ...skin, logoUrl: liveLogoUrl(space.slug) } } });
    return Response.json({ ok: "Tu logo quedó guardado: sale en la sala desde tu próxima entrada." });
  }
  if (intent === "remove") {
    const { logoUrl: _removed, ...rest } = skin;
    await db.community.update({ where: { id: space.id }, data: { callSkin: rest } });
    return Response.json({ ok: "Logo quitado." });
  }
  return Response.json({ error: "Acción desconocida." }, { status: 400 });
};

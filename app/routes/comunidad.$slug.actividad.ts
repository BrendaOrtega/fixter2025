// Latidos de actividad del club (recurso, sin UI). Se le pega con `fetch`/`sendBeacon`, nunca con
// un `useFetcher` (no debe revalidar la página ni tocar el fetcher de la llamada).
//   POST /comunidad/:slug/actividad
//     { kind: "recording_play", ref: <id de la grabación>, hit?: true, seconds?: n }
//     { kind: "call_join", hit?: true, seconds?: n }      ← la sala la decide el servidor (la de hoy)
// `hit` = le dio play / entró a la sala; `seconds` = lo visto o lo que lleva dentro desde el latido
// anterior. El servidor valida el acceso (el mismo criterio que la grabación y la llamada) y acota
// los segundos. Las visitas no pasan por aquí: las anota el loader de la página del club.
import type { ActionFunctionArgs } from "react-router";
import { db } from "~/.server/db";
import { getUserOrNull } from "~/.server/dbGetters";
import { canSeeRecording, hasAntiFactoryAccess, isOpenWebinarCall, isPaidRecording } from "~/.server/services/anti-factory.server";
import { recordActivity } from "~/.server/services/club-activity.server";
import { clubCallRoom } from "~/.server/services/club-call.server";
import { isCallGuestToday } from "~/.server/services/club-invites.server";
import { canModerate, canParticipate, getNextEvent } from "~/.server/services/wall.server";
import { getSession } from "~/sessions";

const MAX_BODY = 512;

type Access = { communityId: string; userId: string } | null;

// Un latido cada 30–60 s por persona: el permiso se recuerda un minuto (como el Mundo y el quiz)
// para no leer usuario, membresía y grabación en cada uno.
const ACCESS_MS = 60_000;
const accessCache = new Map<string, { at: number; access: Access }>();

async function resolveAccess(request: Request, slug: string, kind: "recording_play" | "call_join", ref: string): Promise<Access> {
  const session = await getSession(request.headers.get("Cookie"));
  const email = session.get("email");
  if (typeof email !== "string" || !email) return null;
  const key = `${slug}:${email}:${kind}:${ref}`;
  const hit = accessCache.get(key);
  if (hit && Date.now() - hit.at < ACCESS_MS) return hit.access;
  if (accessCache.size > 2000) accessCache.clear();

  let access: Access = null;
  const [user, community] = await Promise.all([
    getUserOrNull(request),
    db.community.findFirst({ where: { slug, isActive: true }, select: { id: true, ownerId: true } }),
  ]);
  if (user && community) {
    const membership = await db.membership.findUnique({
      where: { communityId_userId: { communityId: community.id, userId: user.id } },
      select: { status: true, currentPeriodEnd: true },
    });
    const canMod = canModerate(user, community);
    const isInside = canParticipate(user, membership, community);
    let allowed = false;
    if (kind === "recording_play") {
      // La grabación tiene que ser de ESTA comunidad y quien late tiene que poder verla.
      const row = await db.communityRecording.findFirst({
        where: { id: ref, communityId: community.id },
        select: { startedAt: true, createdAt: true },
      });
      if (row) {
        const recordedAt = row.startedAt ?? row.createdAt;
        allowed = canSeeRecording({
          recordedAt,
          canMod,
          isInside,
          hasPurchase: isPaidRecording(recordedAt) ? await hasAntiFactoryAccess(user.email) : false,
        });
      }
    } else {
      // Quien puede pedir el ticket de la sala: adentro del club, invitado de hoy o el webinar abierto.
      allowed = isInside;
      if (!allowed) {
        const invite = await db.communityInvite.findUnique({
          where: { communityId_email: { communityId: community.id, email: user.email.trim().toLowerCase() } },
          select: { callDays: true },
        });
        allowed = isCallGuestToday(invite) || isOpenWebinarCall(await getNextEvent(community.id));
      }
    }
    if (allowed) access = { communityId: community.id, userId: user.id };
  }
  accessCache.set(key, { at: Date.now(), access });
  return access;
}

const json = (body: unknown, status = 200) =>
  Response.json(body, { status, headers: { "Cache-Control": "no-store" } });

export const action = async ({ request, params }: ActionFunctionArgs) => {
  if (request.method !== "POST") return json({ error: "Método no permitido." }, 405);
  if (Number(request.headers.get("Content-Length") ?? 0) > MAX_BODY) return json({ error: "Cuerpo demasiado grande." }, 413);
  // `sendBeacon` manda texto plano: el cuerpo se lee como texto y se interpreta aquí.
  const raw = await request.text();
  if (raw.length > MAX_BODY) return json({ error: "Cuerpo demasiado grande." }, 413);
  let body: Record<string, unknown>;
  try {
    const parsed = JSON.parse(raw || "{}");
    body = parsed && typeof parsed === "object" && !Array.isArray(parsed) ? parsed : {};
  } catch {
    return json({ error: "JSON inválido." }, 400);
  }

  const slug = params.slug as string;
  const kind = body.kind;
  if (kind !== "recording_play" && kind !== "call_join") return json({ error: "Tipo desconocido." }, 400);
  const ref = kind === "recording_play" ? String(body.ref ?? "") : "";
  if (kind === "recording_play" && !/^[a-f0-9]{24}$/.test(ref)) return json({ error: "Grabación desconocida." }, 400);

  const access = await resolveAccess(request, slug, kind, ref);
  if (!access) return json({ error: "Sin acceso." }, 403);

  const ok = await recordActivity({
    ...access,
    kind,
    // La sala no la elige el cliente: es la del día de esta comunidad.
    refId: kind === "call_join" ? clubCallRoom(new Date(), slug) : ref,
    hit: body.hit === true,
    seconds: body.seconds,
  });
  return json({ ok });
};

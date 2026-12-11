// Hackatón de creación de videos con IA: registro de participantes y de patrocinadores.
// Sin modelos nuevos: cada quien queda en `Subscriber` con su tag (como `/certificacion`) y, cuando
// ya hay fecha, con pase a la llamada del club por `CommunityInvite` (como Anti-Factory). La fuente
// del pase empieza con «micro-hackaton», así que en la llamada entra como ponente y puede
// compartir pantalla (`comunidad.$slug.tsx`, intent «call»).
import { db } from "~/.server/db";
import { claimEmailSend } from "~/.server/signup-guard";
import { upsertInvites } from "~/.server/services/club-invites.server";
import { hackatonCallDay } from "~/constants/hackaton-videos";
import {
  sendHackatonAccepted,
  sendHackatonApplicationNotice,
  sendHackatonConfirmation,
  sendHackatonSponsorLead,
} from "~/mailSenders/sendHackatonVideos";

export const HACKATON_REGISTER_TAG = "hackaton-videos-ia-registro";
export const HACKATON_SPONSOR_TAG = "hackaton-videos-ia-patrocinador";
/// Empieza con «micro-hackaton» a propósito: es lo que la llamada reconoce como ponente.
export const HACKATON_INVITE_SOURCE = "micro-hackaton-videos-ia";
const CLUB_SLUG = "club-de-agentes";

/** Agrega un tag con su fecha sin duplicarlo; crea el subscriber si no existe (sin confirmar). */
async function tagSubscriber(
  email: string,
  tag: string,
  extra: { name?: string | null; customFields?: Record<string, unknown> } = {},
) {
  const now = new Date().toISOString();
  const prev = await db.subscriber.findUnique({
    where: { email },
    select: { id: true, tags: true, tagDates: true, customFields: true, name: true },
  });
  const already = !!prev?.tags.includes(tag);
  if (!prev) {
    await db.subscriber.create({
      data: {
        email,
        name: extra.name || undefined,
        // Nadie probó que el buzón es suyo: no se confirma aquí (igual que /api/waitlist).
        confirmed: false,
        tags: [tag],
        tagDates: { [tag]: now },
        customFields: (extra.customFields ?? undefined) as never,
      },
    });
  } else {
    await db.subscriber.update({
      where: { id: prev.id },
      data: {
        name: prev.name || extra.name || undefined,
        tags: already ? prev.tags : [...prev.tags, tag],
        tagDates: { ...((prev.tagDates as Record<string, string> | null) ?? {}), ...(already ? {} : { [tag]: now }) },
        ...(extra.customFields
          ? { customFields: { ...((prev.customFields as Record<string, unknown> | null) ?? {}), ...extra.customFields } as never }
          : {}),
      },
    });
  }
  return { already };
}

/** Cuántos participantes van (para el contador de la landing). */
export function countHackatonParticipants() {
  return db.subscriber.count({ where: { tags: { has: HACKATON_REGISTER_TAG } } });
}

/**
 * Guarda la SOLICITUD de un participante (es una aplicación: el equipo decide quién entra). El acuse
 * se manda una sola vez por correo (`once`); repetir la solicitud sólo actualiza el «por qué».
 */
export async function registerHackatonParticipant({
  email,
  name,
  reason,
  ip,
}: {
  email: string;
  name?: string | null;
  reason: string;
  ip: string;
}) {
  const { already } = await tagSubscriber(email, HACKATON_REGISTER_TAG, {
    name,
    customFields: { hackatonApplication: { reason, at: new Date().toISOString(), status: "pending" } },
  });

  if (!already && (await claimEmailSend(email, HACKATON_REGISTER_TAG, ip, "once"))) {
    await sendHackatonConfirmation({ to: email, userName: name }).catch((e) =>
      console.error("[hackaton-videos] confirmación:", e),
    );
    await sendHackatonApplicationNotice({ email, name, reason }).catch((e) =>
      console.error("[hackaton-videos] aviso de solicitud:", e),
    );
  }
  return { already };
}

/** Al aceptar a alguien: pase a la llamada del club el día del hackatón (sólo si ya hay fecha). */
export async function grantHackatonCallPass(email: string) {
  const day = hackatonCallDay();
  if (!day) return false;
  const community = await db.community.findFirst({ where: { slug: CLUB_SLUG }, select: { id: true } });
  if (!community) return false;
  await upsertInvites(community.id, [email], { source: HACKATON_INVITE_SOURCE, giftDays: 0, callDays: [day] });
  return true;
}

/** Guarda al interesado en patrocinar y avisa al equipo (el trato sigue por correo). */
export async function registerHackatonSponsor(lead: { email: string; name: string; company: string; message: string }) {
  await tagSubscriber(lead.email, HACKATON_SPONSOR_TAG, {
    name: lead.name,
    customFields: {
      hackatonSponsor: { company: lead.company, message: lead.message, at: new Date().toISOString() },
    },
  });
  await sendHackatonSponsorLead(lead).catch((e) => console.error("[hackaton-videos] aviso de patrocinio:", e));
}

export type HackatonApplicationStatus = "pending" | "accepted" | "rejected";
type Application = { reason?: string; at?: string; status?: HackatonApplicationStatus; decidedAt?: string };

/** Solicitudes para el admin, la más reciente primero. */
export async function listHackatonApplications() {
  const subs = await db.subscriber.findMany({
    where: { tags: { has: HACKATON_REGISTER_TAG } },
    select: { email: true, name: true, customFields: true, tagDates: true },
  });
  return subs
    .map((s) => {
      const app = ((s.customFields as Record<string, unknown> | null)?.hackatonApplication ?? {}) as Application;
      const at = app.at ?? (s.tagDates as Record<string, string> | null)?.[HACKATON_REGISTER_TAG] ?? "";
      return { email: s.email, name: s.name ?? "", reason: app.reason ?? "", at, status: app.status ?? "pending" };
    })
    .sort((a, b) => b.at.localeCompare(a.at));
}

/**
 * Acepta o rechaza. Aceptar da el pase a la llamada del día del hackatón y manda «quedaste» una sola
 * vez; rechazar sólo marca (sin correo). Se puede cambiar de opinión: rechazar después quita el pase.
 */
export async function decideHackatonApplication(email: string, status: "accepted" | "rejected", ip: string) {
  const sub = await db.subscriber.findUnique({ where: { email }, select: { id: true, name: true, customFields: true } });
  if (!sub) return false;
  const fields = (sub.customFields as Record<string, unknown> | null) ?? {};
  const app = (fields.hackatonApplication ?? {}) as Application;
  await db.subscriber.update({
    where: { id: sub.id },
    data: {
      customFields: { ...fields, hackatonApplication: { ...app, status, decidedAt: new Date().toISOString() } } as never,
    },
  });
  if (status === "accepted") {
    await grantHackatonCallPass(email);
    if (await claimEmailSend(email, `${HACKATON_REGISTER_TAG}-aceptado`, ip, "once")) {
      await sendHackatonAccepted({ to: email, userName: sub.name }).catch((e) =>
        console.error("[hackaton-videos] correo de aceptado:", e),
      );
    }
  } else {
    const day = hackatonCallDay();
    const community = await db.community.findFirst({ where: { slug: CLUB_SLUG }, select: { id: true } });
    const invite =
      community && (await db.communityInvite.findUnique({ where: { communityId_email: { communityId: community.id, email } } }));
    if (invite && day && invite.source === HACKATON_INVITE_SOURCE) {
      await db.communityInvite.update({ where: { id: invite.id }, data: { callDays: invite.callDays.filter((d) => d !== day) } });
    }
  }
  return true;
}

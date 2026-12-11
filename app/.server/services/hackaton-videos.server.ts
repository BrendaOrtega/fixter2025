// Hackatón de creación de videos con IA: registro de participantes y de patrocinadores.
// Sin modelos nuevos: cada quien queda en `Subscriber` con su tag (como `/certificacion`) y, cuando
// ya hay fecha, con pase a la llamada del club por `CommunityInvite` (como Anti-Factory). La fuente
// del pase empieza con «micro-hackaton», así que en la llamada entra como ponente y puede
// compartir pantalla (`comunidad.$slug.tsx`, intent «call»).
import { db } from "~/.server/db";
import { claimEmailSend } from "~/.server/signup-guard";
import { upsertInvites } from "~/.server/services/club-invites.server";
import { hackatonCallDay } from "~/constants/hackaton-videos";
import { sendHackatonConfirmation, sendHackatonSponsorLead } from "~/mailSenders/sendHackatonVideos";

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

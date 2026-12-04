// Invitados del club (10-nov-2026). bliss invita por correo y el invitado no tiene que hacer nada:
//   - `giftDays`: al entrar con ese correo recibe la membresía de regalo, sin tarjeta.
//   - `callDays`: los días que bliss lo invite a la llamada, entra aunque no pague.
// Se agregan desde el panel del anfitrión (/comunidad/:slug/admin) o con `scripts/club-invite.mts`.
import { db } from "~/.server/db";
import { isMembershipActive } from "~/.server/services/membership.server";

const DAY_MS = 24 * 60 * 60_000;

/**
 * Invitaciones por correo del anfitrión: deprecadas el 4-dic-2026 (el acceso al club es sólo de
 * paga). Apagado, una invitación ya no regala membresía, el panel no crea nuevas y los pases de
 * llamada por día (`callDays`) dejan de abrir la sala: a la llamada sólo entra quien tiene
 * membresía vigente o es anfitrión. Las membresías de invitado ya dadas duran hasta su fecha.
 */
export const CLUB_INVITES_OPEN: boolean = false;

/** `YYYYMMDD` del día en CDMX (el mismo que nombra la sala de la llamada). */
export function cdmxDay(d = new Date()): string {
  const p = Object.fromEntries(
    new Intl.DateTimeFormat("en-CA", { timeZone: "America/Mexico_City", year: "numeric", month: "2-digit", day: "2-digit" })
      .formatToParts(d)
      .map((x) => [x.type, x.value])
  );
  return `${p.year}${p.month}${p.day}`;
}

/** Fin del regalo: nunca acorta lo que ya tenía. */
export function giftUntil(current: Date | null | undefined, days: number, now = new Date()) {
  const fresh = new Date(now.getTime() + days * DAY_MS);
  return current && current > fresh ? current : fresh;
}

export function isCallGuestToday(invite: { callDays: string[] } | null | undefined, now = new Date()) {
  if (!CLUB_INVITES_OPEN) return false;
  return !!invite?.callDays.includes(cdmxDay(now));
}

/**
 * Aplica la invitación de este correo, si hay: regala la membresía una sola vez (sin pisar una
 * pagada vigente) y devuelve la invitación para saber si hoy tiene pase a la llamada.
 */
export async function applyInvite(user: { id: string; email: string }, communityId: string) {
  const invite = await db.communityInvite.findUnique({
    where: { communityId_email: { communityId, email: user.email.trim().toLowerCase() } },
  });
  if (!invite) return null;
  if (CLUB_INVITES_OPEN && invite.giftDays > 0 && !invite.giftAt) {
    const current = await db.membership.findUnique({
      where: { communityId_userId: { communityId, userId: user.id } },
    });
    const paid = current && current.provider !== "grant" && isMembershipActive(current);
    if (!paid) {
      const data = {
        status: "active",
        provider: "grant",
        grantSource: current?.provider === "grant" && current.grantSource ? current.grantSource : "invite",
        currentPeriodEnd: giftUntil(current?.currentPeriodEnd, invite.giftDays),
      };
      await db.membership.upsert({
        where: { communityId_userId: { communityId, userId: user.id } },
        create: { communityId, userId: user.id, ...data },
        update: data,
      });
    }
    await db.communityInvite.update({ where: { id: invite.id }, data: { giftAt: new Date() } });
  }
  return invite;
}

/** Correos válidos de un texto libre (comas, espacios o renglones), en minúsculas y sin repetir. */
export function parseEmails(text: string) {
  return [...new Set(text.split(/[\s,;]+/).map((e) => e.trim().toLowerCase()).filter((e) => /^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(e)))];
}

/** Crea o amplía invitaciones: nunca baja los días de regalo ni quita pases a llamadas. */
export async function upsertInvites(
  communityId: string,
  emails: string[],
  opts: { source: string; giftDays: number; callDays: string[] }
) {
  for (const email of emails) {
    const prev = await db.communityInvite.findUnique({ where: { communityId_email: { communityId, email } } });
    if (prev) {
      await db.communityInvite.update({
        where: { id: prev.id },
        data: {
          giftDays: Math.max(prev.giftDays, opts.giftDays),
          callDays: [...new Set([...prev.callDays, ...opts.callDays])],
        },
      });
    } else {
      await db.communityInvite.create({
        data: { communityId, email, source: opts.source, giftDays: opts.giftDays, callDays: opts.callDays },
      });
    }
  }
  return emails.length;
}

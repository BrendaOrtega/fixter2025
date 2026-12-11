import { getSesTransport, getSesRemitent } from "~/utils/sendGridTransport";
import { emailButton, wrapEmailHtml } from "~/utils/emailShell";
import { escapeHtml } from "~/utils/escapeHtml";
import { buildIcs } from "~/.server/services/club-events.server";
import {
  HACKATON_VIDEOS_TITLE,
  HACKATON_VIDEOS_URL,
  TODO_BLISS,
  hackatonPriceText,
  hackatonWhenText,
} from "~/constants/hackaton-videos";

// Correos del Hackatón de videos con IA. Misma anatomía que la confirmación de Anti-Factory
// (`sendAntiFactoryConfirmation.ts`): saludo, recuadro menta del evento, botón y firma.
// ⚠️ Sale por SES como todo fixtergeek: fixtergeek.com todavía no está dado de alta en MailMask.

const FROM = "Héctorbliss de FixterGeek <secuencias@fixtergeek.com>";
const UNSUBSCRIBE = "mailto:brenda@fixter.org?subject=Baja%20de%20correos%20FixterGeek";
const TEAM_INBOX = "brenda@fixter.org";
/** Las solicitudes al hackatón las revisa bliss (11-dic-2026). */
const APPLICATIONS_INBOX = "fixtergeek@gmail.com";

export const hackatonConfirmationHtml = (userName?: string | null) => {
  const hi = userName ? `Hola, ${escapeHtml(userName.split(" ")[0])}:` : "Hola:";
  const when = hackatonWhenText();
  const where = TODO_BLISS.streamWhere;
  const inner = `
    <p style="margin:0 0 16px 0;">${hi} recibimos tu solicitud para el <strong>${HACKATON_VIDEOS_TITLE}</strong>. Revisamos cada una y te escribimos para avisarte si quedas.</p>
    <div style="margin:0 0 16px 0;border:1px solid #85DDCB;border-radius:12px;padding:16px;">
      <p style="margin:0 0 6px 0;font-size:13px;font-weight:bold;letter-spacing:1px;color:#3F8F7F;">${escapeHtml(
        `${when} · ${hackatonPriceText()}`.toUpperCase(),
      )}</p>
      <p style="margin:0 0 6px 0;font-size:18px;"><strong>${HACKATON_VIDEOS_TITLE}</strong></p>
      <p style="margin:0;">Le pides el video a Ghosty, un agente en la nube, y sales con tu motion graphic, tu short o tu escena 3D terminada. No instalas nada.${
        where ? ` Se transmite por ${escapeHtml(where)}.` : ""
      }</p>
    </div>
    <p style="margin:0 0 20px 0;">Si quedas, en ese correo te mandamos el pase a la llamada y el evento para tu calendario.</p>
    <div style="text-align:center;margin:0 0 20px 0;">${emailButton("Ver el hackatón", HACKATON_VIDEOS_URL)}</div>
    <p style="margin:0;">Abrazo. @blissito</p>`;
  return wrapEmailHtml(inner, {
    preheader: `Recibimos tu solicitud para el ${HACKATON_VIDEOS_TITLE}.`,
    promoFooter: false,
  }).replace(/\{\{unsubscribe\}\}/g, UNSUBSCRIBE);
};

/** Confirmación al participante; lleva .ics sólo cuando ya hay fecha. */
export const sendHackatonConfirmation = async ({ to, userName }: { to: string; userName?: string | null }) => {
  const attachments =
    TODO_BLISS.startsAt && TODO_BLISS.endsAt
      ? [
          {
            filename: "hackaton-videos-ia.ics",
            contentType: "text/calendar; charset=utf-8; method=PUBLISH",
            content: buildIcs(
              {
                id: "hackaton-videos-ia",
                title: HACKATON_VIDEOS_TITLE,
                description: "Hackatón en vivo de FixterGeek: haz tu video con Ghosty, un agente de IA en la nube.",
                startsAt: new Date(TODO_BLISS.startsAt),
                endsAt: new Date(TODO_BLISS.endsAt),
              },
              HACKATON_VIDEOS_URL,
            ),
          },
        ]
      : [];
  return getSesTransport().sendMail({
    from: FROM,
    to,
    subject: `Recibimos tu solicitud para el ${HACKATON_VIDEOS_TITLE}`,
    html: hackatonConfirmationHtml(userName),
    attachments,
  });
};

/** Aviso interno: alguien quiere patrocinar. El trato es a mano, así que este correo es el lead. */
export const sendHackatonSponsorLead = async (lead: {
  name: string;
  email: string;
  company: string;
  message: string;
}) => {
  const when = new Date().toLocaleString("es-MX", { timeZone: "America/Mexico_City" });
  const row = (label: string, value: string) => `<li>${label}: ${escapeHtml(value || "—")}</li>`;
  return getSesTransport().sendMail({
    from: getSesRemitent(),
    to: TEAM_INBOX,
    replyTo: lead.email,
    subject: `Patrocinio del hackatón de videos: ${lead.company || lead.email}`,
    html: `
      <div style="font-family: system-ui, -apple-system, sans-serif; max-width: 560px; margin: 0 auto; padding: 24px; color: #1d2327;">
        <h1 style="font-size: 20px; margin: 0 0 12px;">Quieren patrocinar el ${HACKATON_VIDEOS_TITLE}</h1>
        <ul style="padding-left: 18px; line-height: 1.7;">
          ${row("Nombre", lead.name)}
          ${row("Correo", lead.email)}
          ${row("Empresa", lead.company)}
          ${row("Mensaje", lead.message)}
          ${row("Cuándo", `${when} (CDMX)`)}
        </ul>
        <p>Responde a este correo para escribirle directo.</p>
      </div>`,
  });
};

/** Aviso interno: llegó una solicitud. Trae el «por qué» y la liga para aceptar. */
export const sendHackatonApplicationNotice = async (app: { email: string; name?: string | null; reason: string }) =>
  getSesTransport().sendMail({
    from: getSesRemitent(),
    to: APPLICATIONS_INBOX,
    replyTo: app.email,
    subject: `Solicitud al hackatón de videos: ${app.name || app.email}`,
    html: `
      <div style="font-family: system-ui, -apple-system, sans-serif; max-width: 560px; margin: 0 auto; padding: 24px; color: #1d2327;">
        <h1 style="font-size: 20px; margin: 0 0 12px;">Nueva solicitud al ${HACKATON_VIDEOS_TITLE}</h1>
        <p style="margin:0 0 6px;"><strong>${escapeHtml(app.name || "Sin nombre")}</strong> · ${escapeHtml(app.email)}</p>
        <blockquote style="margin:12px 0;padding:12px 16px;border-left:3px solid #85DDCB;background:#f4fbf9;">${escapeHtml(app.reason)}</blockquote>
        <p><a href="https://www.fixtergeek.com/admin/hackaton">Aceptar o rechazar en el admin →</a></p>
      </div>`,
  });

export const hackatonAcceptedHtml = (userName?: string | null) => {
  const hi = userName ? `Hola, ${escapeHtml(userName.split(" ")[0])}:` : "Hola:";
  const inner = `
    <p style="margin:0 0 16px 0;">${hi} ¡quedaste en el <strong>${HACKATON_VIDEOS_TITLE}</strong>!</p>
    <div style="margin:0 0 16px 0;border:1px solid #85DDCB;border-radius:12px;padding:16px;">
      <p style="margin:0 0 6px 0;font-size:13px;font-weight:bold;letter-spacing:1px;color:#3F8F7F;">${escapeHtml(
        `${hackatonWhenText()} · ${hackatonPriceText()}`.toUpperCase(),
      )}</p>
      <p style="margin:0;">Ese día entras a la llamada del Club de Agentes desde el navegador, con <strong>este mismo correo</strong>. Ghosty te espera con su compu en la nube: no instalas nada.</p>
    </div>
    <div style="text-align:center;margin:0 0 20px 0;">${emailButton("Entrar al Club de Agentes", "https://www.fixtergeek.com/comunidad/club-de-agentes")}</div>
    <p style="margin:0;">Abrazo. @blissito</p>`;
  return wrapEmailHtml(inner, {
    preheader: `Quedaste en el ${HACKATON_VIDEOS_TITLE}.`,
    promoFooter: false,
  }).replace(/\{\{unsubscribe\}\}/g, UNSUBSCRIBE);
};

/** A quien aceptamos: «quedaste» + cómo entrar, con el .ics si ya hay hora de fin. */
export const sendHackatonAccepted = async ({ to, userName }: { to: string; userName?: string | null }) =>
  getSesTransport().sendMail({
    from: FROM,
    to,
    subject: `Quedaste en el ${HACKATON_VIDEOS_TITLE}`,
    html: hackatonAcceptedHtml(userName),
    attachments:
      TODO_BLISS.startsAt && TODO_BLISS.endsAt
        ? [
            {
              filename: "hackaton-videos-ia.ics",
              contentType: "text/calendar; charset=utf-8; method=PUBLISH",
              content: buildIcs(
                {
                  id: "hackaton-videos-ia",
                  title: HACKATON_VIDEOS_TITLE,
                  description: "Hackatón en vivo de FixterGeek: haz tu video con Ghosty, un agente de IA en la nube.",
                  startsAt: new Date(TODO_BLISS.startsAt),
                  endsAt: new Date(TODO_BLISS.endsAt),
                },
                HACKATON_VIDEOS_URL,
              ),
            },
          ]
        : [],
  });

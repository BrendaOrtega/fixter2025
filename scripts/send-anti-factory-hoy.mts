#!/usr/bin/env npx tsx
/**
 * Correo «Hoy 7 pm» del taller gratis «Ghosty Anti-Factory» (martes 1-dic-2026, 7 pm CDMX): Ghosty programa,
 * arma la landing, investiga la web y lanza el anuncio de Meta, en vivo. Sustituye al correo 1, que nunca se envió. Copia de `send-anti-factory-webinar-hoy.mts`
 * (anatomía en docs/correo-campana-a-suscriptores.md).
 * Destinatarios: suscriptores de la lista y usuarios con cuenta (como `send-club-presentacion.ts`),
 * incluidos quienes ya se registraron al taller (les sirve de recordatorio).
 * Fuera: lista negra, bajas de secuencias, cuentas propias y altas automatizadas/desechables.
 *
 *   npx tsx --env-file=.env scripts/send-anti-factory-hoy.mts                       # dry-run: cuenta
 *   npx tsx --env-file=.env scripts/send-anti-factory-hoy.mts --preview out.html    # sólo el HTML
 *   npx tsx --env-file=.env scripts/send-anti-factory-hoy.mts --prueba --send       # a fixtergeek+prueba@gmail.com
 *   npx tsx --env-file=.env scripts/send-anti-factory-hoy.mts --send                # de verdad (sólo con el ok de bliss)
 */
import { writeFileSync } from "fs";
import { db } from "../app/.server/db";
import { checkSignupEmail } from "../app/.server/anti-bot";
import { campaignStats, sendCampaignEmail, startCampaign, withUtm } from "../app/.server/email-campaign.server";
import { emailButton, wrapEmailHtml } from "../app/utils/emailShell";
import { escapeHtml } from "../app/utils/escapeHtml";

const FROM = "Héctorbliss de FixterGeek <noreply@fixtergeek.com>";
const REGISTER_URL = "https://www.fixtergeek.com/anti-factory";
const ART_URL = "https://easybits-public.t3.storage.dev/699f35cbc8ad86037eda62b1/TvdsjqYvroPB";
const UNSUBSCRIBE = "mailto:brenda@fixter.org?subject=Baja%20de%20correos%20FixterGeek";
const OWN = new Set(["fixtergeek@gmail.com", "blissitos@gmail.com", "contacto@fixter.org", "brenda@fixter.org"]);
const CAMPAIGN = "anti-factory-hoy-2026-12-01";
const REGISTER_TAG = "anti-factory-registro-dic26";

const arg = (flag: string) => {
  const i = process.argv.indexOf(flag);
  return i > -1 ? process.argv[i + 1] : undefined;
};
const send = process.argv.includes("--send");
const prueba = process.argv.includes("--prueba");
const preview = arg("--preview");

export function tallerEmail(name: string | null) {
  const hi = name ? `Hola, ${escapeHtml(name.split(" ")[0])}:` : "Hola:";
  const inner = `
    <p style="margin:0 0 16px 0;">${hi}</p>
    <p style="margin:0 0 16px 0;"><strong>¿Tienes un producto y no tienes equipo de desarrollo ni de marketing?</strong></p>
    <p style="margin:0 0 8px 0;">Hoy a las 7 pm (CDMX), en vivo y gratis, le pedimos todo a Ghosty desde el chat:</p>
    <ul style="margin:0 0 16px 0;padding-left:20px;">
      <li style="margin:0 0 6px 0;">Ghosty programa tres pendientes reales del producto a la vez, y tú decides el merge.</li>
      <li style="margin:0 0 6px 0;">Ghosty arma la landing con su formulario de contacto.</li>
      <li style="margin:0 0 6px 0;">Ghosty investiga a la competencia en la web con su propio navegador.</li>
      <li style="margin:0;">Ghosty lanza el anuncio de Meta que lleva a esa landing.</li>
    </ul>
    <div style="margin:0 0 16px 0;"><img src="${ART_URL}" alt="Ghosty Anti-Factory: un agente programa, arma la landing, lanza el anuncio e investiga la web. Hoy a las 7 pm (CDMX)" width="560" style="width:100%;max-width:560px;height:auto;border:0;border-radius:12px;display:block;" /></div>
    <div style="text-align:center;margin:0 0 12px 0;">${emailButton("Regístrate gratis", REGISTER_URL)}</div>
    <p style="margin:0 0 20px 0;font-size:14px;color:#5A6A6E;text-align:center;">Al registrarte te llega la liga de la transmisión y 3 meses gratis del Club de Agentes de IA. La sesión 2 es el jueves 3 a las 7 pm.</p>
    <p style="margin:0;">Nos vemos hoy. Abrazo,<br>@brendi y @blissito</p>`;
  return {
    subject: "Hoy 7 pm: un agente programa, arma tu landing y lanza tu anuncio",
    htmlBody: wrapEmailHtml(inner, {
      preheader: "Taller gratis Ghosty Anti-Factory, hoy a las 7 pm (CDMX). La sesión 2 es el jueves 3.",
      promoFooter: false,
    }).replace(/\{\{unsubscribe\}\}/g, UNSUBSCRIBE),
  };
}

if (preview) {
  writeFileSync(preview, tallerEmail("Héctor").htmlBody);
  console.log(`HTML en ${preview}`);
  process.exit(0);
}

// Suscriptores y usuarios con cuenta; el nombre del suscriptor gana porque trae `firstName`.
const people = new Map<string, { name: string | null; registered: boolean }>();
const subscribers = await db.subscriber.findMany({ select: { email: true, name: true, firstName: true, tags: true } });
for (const s of subscribers) {
  const email = s.email.toLowerCase().trim();
  const prev = people.get(email);
  people.set(email, {
    name: prev?.name ?? s.firstName ?? s.name ?? null,
    registered: !!prev?.registered || s.tags.includes(REGISTER_TAG),
  });
}
const users = await db.user.findMany({ select: { email: true, displayName: true } });
for (const u of users) {
  const email = u.email?.toLowerCase().trim();
  if (email && !people.has(email)) people.set(email, { name: u.displayName ?? null, registered: false });
}

const blacklist = new Set((await db.emailBlacklist.findMany({ select: { email: true } })).map((b) => b.email.toLowerCase()));
const unsub = await db.sequenceEnrollment.findMany({
  where: { pausedReason: "unsubscribe" },
  select: { subscriber: { select: { email: true } } },
});
const unsubscribed = new Set(unsub.map((u) => u.subscriber?.email?.toLowerCase()).filter(Boolean) as string[]);

const recipients: Array<{ email: string; name: string | null }> = [];
const dropped: Record<string, number> = {};
for (const [email, p] of people) {
  // Hoy también va a los registrados: les sirve de recordatorio «Hoy 7 pm» (bliss, 1-dic).
  const reason = blacklist.has(email)
      ? "lista negra"
      : unsubscribed.has(email)
        ? "se dio de baja"
        : OWN.has(email) || /^fixtergeek\+/.test(email)
          ? "cuenta propia"
          : checkSignupEmail(email, p.name).blocked
            ? "alta automatizada o desechable"
            : null;
  if (reason) dropped[reason] = (dropped[reason] ?? 0) + 1;
  else recipients.push({ email, name: p.name });
}

console.log(`Suscriptores: ${subscribers.length} · usuarios: ${users.length} · correos únicos: ${people.size}`);
console.log(`A enviar: ${recipients.length}`);
console.log(`Descartados: ${JSON.stringify(dropped)}`);
console.log(`Asunto: ${tallerEmail(null).subject}`);

if (!send) {
  console.log("\nDry-run. Agrega --send para enviar (con --prueba sólo a fixtergeek+prueba@gmail.com).");
  await db.$disconnect();
  process.exit(0);
}

const list = prueba ? [{ email: "fixtergeek+prueba@gmail.com", name: "Héctor" }] : recipients;
const sample = tallerEmail(null);
const newsletterId = await startCampaign({ title: prueba ? `${CAMPAIGN}-prueba` : CAMPAIGN, subject: sample.subject });
console.log(`Campaña ${newsletterId}`);
let ok = 0;
for (const r of list) {
  try {
    const m = tallerEmail(r.name);
    await sendCampaignEmail(newsletterId, { to: r.email, from: FROM, subject: m.subject, htmlBody: withUtm(m.htmlBody, CAMPAIGN) });
    ok++;
  } catch (err) {
    console.error("Falló", r.email, err);
  }
  await new Promise((res) => setTimeout(res, 120));
}
console.log(`\nEnviados: ${ok}/${list.length}`);
console.log(await campaignStats(newsletterId));
await db.$disconnect();

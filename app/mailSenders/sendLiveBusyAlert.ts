import { getSesTransport, getSesRemitent } from "~/utils/sendGridTransport";

// Aviso interno: un cliente de `/en-vivo` quiso salir al aire y la caja compartida estaba grabando
// otra sala. Es la señal para levantarle su propia caja (`fixter-call-svc`, `DEPLOY.md`).
const escapeHtml = (t: string) =>
  t.replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]!);

export const sendLiveBusyAlert = async ({ slug, email, title }: { slug: string; email: string; title: string }) => {
  const when = new Date().toLocaleString("es-MX", { timeZone: "America/Mexico_City" });
  const safe = escapeHtml(email);
  return getSesTransport().sendMail({
    from: getSesRemitent(),
    to: "brenda@fixter.org",
    subject: `En vivo: ${slug} no pudo transmitir (caja ocupada)`,
    html: `
      <div style="font-family: system-ui, -apple-system, sans-serif; max-width: 560px; margin: 0 auto; padding: 24px; color: #1d2327;">
        <h1 style="font-size: 20px; margin: 0 0 12px;">Un cliente no pudo salir al aire</h1>
        <ul style="padding-left: 18px; line-height: 1.7;">
          <li>Sala: ${escapeHtml(slug)}</li>
          <li>Anfitrión: <a href="mailto:${safe}" target="_blank" rel="noopener">${safe}</a></li>
          <li>Evento: ${escapeHtml(title)}</li>
          <li>Cuándo: ${when} (CDMX)</li>
        </ul>
        <p>La caja de llamadas estaba grabando otra sala. Escríbele ahora y levántale su propia caja.</p>
      </div>`,
  });
};

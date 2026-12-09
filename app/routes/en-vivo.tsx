// `/en-vivo` (8-dic-2026): la transmisión a YouTube vendida sola, sin toda la comunidad.
// Una promesa, tres pasos y los planes. El botón de un plan pide sesión y abre el Checkout de Stripe;
// al pagar, el webhook crea el espacio y `/en-vivo/empezar` lo deja listo en tres pasos.
//
// ⚠️ Nada con `opacity: 0` inicial: el primer cuadro ya trae todo (misma regla que el home del club).
import { data, redirect, useLoaderData, type LoaderFunctionArgs } from "react-router";
import { LivePlanCards, RoomPreview, YouTubeLockup, liveCta as cta } from "~/components/live/LiveBlocks";
import { Footer } from "~/components/Footer";
import { getUserOrNull } from "~/.server/dbGetters";
import { createLivePlanCheckout, hasLivePlan, liveSpaceOf } from "~/.server/services/live-plan.server";
import { isLiveCurrency, isLivePlanId, livePlans, TRIAL_MINUTES } from "~/lib/live-plans";
import getMetaTags from "~/utils/getMetaTags";

const PAGE_URL = "https://www.fixtergeek.com/en-vivo";
const TITLE = "Transmite tu evento en vivo a YouTube, con tu marca | FixterGeek";
const DESCRIPTION =
  "Una sala en tu navegador para transmitir tu webinar, taller o lanzamiento a tu canal de YouTube. Desde $49 MXN por transmisión o $99 MXN al mes.";

export const meta = () => [
  ...getMetaTags({
    title: TITLE,
    description: DESCRIPTION,
    url: PAGE_URL,
    keywords: "transmitir en vivo a youtube, webinar en vivo, transmitir evento, estudio de streaming en el navegador, alternativa a streamyard",
  }),
  {
    "script:ld+json": {
      "@context": "https://schema.org",
      "@type": "Product",
      name: "FixterGeek En vivo",
      description: DESCRIPTION,
      url: PAGE_URL,
      brand: { "@type": "Organization", name: "FixterGeek", url: "https://www.fixtergeek.com" },
      offers: livePlans.map((p) => ({
        "@type": "Offer",
        name: p.billing === "once" ? "Una transmisión" : `Plan ${p.name} (mensual)`,
        price: p.priceMxn,
        priceCurrency: "MXN",
        url: `${PAGE_URL}#precios`,
      })),
    },
  },
];

export const loader = async ({ request }: LoaderFunctionArgs) => {
  const user = await getUserOrNull(request);
  const params = new URL(request.url).searchParams;
  const plan = params.get("plan");
  // Vuelta del login con el plan elegido: directo al cobro, sin otro clic.
  if (user && isLivePlanId(plan)) {
    const cur = params.get("currency");
    const url = await createLivePlanCheckout({ user, plan, currency: isLiveCurrency(cur) ? cur : "mxn" });
    if (url) throw redirect(url);
  }
  const space = user ? await liveSpaceOf(user.id) : null;
  // `hasSpace`: ya pagó algo vigente. `anySpace`: ya tiene sala (también la de prueba): la prueba no se repite.
  return data({ hasSpace: hasLivePlan(space), anySpace: !!space });
};

export const action = async ({ request }: LoaderFunctionArgs) => {
  const form = await request.formData();
  const plan = form.get("plan");
  const cur = form.get("currency");
  const currency = isLiveCurrency(cur) ? cur : "mxn";
  if (!isLivePlanId(plan)) return data({ error: "Plan desconocido." }, { status: 400 });
  const user = await getUserOrNull(request);
  if (!user) throw redirect(`/login?next=${encodeURIComponent(`/en-vivo?plan=${plan}&currency=${currency}`)}`);
  const url = await createLivePlanCheckout({ user, plan, currency });
  if (!url) return data({ error: "No pude abrir el cobro. Intenta de nuevo." }, { status: 502 });
  throw redirect(url);
};

const wrap = "mx-auto w-full max-w-[1080px] px-5";
const h2 = "text-2xl font-bold tracking-tight text-[#F2F5F4] sm:text-3xl";

const uses = ["Webinars y talleres", "Lanzamientos", "Preguntas y respuestas", "Juntas de empresa", "Entrevistas"];
const soon = ["Facebook", "Ventas en vivo"];

const steps = [
  { n: "1", title: "Conecta tu canal", body: "Das permiso con tu cuenta de Google y tu canal de YouTube queda ligado a tu sala." },
  { n: "2", title: "Pon tu marca", body: "Eliges el nombre de tu sala y tu color. Tus invitados entran con una liga, sin instalar nada." },
  { n: "3", title: "Sal al aire", body: "Escribes el título, das clic en «En vivo» y la sala sale en tu canal. Al terminar, el video queda en tu canal de YouTube." },
];

const faqs = [
  {
    q: "¿Tengo que instalar algo?",
    a: "No. La sala abre en Chrome, Edge o Safari, en computadora o celular. Compartes cámara, micrófono y pantalla desde el navegador.",
  },
  {
    q: "¿En qué canal sale la transmisión?",
    a: "En el tuyo. Conectas tu canal de YouTube con tu cuenta de Google y cada transmisión se publica ahí, pública u oculta, como tú elijas. Puedes desconectarlo cuando quieras y el permiso se revoca en Google.",
  },
  {
    q: "¿Quién ve el evento?",
    a: "El público abierto lo ve en tu canal de YouTube, sin tope. A quien le das la invitación de participante entra a la sala, habla y comparte pantalla. Desde el plan Pro tienes además una liga para espectadores, que ven desde la sala y escriben en el chat.",
  },
  {
    q: "¿Qué necesita mi canal de YouTube?",
    a: "Tener activadas las transmisiones en vivo. YouTube tarda hasta 24 horas en activarlas la primera vez, así que conviene conectarlo un día antes de tu evento.",
  },
  {
    q: "¿Cuántas transmisiones puedo hacer al mes?",
    a: "Por llamada es una transmisión. Indi trae 4 al mes, pensado para una por semana. Pro y Taller son ilimitadas. Si una transmisión se corta y la retomas en menos de 3 horas, cuenta como la misma.",
  },
  {
    q: "¿Cuántas grabaciones puedo guardar?",
    a: "Pro guarda 10 horas de grabaciones en tu panel y Taller 40, con hasta 2 horas por grabación. Cada una se ve con subtítulos y miniaturas al pasar por la barra, y se ve fluida con cualquier internet: la calidad se ajusta sola, como en YouTube, pero sin anuncios ni videos de otros canales. Tiene su liga para compartirla con quien no tiene cuenta y su código para insertarla en tu sitio o tu curso. Si se llena, sigues transmitiendo a YouTube; sólo deja de guardarse aquí hasta que borres alguna. En Por llamada e Indi el video queda en tu canal de YouTube.",
  },
  {
    q: "¿Puedo pagar en dólares?",
    a: "Sí. Arriba de los planes cambia a USD y el cobro sale en dólares con tu tarjeta. En pesos mexicanos cobramos en MXN.",
  },
  {
    q: "¿Puedo cancelar?",
    a: "Los planes mensuales se cancelan desde tu panel, en cualquier momento, y siguen activos hasta el fin del mes que ya pagaste. La transmisión suelta es un pago único: no hay nada que cancelar, y tienes 30 días desde la compra para elegir su fecha.",
  },
];

export default function LiveLanding() {
  const { hasSpace, anySpace } = useLoaderData<typeof loader>();
  return (
    <main className="bg-background text-[#D9E0DE]">
      {/* ── Hero ── */}
      <section className="pb-14 pt-28 sm:pt-36">
        <div className={`${wrap} grid items-center gap-10 lg:grid-cols-[1.05fr_1fr]`}>
          <div>
            <YouTubeLockup />
            <h1 className="mt-1 text-4xl font-bold leading-[1.08] tracking-tight text-[#F2F5F4] sm:text-5xl">
              La forma más fácil de transmitir tu evento a YouTube
            </h1>
            <p className="mt-5 max-w-[46ch] text-lg text-[#B7B9BA]">
              Una sala en tu navegador. Invitas a tus participantes, das clic en «En vivo» y sale en tu canal.
            </p>
            <div className="mt-7 flex flex-wrap items-center gap-4">
              <a href={anySpace ? "/en-vivo/empezar" : "/en-vivo/probar"} className={cta}>
                {anySpace ? "Ir a mi sala" : `Prueba ${TRIAL_MINUTES} minutos gratis`}
              </a>
              <a href="#precios" className="text-sm text-[#7C8A8E] underline underline-offset-4 hover:text-[#F2F5F4]">
                Ver planes, desde ${livePlans[0].priceMxn} MXN
              </a>
            </div>
          </div>
          <RoomPreview />
        </div>

        <div className={`${wrap} mt-12`}>
          <ul className="flex flex-wrap gap-2">
            {uses.map((u) => (
              <li key={u} className="rounded-full border border-[#232D33] bg-[#141B20] px-3.5 py-1.5 text-sm text-[#F2F5F4]">
                {u}
              </li>
            ))}
            {soon.map((u) => (
              <li key={u} className="rounded-full border border-dashed border-[#232D33] px-3.5 py-1.5 text-sm text-[#7C8A8E]">
                {u} · muy pronto
              </li>
            ))}
          </ul>
        </div>
      </section>

      {/* ── Tres pasos ── */}
      <section className="border-t border-[#232D33] py-16">
        <div className={wrap}>
          <h2 className={h2}>Al aire en tres pasos</h2>
          <ol className="mt-8 grid gap-4 md:grid-cols-3">
            {steps.map((s) => (
              <li key={s.n} className="rounded-2xl border border-[#232D33] bg-[#141B20] p-6">
                <span className="flex h-9 w-9 items-center justify-center rounded-full bg-[#17302C] text-sm font-bold text-brand-500">{s.n}</span>
                <h3 className="mt-4 text-lg font-semibold text-[#F2F5F4]">{s.title}</h3>
                <p className="mt-2 text-[15px] text-[#B7B9BA]">{s.body}</p>
              </li>
            ))}
          </ol>
        </div>
      </section>

      {/* ── Precios ── */}
      <section id="precios" className="scroll-mt-20 border-t border-[#232D33] py-16">
        <div className={wrap}>
          <h2 className={h2}>Paga por transmisión o por mes, en pesos o dólares</h2>
          <p className="mt-3 max-w-[60ch] text-[#B7B9BA]">
            Todos transmiten a tu canal de YouTube. Eliges por calidad, por cuántos participan en la llamada y por cuántos la ven con tu liga.
          </p>
          <LivePlanCards hasSpace={hasSpace} />
          <p className="mt-5 text-sm text-[#7C8A8E]">
            Pago con tarjeta. Los planes mensuales se cancelan desde tu panel cuando quieras.
          </p>
        </div>
      </section>

      {/* ── Preguntas ── */}
      <section className="border-t border-[#232D33] py-16">
        <div className={`${wrap} max-w-[760px]`}>
          <h2 className={h2}>Antes de tu primer en vivo</h2>
          <div className="mt-6 border-t border-[#232D33]">
            {faqs.map((f) => (
              <details key={f.q} className="border-b border-[#232D33]">
                <summary className="flex cursor-pointer list-none items-center justify-between gap-4 py-4 font-semibold text-[#F2F5F4] [&::-webkit-details-marker]:hidden">
                  {f.q}
                  <span className="text-xl text-[#7C8A8E]" aria-hidden>
                    +
                  </span>
                </summary>
                <p className="pb-4 text-[15px] text-[#B7B9BA]">{f.a}</p>
              </details>
            ))}
          </div>
        </div>
      </section>

      {/* ── Cierre ── */}
      <section className="border-t border-[#232D33] py-16 text-center">
        <div className={wrap}>
          <h2 className={`${h2} mx-auto max-w-[22ch]`}>Tu próximo evento sale en tu canal de YouTube</h2>
          <div className="mt-6">
            <a href={anySpace ? "/en-vivo/empezar" : "/en-vivo/probar"} className={cta}>
              {anySpace ? "Ir a mi sala" : `Prueba ${TRIAL_MINUTES} minutos gratis`}
            </a>
          </div>
          <p className="mt-6 text-xs text-[#7C8A8E]">YouTube es una marca de Google LLC. FixterGeek no está afiliado a YouTube.</p>
        </div>
      </section>
      <Footer />
    </main>
  );
}

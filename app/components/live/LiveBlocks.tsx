// Piezas de la venta de «transmite tu evento a YouTube» (8-dic-2026). Las comparten la landing
// `/en-vivo` y la sección del home; los botones de plan siempre mandan el cobro a `/en-vivo`.
//
// ⚠️ Nada con `opacity: 0` inicial (misma regla que `home/club-sections.tsx`).
import { Form } from "react-router";
import { livePlans } from "~/lib/live-plans";

export const liveCta =
  "inline-flex h-12 items-center justify-center rounded-full bg-brand-500 px-7 text-[15px] font-semibold text-background transition hover:-translate-y-0.5 hover:bg-brand-100";
const cta = liveCta;

/** Logo oficial del kit de marca de YouTube (brand.youtube), sin alterar: a color para fondo oscuro,
 *  con el espacio libre que trae el archivo y más chico que el titular que acompaña. */
export function YouTubeLockup({ className = "" }: { className?: string }) {
  return (
    <p className={`flex items-center text-sm font-medium text-[#B7B9BA] ${className}`}>
      Transmite en vivo a
      <img src="/en-vivo/youtube-logo.png" alt="YouTube" width={1705} height={573} className="h-14 w-auto" />
    </p>
  );
}

/** La sala al aire, armada con las mismas piezas de la sala real: barra, mosaicos e indicador. */
export function RoomPreview() {
  const tiles = [
    { name: "Mariana · anfitriona", tone: "bg-[#17302C] text-brand-500", big: true },
    { name: "Diego", tone: "bg-[#1C252B] text-[#D9E0DE]" },
    { name: "Sofía", tone: "bg-[#1C252B] text-[#D9E0DE]" },
  ];
  return (
    <div className="overflow-hidden rounded-2xl border border-[#232D33] bg-[#141B20] shadow-[0_18px_50px_rgba(0,0,0,0.35)]">
      <div className="flex items-center gap-2 border-b border-[#232D33] px-4 py-3">
        <span className="h-6 w-6 rounded-md bg-brand-500" aria-hidden />
        <span className="truncate text-sm font-semibold text-[#F2F5F4]">Lanzamiento de temporada</span>
        <span className="ml-auto inline-flex shrink-0 items-center gap-1.5 whitespace-nowrap rounded-full bg-[#C4544E] px-2.5 py-1 text-[11px] font-bold tracking-wide text-white">
          <span className="h-1.5 w-1.5 rounded-full bg-white" aria-hidden />
          EN VIVO
        </span>
      </div>
      <div className="grid grid-cols-3 gap-2 p-3">
        {tiles.map((t) => (
          <div
            key={t.name}
            className={`relative flex items-center justify-center rounded-xl ${t.tone} ${t.big ? "col-span-3 aspect-[16/8]" : "col-span-1 aspect-video"}`}
          >
            <span className={`${t.big ? "text-4xl" : "text-lg"} font-bold`}>{t.name[0]}</span>
            <span className={`absolute bottom-2 left-2 rounded-md bg-black/45 px-2 py-0.5 text-[11px] font-medium text-white ${t.big ? "" : "hidden sm:block"}`}>{t.name}</span>
          </div>
        ))}
        <div className="col-span-1 flex aspect-video items-center justify-center rounded-xl border border-dashed border-[#232D33] text-center text-[11px] text-[#7C8A8E]">
          +27 más
        </div>
      </div>
      <div className="flex items-center gap-2 border-t border-[#232D33] px-4 py-3 text-[12px] text-[#7C8A8E]">
        <span className="h-2 w-2 rounded-full bg-[#C4544E]" aria-hidden />
        Saliendo en tu canal de YouTube · 1080p
      </div>
    </div>
  );
}

function PlanButton({ plan, label, hasSpace }: { plan: string; label: string; hasSpace: boolean }) {
  if (hasSpace) {
    return (
      <a href="/en-vivo/empezar" className={`${cta} w-full`}>
        Ir a mi sala
      </a>
    );
  }
  return (
    <Form method="post" action="/en-vivo">
      <input type="hidden" name="plan" value={plan} />
      <button className={`${cta} w-full`}>{label}</button>
    </Form>
  );
}

/** Las dos tarjetas de plan, con su botón de cobro. */
export function LivePlanCards({ hasSpace }: { hasSpace: boolean }) {
  return (
    <div className="mt-8 grid gap-4 md:grid-cols-2">
      {livePlans.map((p) => (
        <div
          key={p.id}
          className={`flex flex-col rounded-2xl border bg-[#141B20] p-6 sm:p-8 ${p.id === "evento" ? "border-brand-500/60" : "border-[#232D33]"}`}
        >
          <h3 className="text-xl font-semibold text-[#F2F5F4]">{p.name}</h3>
          <p className="mt-1 text-sm text-[#7C8A8E]">{p.forWho}</p>
          <p className="mt-5 text-4xl font-bold text-[#F2F5F4]">
            ${p.priceMxn} <span className="text-base font-normal text-[#7C8A8E]">MXN al mes</span>
          </p>
          <ul className="mb-7 mt-6 grid gap-2.5 text-[15px] text-[#D9E0DE]">
            {p.features.map((f) => (
              <li key={f} className="flex gap-2.5">
                <span className="mt-0.5 font-bold text-brand-500" aria-hidden>
                  ✓
                </span>
                {f}
              </li>
            ))}
          </ul>
          <div className="mt-auto">
            <PlanButton plan={p.id} label={`Empezar con ${p.name}`} hasSpace={hasSpace} />
          </div>
        </div>
      ))}
    </div>
  );
}

/** Home: la oferta completa en una sección (promesa, sala al aire y los dos planes). */
export function LiveHomeSection({ hasSpace = false }: { hasSpace?: boolean }) {
  return (
    <section id="en-vivo" className="w-full scroll-mt-24 border-y border-[#232D33] bg-background px-4 py-20 text-[#D9E0DE] md:px-10">
      <div className="mx-auto max-w-7xl">
        <div className="grid items-center gap-10 lg:grid-cols-[1.05fr_1fr]">
          <div>
            <YouTubeLockup />
            <h2 className="mt-1 text-4xl font-bold !leading-tight tracking-tight text-white [text-wrap:balance] md:text-5xl">
              La forma más fácil de transmitir tu evento a YouTube
            </h2>
            <p className="mt-5 max-w-[46ch] text-lg text-colorParagraph">
              Una sala en tu navegador, con tu marca. Invitas a tu público, das clic en «En vivo» y sale en tu canal.
            </p>
            <div className="mt-7 flex flex-wrap items-center gap-4">
              <a href={hasSpace ? "/en-vivo/empezar" : "#planes-en-vivo"} className={cta}>
                {hasSpace ? "Ir a mi sala" : "Empieza hoy"}
              </a>
              <a href="/en-vivo" className="text-sm text-colorCaption underline underline-offset-4 hover:text-white">
                Cómo funciona
              </a>
            </div>
          </div>
          <RoomPreview />
        </div>
        <div id="planes-en-vivo" className="scroll-mt-24">
          <LivePlanCards hasSpace={hasSpace} />
        </div>
        <p className="mt-5 text-sm text-colorCaption">
          Pago mensual con tarjeta, en pesos; cancelas cuando quieras. ¿Sólo das asesorías de hasta 10 personas? Pide la Caja
          Asesoría ($199 MXN al mes) en{" "}
          <a href="mailto:brenda@fixter.org" className="underline underline-offset-2 hover:text-white">
            brenda@fixter.org
          </a>
          .
        </p>
      </div>
    </section>
  );
}

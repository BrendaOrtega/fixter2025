// Piezas de la venta de «transmite tu evento a YouTube» (8-dic-2026). Las comparten la landing
// `/en-vivo` y la sección del home; los botones de plan siempre mandan el cobro a `/en-vivo`.
//
// ⚠️ Nada con `opacity: 0` inicial (misma regla que `home/club-sections.tsx`).
import { useState } from "react";
import { Form } from "react-router";
import { airsLabel, formatPrice, liveFeatures, livePlans, priceIn, TRIAL_MINUTES, type LiveCurrency } from "~/lib/live-plans";
import guest1 from "~/assets/geekstudio/live-guest1.webp";
import guest2 from "~/assets/geekstudio/live-guest2.webp";
import guest3 from "~/assets/geekstudio/live-guest3.webp";
import host from "~/assets/geekstudio/live-host.webp";
import youtubeLogo from "~/assets/geekstudio/youtube-logo.webp";
import { SafeImg } from "~/components/geekstudio/SafeImg";

export const liveCta =
  "inline-flex h-12 items-center justify-center rounded-full bg-brand-500 px-7 text-[15px] font-semibold text-background transition hover:-translate-y-0.5 hover:bg-brand-100";
const cta = liveCta;

/** Logo oficial del kit de marca de YouTube (brand.youtube), sin alterar: a color para fondo oscuro,
 *  con el espacio libre que trae el archivo y más chico que el titular que acompaña. */
export function YouTubeLockup({ className = "" }: { className?: string }) {
  return (
    <p className={`flex items-center text-sm font-medium text-[#B7B9BA] ${className}`}>
      Transmite en vivo a
      <img src="/youtube-logo.png" alt="YouTube" width={1705} height={573} className="h-14 w-auto" />
    </p>
  );
}

/** La sala al aire, con las piezas de la sala real: barra, mosaicos e indicador. Las personas son fotos
 *  generadas (MAI Image Flash, 8-dic-2026), no clientes reales. */
export function RoomPreview() {
  const guests = [
    { name: "Diego", src: guest1 },
    { name: "Sofía", src: guest2 },
    { name: "Raúl", src: guest3 },
  ];
  const tag = "absolute bottom-2 left-2 rounded-md bg-black/55 px-2 py-0.5 text-[11px] font-medium text-white";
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
        <div className="relative col-span-3 overflow-hidden rounded-xl">
          <SafeImg src={host} alt="Anfitriona presentando su evento en la sala" width={1200} height={678} className="aspect-video w-full object-cover" />
          <span className={tag}>Mariana · anfitriona</span>
        </div>
        {guests.map((g) => (
          <div key={g.name} className="relative overflow-hidden rounded-xl">
            <SafeImg src={g.src} alt={`${g.name}, participante en la sala`} width={480} height={271} loading="lazy" className="aspect-video w-full object-cover" />
            <span className={`${tag} hidden sm:block`}>{g.name}</span>
          </div>
        ))}
      </div>
      <div className="flex items-center gap-2 border-t border-[#232D33] px-4 py-3 text-[12px] text-[#7C8A8E]">
        {/* Testigo de «al aire»: el punto late (onda que se abre) y el logo oficial acompaña el pulso. */}
        <span className="relative flex h-2 w-2" aria-hidden>
          <span className="absolute inline-flex h-full w-full rounded-full bg-[#C4544E] opacity-75 motion-safe:animate-ping" />
          <span className="relative inline-flex h-2 w-2 rounded-full bg-[#C4544E]" />
        </span>
        <span>Saliendo en tu canal de</span>
        <SafeImg src={youtubeLogo} alt="YouTube" width={320} height={108} className="-mx-1 h-7 w-auto motion-safe:animate-pulse" />
        <span>· 1080p</span>
      </div>
    </div>
  );
}

/** Botón de los planes que no son el recomendado: contorno, para que el relleno menta sea sólo de uno. */
const ctaQuiet =
  "inline-flex h-12 items-center justify-center rounded-full border border-brand-500/60 px-3 font-semibold text-brand-500 transition hover:bg-brand-500/10";
/** El plan que se destaca en las tarjetas. */
const FEATURED_PLAN = "basico";

function PlanButton({ plan, label, hasSpace, currency, quiet = false }: { plan: string; label: string; hasSpace: boolean; currency: LiveCurrency; quiet?: boolean }) {
  const btn = quiet ? ctaQuiet : cta;
  if (hasSpace) {
    return (
      <a href="/en-vivo/empezar" className={`${btn} w-full !px-3 text-center`}>
        Ir a mi sala
      </a>
    );
  }
  return (
    <Form method="post" action="/en-vivo">
      <input type="hidden" name="plan" value={plan} />
      <input type="hidden" name="currency" value={currency} />
      <button className={`${btn} w-full !px-3 text-center`}>{label}</button>
    </Form>
  );
}

/** Renglón de una tarjeta: ✓ si el plan lo trae; apagado y con raya si llega en un plan mayor. */
function PlanLine({ on = true, children }: { on?: boolean; children: React.ReactNode }) {
  return (
    <li className={`flex gap-2.5 ${on ? "" : "text-[#7C8A8E]"}`}>
      <span className={`mt-0.5 font-bold ${on ? "text-brand-500" : ""}`} aria-hidden>
        {on ? "✓" : "–"}
      </span>
      <span>{children}</span>
    </li>
  );
}

/** Lo que traen todos los planes, una sola vez, y debajo una tarjeta por plan con su botón de cobro. */
/** Switch de moneda de las tarjetas: pesos por defecto; en dólares Stripe cobra en USD. */
function CurrencySwitch({ value, onChange }: { value: LiveCurrency; onChange: (c: LiveCurrency) => void }) {
  return (
    <div role="radiogroup" aria-label="Moneda" className="inline-flex rounded-full border border-[#232D33] bg-[#141B20] p-1 text-sm font-semibold">
      {(["mxn", "usd"] as const).map((c) => (
        <button
          key={c}
          type="button"
          role="radio"
          aria-checked={value === c}
          onClick={() => onChange(c)}
          className={`rounded-full px-4 py-1.5 transition ${value === c ? "bg-brand-500 text-[#0E1317]" : "text-[#7C8A8E] hover:text-[#F2F5F4]"}`}
        >
          {c.toUpperCase()}
        </button>
      ))}
    </div>
  );
}

export function LivePlanCards({ hasSpace }: { hasSpace: boolean }) {
  const [currency, setCurrency] = useState<LiveCurrency>("mxn");
  return (
    <div className="mt-8">
      <div className="mb-6 flex justify-end">
        <CurrencySwitch value={currency} onChange={setCurrency} />
      </div>
      <ul className="grid gap-x-6 gap-y-2.5 text-[15px] text-[#D9E0DE] sm:grid-cols-3">
        {liveFeatures.map((f) => (
          <PlanLine key={f}>{f}</PlanLine>
        ))}
      </ul>
      <div className="mt-6 grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        {livePlans.map((p) => (
          <div
            key={p.id}
            className={`relative flex flex-col rounded-2xl border p-6 ${
              p.id === FEATURED_PLAN ? "border-2 border-brand-500 bg-[#17232A]" : "border-[#232D33] bg-[#141B20]"
            }`}
          >
            {p.id === FEATURED_PLAN && (
              <span className="absolute -top-3 left-6 rounded-full bg-brand-500 px-3 py-0.5 text-xs font-bold uppercase tracking-wide text-[#0E1317]">
                Recomendado
              </span>
            )}
            <h3 className="text-xl font-semibold text-[#F2F5F4]">{p.name}</h3>
            <p className="mt-1 min-h-10 text-sm text-[#7C8A8E]">{p.forWho}</p>
            <p className="mt-4 text-4xl font-bold text-[#F2F5F4]">{formatPrice(priceIn(p, currency))}</p>
            <p className="text-sm text-[#7C8A8E]">
              {currency.toUpperCase()} {p.billing === "once" ? "por transmisión" : "al mes"}
            </p>
            <p className="mt-3 text-lg font-semibold text-brand-500">{p.height === 1080 ? "1080p Full HD" : "720p HD"}</p>
            <ul className="mb-7 mt-3 grid gap-2 text-[15px] text-[#D9E0DE]">
              <PlanLine>{airsLabel(p)}</PlanLine>
              <PlanLine>{p.speakers} participantes con voz y pantalla</PlanLine>
              <PlanLine on={p.viewers > 0}>{p.viewers > 0 ? `${p.viewers} espectadores con tu liga y chat` : "Espectadores con tu liga"}</PlanLine>
              <PlanLine on={p.brand}>Tu color y tu logo en la sala</PlanLine>
              <PlanLine on={p.keepsRecording}>{p.keepsRecording ? `${p.storageHours} h de grabaciones en tu panel` : "Grabaciones en tu panel"}</PlanLine>
              <PlanLine on={p.keepsRecording}>Reproductor con subtítulos para insertar en tu sitio</PlanLine>
              <PlanLine on={p.keepsRecording}>Liga para compartir cada grabación</PlanLine>
            </ul>
            <div className="mt-auto">
              <PlanButton plan={p.id} label={p.billing === "once" ? "Comprar transmisión" : `Empezar con ${p.name}`} hasSpace={hasSpace} currency={currency} quiet={p.id !== FEATURED_PLAN} />
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}

/** Home: la oferta completa en una sección (promesa, sala al aire y los dos planes). */
export function LiveHomeSection({ hasSpace = false, lead = false }: { hasSpace?: boolean; lead?: boolean }) {
  // `lead`: es la primera sección de la página, así que lleva el h1 y deja el hueco del menú fijo.
  const Title = lead ? "h1" : "h2";
  return (
    <section
      id="en-vivo"
      className={`w-full scroll-mt-24 border-b border-[#232D33] bg-background px-4 pb-20 text-[#D9E0DE] md:px-10 ${
        lead ? "pt-32 md:pt-40" : "border-t pt-20"
      }`}
    >
      <div className="mx-auto max-w-7xl">
        <div className="grid items-center gap-10 lg:grid-cols-[1.05fr_1fr]">
          <div>
            <YouTubeLockup />
            <Title className="mt-1 text-4xl font-bold !leading-tight tracking-tight text-white [text-wrap:balance] md:text-5xl">
              La forma más fácil de transmitir tu evento a YouTube
            </Title>
            <p className="mt-5 max-w-[46ch] text-lg text-colorParagraph">
              Una sala en tu navegador. Invitas a tus participantes, das clic en «En vivo» y sale en tu canal.
            </p>
            <div className="mt-7 flex flex-wrap items-center gap-4">
              {/* Quien ya tiene sala (también la de prueba) llega a su panel desde `/en-vivo/probar`. */}
              <a href={hasSpace ? "/en-vivo/empezar" : "/en-vivo/probar"} className={cta}>
                {hasSpace ? "Ir a mi sala" : `Prueba ${TRIAL_MINUTES} minutos gratis`}
              </a>
              <a href="#planes-en-vivo" className="text-sm text-colorCaption underline underline-offset-4 hover:text-white">
                Ver planes
              </a>
            </div>
          </div>
          <RoomPreview />
        </div>
        <div id="planes-en-vivo" className="scroll-mt-24">
          <LivePlanCards hasSpace={hasSpace} />
        </div>
        <p className="mt-5 text-sm text-colorCaption">
          Pago con tarjeta, en pesos o dólares. Los planes mensuales se cancelan cuando quieras; en todos, el video queda en tu canal de YouTube.
        </p>
      </div>
    </section>
  );
}

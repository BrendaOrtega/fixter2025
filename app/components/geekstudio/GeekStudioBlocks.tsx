// Piezas de Geek Studio: la demostración del zoom, el formulario de pago y el marco de las pantallas chicas.
import { useEffect, useRef, useState, type CSSProperties, type MouseEvent, type ReactNode } from "react";
import { Form, useNavigation } from "react-router";
import { GEEKSTUDIO_PRICE, mxn, type GeekStudioPlan } from "~/lib/geekstudio";

export const geekStudioCta =
  "inline-flex min-h-12 items-center justify-center rounded-full bg-brand-500 px-7 py-2 text-center text-[15px] font-semibold text-background transition hover:bg-brand-100 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-brand-500 disabled:cursor-not-allowed disabled:bg-[#232D33] disabled:text-[#7C8A8E]";
export const geekStudioCtaQuiet =
  "inline-flex min-h-12 items-center justify-center rounded-full border border-brand-500/60 px-7 py-2 text-center text-[15px] font-semibold text-brand-500 transition hover:bg-brand-500/10 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-brand-500";
export const geekStudioLink = "text-brand-500 underline underline-offset-4 hover:text-brand-100";

const ZOOM_MS = 2200;

/** Dibujo de una ventana cualquiera: cada clic la acerca a ese punto, como hace Geek Studio al grabar. */
export function ZoomDemo() {
  const windowRef = useRef<HTMLDivElement>(null);
  const [zoom, setZoom] = useState<{ x: number; y: number } | null>(null);
  const [origin, setOrigin] = useState({ x: 50, y: 50 });

  useEffect(() => {
    if (!zoom) return;
    const t = setTimeout(() => setZoom(null), ZOOM_MS);
    return () => clearTimeout(t);
  }, [zoom]);

  const onClick = (e: MouseEvent) => {
    const box = windowRef.current!.getBoundingClientRect();
    // Con teclado no hay coordenadas: se usa el centro del botón.
    const target = (e.target as HTMLElement).getBoundingClientRect();
    const keyboard = e.detail === 0;
    const x = keyboard ? target.left + target.width / 2 : e.clientX;
    const y = keyboard ? target.top + target.height / 2 : e.clientY;
    const point = { x: ((x - box.left) / box.width) * 100, y: ((y - box.top) / box.height) * 100 };
    // Ya acercada, el origen se queda: moverlo a medio zoom haría brincar la ventana.
    if (!zoom) setOrigin(point);
    setZoom(point);
  };

  const style: CSSProperties = { transformOrigin: `${origin.x}% ${origin.y}%`, transform: zoom ? "scale(1.9)" : "scale(1)" };
  const button = "rounded-lg px-3 py-1.5 text-[12px] font-semibold focus-visible:outline focus-visible:outline-2 focus-visible:outline-[#0E1317]";
  return (
    <figure>
      <div className="relative aspect-[4/3] overflow-hidden rounded-3xl bg-brand-500">
        {/* Fondo del video: formas planas, como los fondos de la app */}
        <svg viewBox="0 0 400 300" preserveAspectRatio="xMidYMid slice" className="absolute inset-0 h-full w-full" aria-hidden>
          <circle cx="350" cy="40" r="120" fill="#8DCF6E" />
          <circle cx="350" cy="40" r="66" fill="#85DDCB" />
          <path d="M0 210c70-50 130 30 210-10s120-20 190 10v90H0z" fill="#37AB93" />
          <path d="M0 255c90-40 150 25 230-5s120-5 170 10v40H0z" fill="#186656" />
        </svg>
        <div
          onClick={onClick}
          style={style}
          className="absolute inset-0 flex cursor-pointer items-center justify-center p-[8%] transition-transform duration-700 ease-[cubic-bezier(.3,1.25,.5,1)] motion-reduce:transition-none"
        >
          <div ref={windowRef} className="flex h-full w-full flex-col overflow-hidden rounded-xl bg-[#F2F5F4] shadow-[0_14px_36px_rgba(14,19,23,0.35)]">
            <div className="flex items-center gap-1.5 bg-[#DCE4E2] px-3 py-2.5" aria-hidden>
              <span className="h-2.5 w-2.5 rounded-full bg-[#C4544E]" />
              <span className="h-2.5 w-2.5 rounded-full bg-[#E4B45B]" />
              <span className="h-2.5 w-2.5 rounded-full bg-[#5FA657]" />
            </div>
            <div className="flex min-h-0 flex-1">
              <div className="hidden w-[24%] flex-col gap-2 bg-[#E8EEEC] p-3 sm:flex" aria-hidden>
                <span className="h-2.5 w-3/4 rounded-full bg-[#186656]" />
                <span className="h-2.5 w-full rounded-full bg-[#C6D2CF]" />
                <span className="h-2.5 w-2/3 rounded-full bg-[#C6D2CF]" />
                <span className="h-2.5 w-5/6 rounded-full bg-[#C6D2CF]" />
              </div>
              <div className="flex min-w-0 flex-1 flex-col justify-between p-4 text-[#0E1317]">
                <div className="flex items-center justify-between gap-2">
                  <span className="text-[13px] font-bold">Pedidos de hoy</span>
                  <button type="button" className={`${button} bg-[#186656] text-white`}>Nuevo pedido</button>
                </div>
                <div className="flex h-[38%] items-end gap-2" aria-hidden>
                  {[42, 60, 48, 78, 66, 96].map((h) => (
                    <span key={h} style={{ height: `${h}%` }} className="flex-1 rounded-md bg-[#85DDCB]" />
                  ))}
                </div>
                <div className="flex items-center justify-between gap-2">
                  <button type="button" className={`${button} bg-[#DCE4E2]`}>Exportar</button>
                  <button type="button" className={`${button} bg-[#DCE4E2]`}>Compartir</button>
                </div>
              </div>
            </div>
          </div>
        </div>
      </div>
      <figcaption className="mt-3 text-sm text-[#9AA7AA]">
        Haz clic en cualquier parte de la ventana. Geek Studio pone ese mismo acercamiento en tu video.
      </figcaption>
    </figure>
  );
}

const PLANS: { id: GeekStudioPlan; name: string; each: string; note: string }[] = [
  { id: "month", name: "Mensual", each: "al mes", note: "Para empezar hoy y cancelar cuando quieras." },
  { id: "year", name: "Anual", each: "al año", note: `Ahorras ${mxn(GEEKSTUDIO_PRICE.month * 12 - GEEKSTUDIO_PRICE.year)} frente a 12 meses sueltos.` },
];

/** Plan, condiciones completas del cobro y autorización expresa, juntos (LFPC art. 76 Bis). */
export function GeekStudioCheckout({ onSale, nextCharge, error }: { onSale: boolean; nextCharge: Record<GeekStudioPlan, string>; error?: string }) {
  const [plan, setPlan] = useState<GeekStudioPlan>("month");
  const busy = useNavigation().state !== "idle";
  const amount = mxn(GEEKSTUDIO_PRICE[plan]);
  const every = plan === "month" ? "cada mes" : "cada año";
  return (
    <Form method="post" className="grid gap-8 rounded-3xl border border-[#232D33] bg-[#141B20] p-5 sm:p-8 lg:grid-cols-2 lg:gap-12">
      <fieldset className="flex flex-col gap-3">
        <legend className="mb-4 text-lg font-semibold text-[#F2F5F4]">Elige cómo pagar</legend>
        {PLANS.map((p) => (
          <label
            key={p.id}
            className="flex cursor-pointer gap-4 rounded-2xl border border-[#2C3944] p-5 transition has-[:checked]:border-brand-500 has-[:checked]:bg-[#17302C] has-[:focus-visible]:outline has-[:focus-visible]:outline-2 has-[:focus-visible]:outline-offset-2 has-[:focus-visible]:outline-brand-500"
          >
            <input
              type="radio"
              name="plan"
              value={p.id}
              checked={plan === p.id}
              onChange={() => setPlan(p.id)}
              className="mt-1.5 h-4 w-4 border-[#7C8A8E] bg-transparent text-[#37AB93] focus:ring-0 focus:ring-offset-0"
            />
            <span>
              <span className="block font-semibold text-[#F2F5F4]">{p.name}</span>
              <span className="mt-1 block text-[#B7B9BA]">
                <strong className="text-3xl font-bold tracking-tight text-[#F2F5F4]">{mxn(GEEKSTUDIO_PRICE[p.id])}</strong> {p.each}
              </span>
              <span className="mt-1 block text-sm text-[#9AA7AA]">{p.note}</span>
            </span>
          </label>
        ))}
      </fieldset>

      <div className="flex flex-col">
        <h3 className="text-lg font-semibold text-[#F2F5F4]">Lo que vas a pagar</h3>
        <dl className="mt-4 divide-y divide-[#232D33] text-[15px]">
          {[
            ["Hoy", amount],
            [`Se renueva solo ${every}`, amount],
            ["Siguiente cobro", nextCharge[plan]],
          ].map(([k, v]) => (
            <div key={k} className="flex justify-between gap-4 py-2.5">
              <dt className="text-[#B7B9BA]">{k}</dt>
              <dd className="shrink-0 text-right font-semibold text-[#F2F5F4]">{v}</dd>
            </div>
          ))}
        </dl>
        <p className="mt-3 text-sm leading-relaxed text-[#B7B9BA]">
          Te avisamos por correo 7 días antes de cada cobro. Cancelas desde «Administrar mi plan», en esta página, y sigues
          grabando hasta que termine lo que ya pagaste. Lo pagado no se devuelve.
        </p>
        {onSale && (
          <label className="mt-5 flex cursor-pointer gap-3 text-sm leading-relaxed text-[#D9E0DE]">
            <input type="checkbox" name="accept" required className="mt-1 h-4 w-4 shrink-0 rounded border-[#7C8A8E] bg-transparent text-[#37AB93] focus:ring-2 focus:ring-brand-500 focus:ring-offset-0" />
            <span>
              Autorizo el cobro de {amount} hoy y {every} a mi tarjeta, hasta que cancele.
            </span>
          </label>
        )}
        {error && (
          <p role="alert" className="mt-4 rounded-xl bg-[#3A1F1E] px-4 py-3 text-sm text-[#F4C7C4]">
            {error}
          </p>
        )}
        <button className={`${geekStudioCta} mt-6 w-full`} disabled={!onSale || busy}>
          {!onSale ? "Muy pronto" : busy ? "Abriendo el pago…" : `Pagar ${amount}`}
        </button>
        <p className="mt-3 text-center text-sm text-[#9AA7AA]">
          {onSale ? "Pagas con tarjeta en Stripe. No necesitas crear una cuenta." : "La venta de Geek Studio abre muy pronto."}
        </p>
      </div>
    </Form>
  );
}

/** Pantalla de una sola tarea: gracias, cuenta y oferta. */
export function GeekStudioPanel({ title, children }: { title: string; children: ReactNode }) {
  return (
    <main className="min-h-screen bg-background px-5 pb-20 pt-28 text-[#D9E0DE] sm:pt-36">
      <div className="mx-auto w-full max-w-[560px]">
        <h1 className="text-3xl font-bold leading-tight tracking-tight text-[#F2F5F4] sm:text-4xl">{title}</h1>
        <div className="mt-6 space-y-5 text-[17px] leading-relaxed">{children}</div>
      </div>
    </main>
  );
}

/** Pide la clave cuando falta o no existe. */
export function KeyForm({ action, tried }: { action: string; tried: boolean }) {
  return (
    <>
      <p>
        {tried
          ? "No encontramos esa clave. Cópiala completa del correo «Tu clave de Geek Studio» y pégala aquí."
          : "Pega tu clave de Geek Studio. Está en el correo «Tu clave de Geek Studio» que te mandamos al comprar."}
      </p>
      <Form method="get" action={action} reloadDocument className="flex flex-col gap-3">
        <label htmlFor="key" className="text-sm font-semibold text-[#F2F5F4]">
          Tu clave
        </label>
        <input
          id="key"
          name="key"
          required
          autoComplete="off"
          spellCheck={false}
          placeholder="GEEK-XXXX-XXXX-XXXX-XXXX"
          className="h-12 rounded-xl border border-[#2C3944] bg-[#141B20] px-4 text-[#F2F5F4] placeholder:text-[#7C8A8E] focus:border-brand-500 focus:ring-brand-500"
        />
        <button className={geekStudioCta}>Continuar</button>
      </Form>
      <p className="text-sm text-[#9AA7AA]">
        ¿Perdiste el correo? Escríbenos a{" "}
        <a className={geekStudioLink} href="mailto:brenda@fixter.org?subject=Mi%20clave%20de%20Geek%20Studio">
          brenda@fixter.org
        </a>{" "}
        desde el correo con el que compraste.
      </p>
    </>
  );
}

/** Hero de Geek Studio para la home. Va primero (`h1` y hueco del menú fijo); la landing completa es `/geekstudio`. */
export function GeekStudioHomeHero() {
  return (
    <section id="geekstudio" className="w-full bg-background px-4 pb-20 pt-32 text-[#D9E0DE] md:px-10 md:pt-40">
      <div className="mx-auto grid max-w-7xl items-center gap-12 lg:grid-cols-[1fr_1.05fr]">
        <div>
          <p className="text-lg font-semibold text-brand-500">Geek Studio, la app para Mac de FixterGeek</p>
          <h1 className="mt-2 text-4xl font-bold !leading-tight tracking-tight text-white [text-wrap:balance] md:text-5xl">
            ¿Grabas las ventanas de tu Mac para enseñar o vender?
          </h1>
          <p className="mt-5 max-w-[46ch] text-lg text-colorParagraph">
            Geek Studio graba la ventana que elijas. Tu video sale con acercamientos en cada clic, cursor suave y fondo, y lo cortas borrando palabras.
          </p>
          <div className="mt-7 flex flex-wrap items-center gap-x-6 gap-y-4">
            <a href="/geekstudio" className={geekStudioCta}>
              Conoce Geek Studio
            </a>
            <span className="text-colorCaption">Muy pronto, desde {mxn(GEEKSTUDIO_PRICE.month)} al mes</span>
          </div>
        </div>
        <ZoomDemo />
      </div>
    </section>
  );
}

// Piezas de Geek Studio: el hero de la home, el formulario de pago y el marco de las pantallas chicas.
import { useState, type ReactNode } from "react";
import { Form, Link, useNavigation } from "react-router";
import icono from "~/assets/geekstudio/icono.webp";
import yivi from "~/assets/yivi/yivi.svg";
import { BeforeAfter } from "~/components/geekstudio/GeekStudioDemos";
import { recordClick } from "~/lib/clicks";
import { GEEKSTUDIO_PRICE, mxn, type GeekStudioPlan } from "~/lib/geekstudio";

export const geekStudioCta =
  "inline-flex min-h-12 items-center justify-center rounded-full bg-brand-500 px-7 py-2 text-center text-[15px] font-semibold text-background transition hover:bg-brand-100 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-brand-500 disabled:cursor-not-allowed disabled:bg-[#232D33] disabled:text-[#7C8A8E]";
export const geekStudioCtaQuiet =
  "inline-flex min-h-12 items-center justify-center rounded-full border border-brand-500/60 px-7 py-2 text-center text-[15px] font-semibold text-brand-500 transition hover:bg-brand-500/10 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-brand-500";
export const geekStudioLink = "text-brand-500 underline underline-offset-4 hover:text-brand-100";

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
export function GeekStudioHomeHero({ onSale }: { onSale: boolean }) {
  return (
    <section id="geekstudio" className="w-full overflow-hidden bg-background px-4 pb-24 pt-32 text-[#D9E0DE] md:px-10 md:pt-36">
      <div className="mx-auto max-w-3xl text-center">
        <div className="flex items-center justify-center gap-4 text-left">
          <img src={icono} alt="" width={64} height={64} className="h-16 w-16 shrink-0" />
          <div>
            <p className="font-semibold leading-snug text-brand-500 md:text-lg">Geek Studio, la app para Mac de FixterGeek</p>
            {onSale && (
              <a
                href="/geekstudio#precio"
                className="inline-block py-1.5 text-sm text-colorParagraph underline decoration-[#7C8A8E] underline-offset-4 transition hover:text-white focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand-500"
              >
                Descárgala para tu Mac
              </a>
            )}
          </div>
        </div>
        <h1 className="mt-6 text-4xl font-bold !leading-[1.08] tracking-tight text-white [text-wrap:balance] md:text-6xl">
          ¿Grabas las ventanas de tu Mac para enseñar o vender?
        </h1>
        <p className="mx-auto mt-5 max-w-[52ch] text-lg text-colorParagraph [text-wrap:balance]">
          Grabas tu ventana una vez. Geek Studio acerca la imagen en cada clic, agranda el cursor, le pone fondo 3D y escribe los subtítulos.
        </p>
        <div className="mt-7 flex flex-wrap items-center justify-center gap-x-6 gap-y-4">
          <a href="/geekstudio" onClick={() => recordClick("geekstudio-hero")} className={geekStudioCta}>
            Conoce Geek Studio
          </a>
          <span className="text-colorCaption">
            {onSale ? "Desde" : "Muy pronto, desde"} {mxn(GEEKSTUDIO_PRICE.month)} al mes
          </span>
        </div>
        {/* Salida para quien no graba su pantalla. Va sin botón: el principal de este hero es Geek Studio. */}
        <Link
          to="/yivi"
          onClick={() => recordClick("yivi-linea")}
          className="group mt-5 inline-flex min-h-11 items-center gap-2 rounded-full text-left text-[15px] text-colorParagraph transition hover:text-white focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-brand-500"
        >
          <img src={yivi} alt="" width={44} height={44} className="-my-2 w-11 shrink-0 transition-transform duration-300 group-hover:-translate-y-1 motion-reduce:transition-none" />
          <span>
            ¿No tienes qué grabar? <span className="inline-block text-brand-500 underline underline-offset-4">Yivi crea tu video</span>
          </span>
        </Link>
      </div>
      <div className="mx-auto mt-12 max-w-[1080px]">
        <BeforeAfter />
      </div>
    </section>
  );
}

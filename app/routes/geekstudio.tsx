// `/geekstudio`: venta de Geek Studio, la app de Mac para grabar ventanas. La venta se prende con
// `GEEKSTUDIO_ON_SALE=1`; apagada, el botón dice «Muy pronto» y el servidor rechaza el cobro.
import { data, redirect, useActionData, useLoaderData, type ActionFunctionArgs } from "react-router";
import icono from "~/assets/geekstudio/icono.webp";
import { Footer } from "~/components/Footer";
import { CameraTour } from "~/components/geekstudio/CameraTour";
import { CaptureTiles } from "~/components/geekstudio/CaptureTiles";
import { GeekStudioCheckout, geekStudioCta, geekStudioCtaQuiet, geekStudioLink } from "~/components/geekstudio/GeekStudioBlocks";
import { BackdropDemo, BeforeAfter, WordCutDemo } from "~/components/geekstudio/GeekStudioDemos";
import { PublishDemo } from "~/components/geekstudio/PublishDemo";
import { RoomPreview } from "~/components/live/LiveBlocks";
import { createGeekStudioCheckout, geekStudioDownloadUrl, geekStudioOnSale } from "~/.server/services/geekstudio.server";
import { addMonths, GEEKSTUDIO_PRICE, isGeekStudioPlan, longDate, mxn } from "~/lib/geekstudio";
import getMetaTags from "~/utils/getMetaTags";

const PAGE_URL = "https://www.fixtergeek.com/geekstudio";
const DESCRIPTION = `App para Mac que graba una sola ventana y te entrega el video con acercamientos en cada clic, cursor suave y fondo. ${mxn(GEEKSTUDIO_PRICE.month)} al mes o ${mxn(GEEKSTUDIO_PRICE.year)} al año.`;

export const meta = () =>
  getMetaTags({
    title: "Geek Studio: graba las ventanas de tu Mac con zooms automáticos | FixterGeek",
    description: DESCRIPTION,
    url: PAGE_URL,
    keywords: "grabar ventana en mac, grabar demo de software, zoom automático en video, grabador de pantalla para mac",
  });

export const loader = () => {
  const now = new Date();
  return data({
    onSale: geekStudioOnSale(),
    download: geekStudioDownloadUrl(),
    nextCharge: { month: longDate(addMonths(now, 1)), year: longDate(addMonths(now, 12)) },
  });
};

export const action = async ({ request }: ActionFunctionArgs) => {
  if (!geekStudioOnSale()) return data({ error: "La venta de Geek Studio todavía no abre." }, { status: 403 });
  const form = await request.formData();
  const plan = form.get("plan");
  if (!isGeekStudioPlan(plan)) return data({ error: "Elige el plan mensual o el anual." }, { status: 400 });
  if (form.get("accept") !== "on") return data({ error: "Marca la casilla que autoriza el cobro para continuar." }, { status: 400 });
  const url = await createGeekStudioCheckout(plan).catch((e) => {
    console.error("[geekstudio] checkout:", e instanceof Error ? e.message : e);
    return null;
  });
  if (!url) return data({ error: "No pudimos abrir el pago. Intenta de nuevo en un minuto." }, { status: 502 });
  throw redirect(url);
};

const wrap = "mx-auto w-full max-w-[1160px] px-5";
const lead = "mt-4 max-w-[46ch] text-lg leading-relaxed text-[#B7B9BA]";
const h2 = "text-balance text-[2rem] font-bold leading-[1.1] tracking-tight text-[#F2F5F4] sm:text-5xl";

const faqs = [
  {
    q: "¿Qué Mac necesito?",
    a: "Una Mac con macOS 15 (Sequoia) o más reciente. Sirve en Macs Intel y Apple. Cortar borrando palabras y poner subtítulos necesita chip Apple (M1 o posterior). La primera vez, macOS te pide permiso para grabar la pantalla.",
  },
  {
    q: "¿Cómo cancelo?",
    a: "Entra a «Administrar mi plan», al final de los precios, con la clave que te llegó por correo. También viene la liga en cada aviso de cobro. Cancelas ahí mismo y sigues grabando hasta que termine lo que ya pagaste.",
  },
  {
    q: "¿Me devuelven lo que ya pagué?",
    a: `No hay devoluciones ni prueba gratis. Si quieres conocer Geek Studio antes de pagar el año, empieza con un mes por ${mxn(GEEKSTUDIO_PRICE.month)}.`,
  },
  {
    q: "¿Qué pasa con mis videos si dejo de pagar?",
    a: "Siguen siendo tuyos. Puedes abrir, editar y exportar lo que ya grabaste. Para grabar videos nuevos necesitas un plan activo.",
  },
  {
    q: "¿Mi grabación se sube a algún lado?",
    a: "Sólo cuando tú presionas «Publicar». A YouTube se manda directo desde tu Mac. Para Facebook subimos una copia temporal, que se borra después de publicarse. Los cortes, el texto y los subtítulos se hacen en tu Mac. La primera vez que pides el texto, Geek Studio descarga un modelo de voz de 220 MB.",
  },
  {
    q: "¿Guarda lo que escribo en el teclado?",
    a: "No. Si prendes el botón de teclado, Geek Studio muestra tus atajos, como ⌘S, y las teclas Esc, Tab y Enter de la app que grabas. Las letras y las contraseñas nunca se guardan.",
  },
  {
    q: "¿Graba mi cámara o el sonido de la computadora?",
    a: "Sí, si los prendes en la barra. Geek Studio graba tu cámara, tu micrófono y el sonido de la app que elegiste. El sonido de tus otras apps queda fuera.",
  },
];

export default function GeekStudioLanding() {
  const { onSale, download, nextCharge } = useLoaderData<typeof loader>();
  const error = useActionData<typeof action>()?.error;
  return (
    <main className="bg-background text-[#D9E0DE]">
      <section className="overflow-hidden pb-20 pt-24 sm:pt-32">
        <div className={wrap}>
          <p className="flex items-center gap-3 text-lg font-semibold text-[#F2F5F4]">
            <img src={icono} alt="" width={48} height={48} className="h-12 w-12" />
            Geek Studio para Mac
          </p>
          <div className="mt-5 grid gap-x-14 gap-y-6 lg:grid-cols-[1.45fr_1fr] lg:items-end">
            <h1 className="text-balance text-[2.5rem] font-bold leading-[1.03] tracking-[-0.03em] text-[#F2F5F4] sm:text-6xl lg:text-[4.25rem]">
              ¿Grabas las ventanas de tu Mac para enseñar o vender?
            </h1>
            <div>
              <p className="max-w-[46ch] text-lg leading-relaxed text-[#B7B9BA]">
                Grabas tu ventana una vez. Geek Studio acerca la imagen en cada clic, agranda el cursor, le pone fondo 3D y escribe los subtítulos.
              </p>
              <div className="mt-6 flex flex-wrap items-center gap-x-5 gap-y-3">
                {/* Aparece cuando existe el instalador público (`GEEKSTUDIO_DOWNLOAD_URL`). */}
                {download && (
                  <a href={download} className={geekStudioCta}>
                    Descargar para Mac
                  </a>
                )}
                <a href="#precio" className={download ? geekStudioCtaQuiet : geekStudioCta}>
                  {onSale ? "Comprar Geek Studio" : "Ver precios"}
                </a>
                <span className="text-[#B7B9BA]">
                  {onSale ? `Desde ${mxn(GEEKSTUDIO_PRICE.month)} al mes` : `Muy pronto, desde ${mxn(GEEKSTUDIO_PRICE.month)} al mes`}
                </span>
              </div>
            </div>
          </div>
          <div className="mt-10 sm:mt-14">
            <BeforeAfter />
            <div className="mt-4 flex flex-wrap justify-between gap-x-8 gap-y-3 text-[#9AA7AA]">
              <p>Arrastra la línea para comparar. Es la misma grabación, exportada desde Geek Studio.</p>
              {!download && (
                <p>
                  ¿Eres tester?{" "}
                  <a href="/geekstudio/testers" className={geekStudioLink}>
                    Descarga Geek Studio con tu código
                  </a>
                </p>
              )}
            </div>
          </div>
        </div>
      </section>

      <section className="py-16 sm:py-24">
        <div className={`${wrap} grid items-center gap-x-16 gap-y-9 lg:grid-cols-[1fr_1.25fr]`}>
          <div>
            <h2 className={h2}>Corta el video borrando palabras</h2>
            <p className={lead}>Geek Studio escribe lo que dijiste. Haz clic en una palabra y ese pedazo sale del video.</p>
          </div>
          <div className="min-w-0 rounded-3xl bg-[#151D23] p-5 sm:p-9">
            <WordCutDemo />
          </div>
        </div>
      </section>

      {/* Sin `overflow` aquí: rompería la captura fija del recorrido. */}
      <section className="py-16 sm:py-24">
        <div className={wrap}>
          <h2 className={`${h2} mb-6 max-w-[18ch] lg:mb-0`}>Terminas de grabar y ya tienes tu video</h2>
          <CameraTour />
        </div>
      </section>

      <section className="py-16 sm:py-24">
        <div className={`${wrap} grid items-center gap-x-16 gap-y-9 lg:grid-cols-[1.5fr_1fr]`}>
          <div className="lg:order-2">
            <h2 className={h2}>Un video para cada red</h2>
            <p className={lead}>Elige entre 18 fondos 3D y saca la misma grabación horizontal, vertical o cuadrada.</p>
          </div>
          <div className="min-w-0 rounded-3xl bg-[#151D23] p-5 sm:p-8">
            <BackdropDemo />
          </div>
        </div>
      </section>

      <section className="py-16 sm:py-24">
        <div className={wrap}>
          <h2 className={`${h2} mb-10 max-w-[20ch]`}>Graba lo que quieres enseñar y nada más</h2>
          <CaptureTiles />
        </div>
      </section>

      <section className="py-16 sm:py-24">
        <div className={`${wrap} grid items-center gap-x-16 gap-y-10 lg:grid-cols-[1fr_1.1fr]`}>
          <div>
            <h2 className={h2}>Publica en YouTube y Facebook desde la app</h2>
            <p className={lead}>Escribes el título, eliges dónde sale y presionas «Publicar». Al terminar recibes la liga para compartirlo.</p>
            <p className="mt-4 max-w-[46ch] leading-relaxed text-[#9AA7AA]">
              En YouTube también puedes dejarlo sólo para quien tenga la liga. Facebook permite publicar en Páginas, no en perfiles personales.
            </p>
          </div>
          <PublishDemo />
        </div>
      </section>

      {/* La de Mac graba y edita; transmitir sólo lo hace la web. */}
      <section className="py-16 sm:py-24">
        <div className={`${wrap} grid items-center gap-x-16 gap-y-10 lg:grid-cols-[1.05fr_1fr]`}>
          <div className="min-w-0 lg:order-2">
            <h2 className={h2}>¿Das eventos en vivo? Transmite desde tu navegador</h2>
            <p className={lead}>
              Abres una sala, invitas a tus participantes con una liga y el evento sale en tu canal de YouTube. Es otro servicio de FixterGeek y se paga por separado.
            </p>
            <a href="/en-vivo" className={`${geekStudioCtaQuiet} mt-7`}>
              Conoce la sala en vivo
            </a>
          </div>
          <RoomPreview />
        </div>
      </section>

      <section id="precio" className="scroll-mt-16 py-16 sm:py-24">
        <div className={wrap}>
          <h2 className={h2}>Paga por mes o por año</h2>
          <p className="mb-8 mt-3 max-w-[60ch] text-[#B7B9BA]">Los dos planes traen la app completa.</p>
          <GeekStudioCheckout onSale={onSale} nextCharge={nextCharge} error={error} />
          {onSale && (
            <p className="mt-6 text-[#B7B9BA]">
              ¿Ya tienes Geek Studio?{" "}
              <a href="/geekstudio/cuenta" className={geekStudioLink}>
                Administrar mi plan
              </a>
            </p>
          )}
        </div>
      </section>

      <section className="pb-24 pt-8">
        <div className={`${wrap} grid gap-8 lg:grid-cols-[1fr_1.9fr]`}>
          <h2 className={h2}>Antes de comprar</h2>
          <div className="border-t border-[#232D33] lg:border-t-0">
            {faqs.map((f) => (
              <details key={f.q} className="group border-b border-[#232D33]">
                <summary className="flex cursor-pointer list-none items-center justify-between gap-4 py-5 text-lg font-semibold text-[#F2F5F4] focus-visible:outline focus-visible:outline-2 focus-visible:outline-brand-500 [&::-webkit-details-marker]:hidden">
                  {f.q}
                  <span className="text-xl text-[#7C8A8E] transition-transform group-open:rotate-45" aria-hidden>
                    +
                  </span>
                </summary>
                <p className="max-w-[62ch] pb-5 leading-relaxed text-[#B7B9BA]">{f.a}</p>
              </details>
            ))}
          </div>
        </div>
      </section>
      <Footer />
    </main>
  );
}

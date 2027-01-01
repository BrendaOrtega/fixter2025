// `/geekstudio`: venta de Geek Studio, la app de Mac para grabar ventanas. La venta se prende con
// `GEEKSTUDIO_ON_SALE=1`; apagada, el botón dice «Muy pronto» y el servidor rechaza el cobro.
import { data, redirect, useActionData, useLoaderData, type ActionFunctionArgs } from "react-router";
import { Footer } from "~/components/Footer";
import { GeekStudioCheckout, geekStudioCta, geekStudioCtaQuiet, geekStudioLink } from "~/components/geekstudio/GeekStudioBlocks";
import { BackdropDemo, BeforeAfter, WordCutDemo } from "~/components/geekstudio/GeekStudioDemos";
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

const wrap = "mx-auto w-full max-w-[1080px] px-5";
const card = "min-w-0 rounded-[28px] border border-[#232D33] bg-[#141B20] p-6 sm:p-9";
const cardTitle = "text-2xl font-bold tracking-tight text-[#F2F5F4] sm:text-3xl";
const h2 = "text-3xl font-bold leading-tight tracking-tight text-[#F2F5F4] sm:text-4xl";

// Lo que ya se ve en las demostraciones no se repite aquí.
const features = [
  { title: "Graba sólo la ventana que eliges", body: "Tus notificaciones y tus otras apps quedan fuera del video, aunque otra ventana la tape." },
  { title: "Te acerca a donde haces clic", body: "La cámara sigue a tu cursor. Si quieres otro encuadre, arrastras un recuadro y listo." },
  { title: "Graba tu cara, tu voz y el sonido de la app", body: "Tu cámara queda en un círculo que después mueves, agrandas o escondes." },
  { title: "Subtitula lo que dices", body: "Salen de tu propia voz, en tres estilos. Si cortas una palabra, el subtítulo cambia." },
  { title: "Muestra tus atajos de teclado", body: "Tus alumnos ven cuando presionas ⌘S. Lo que escribes y tus contraseñas nunca se guardan." },
  { title: "Exporta hasta en 4K", body: "Eliges resolución, 30 o 60 cuadros por segundo y calidad. También aceleras un pedazo hasta 5 veces." },
];

const faqs = [
  {
    q: "¿Qué Mac necesito?",
    a: "Una Mac con macOS 15 (Sequoia) o más reciente. La primera vez, macOS te pide permiso para grabar la pantalla.",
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
    a: "Sólo cuando tú presionas «Publicar». A YouTube se manda directo desde tu Mac. Para Facebook subimos una copia temporal, que se borra después de publicarse. Los cortes, el texto y los subtítulos se hacen en tu Mac. La primera vez que pides el texto, Geek Studio descarga un modelo de voz de 220 MB. Esa función necesita una Mac con chip Apple (M1 o posterior).",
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

/** Captura real de la app; el recuadro reserva su lugar mientras carga. */
function Shot({ src, alt, width, height, className = "" }: { src: string; alt: string; width: number; height: number; className?: string }) {
  return (
    <img
      src={src}
      alt={alt}
      width={width}
      height={height}
      loading="lazy"
      style={{ aspectRatio: `${width} / ${height}` }}
      className={`h-auto w-full rounded-2xl border border-[#232D33] bg-[#141B20] object-cover text-sm text-[#7C8A8E] ${className}`}
    />
  );
}

export default function GeekStudioLanding() {
  const { onSale, download, nextCharge } = useLoaderData<typeof loader>();
  const error = useActionData<typeof action>()?.error;
  return (
    <main className="bg-background text-[#D9E0DE]">
      <section className="overflow-hidden pb-24 pt-28 sm:pt-36">
        <div className={wrap}>
          <div className="mx-auto max-w-3xl text-center">
            <img src="/geekstudio-app/icono.png" alt="" width={72} height={72} className="mx-auto mb-5 h-[72px] w-[72px]" />
            <p className="text-lg font-semibold text-brand-500">Geek Studio, el grabador para Mac de FixterGeek</p>
            <h1 className="mt-3 text-balance text-[2.5rem] font-bold leading-[1.05] tracking-tight text-[#F2F5F4] sm:text-6xl">
              ¿Grabas las ventanas de tu Mac para enseñar o vender?
            </h1>
            <p className="mx-auto mt-6 max-w-[52ch] text-balance text-lg leading-relaxed text-[#B7B9BA]">
              Grabas tu ventana una vez. Geek Studio acerca la imagen en cada clic, agranda el cursor, le pone fondo 3D y escribe los subtítulos.
            </p>
            <div className="mt-8 flex flex-wrap items-center justify-center gap-x-6 gap-y-4">
              {/* Aparece cuando existe el instalador público (`GEEKSTUDIO_DOWNLOAD_URL`). */}
              {download && (
                <a href={download} className={geekStudioCta}>
                  Descargar para Mac
                </a>
              )}
              <a href="#precio" className={onSale && !download ? geekStudioCta : geekStudioCtaQuiet}>
                {onSale ? "Comprar Geek Studio" : "Ver precios"}
              </a>
              <span className="text-[#B7B9BA]">
                {onSale ? `Desde ${mxn(GEEKSTUDIO_PRICE.month)} al mes` : `Muy pronto, desde ${mxn(GEEKSTUDIO_PRICE.month)} al mes`}
              </span>
            </div>
            {!download && (
              <p className="mt-5">
                ¿Tienes un código de tester?{" "}
                <a href="/geekstudio/testers" className={geekStudioLink}>
                  Descarga la versión de prueba
                </a>
              </p>
            )}
          </div>
          <div className="mt-14">
            <BeforeAfter />
            <p className="mt-4 text-center text-sm text-[#9AA7AA]">Arrastra la línea para comparar. Es la misma grabación, exportada desde Geek Studio.</p>
          </div>
        </div>
      </section>

      <section className="pb-24">
        <div className={`${wrap} grid gap-6 lg:grid-cols-2`}>
          <article className={card}>
            <h2 className={cardTitle}>Corta el video borrando palabras</h2>
            <p className="mb-7 mt-2 text-lg leading-relaxed text-[#B7B9BA]">Geek Studio escribe lo que dijiste. Haz clic en una palabra y ese pedazo sale del video.</p>
            <WordCutDemo />
          </article>
          <article className={card}>
            <h2 className={cardTitle}>Un video para cada red</h2>
            <p className="mb-7 mt-2 text-lg leading-relaxed text-[#B7B9BA]">Elige entre 18 fondos 3D y saca la misma grabación horizontal, vertical o cuadrada.</p>
            <BackdropDemo />
          </article>
        </div>
      </section>

      <section className="border-t border-[#232D33] py-24">
        <div className={wrap}>
          <h2 className={`${h2} mx-auto max-w-[22ch] text-balance text-center`}>Terminas de grabar y ya tienes tu video</h2>
          <p className="mx-auto mt-4 max-w-[54ch] text-balance text-center text-lg leading-relaxed text-[#B7B9BA]">
            El editor se abre con los acercamientos puestos. Todo se hace en tu Mac, y tu video sale de ahí hasta que tú lo publicas.
          </p>
          <Shot src="/geekstudio-app/editor.jpg?v=2" alt="Editor de Geek Studio con la vista previa del video, los fondos y la línea de tiempo con cortes y acercamientos" width={1600} height={1000} className="mt-12 shadow-[0_40px_90px_-20px_rgba(0,0,0,0.75)]" />
          <dl className="mt-14 grid gap-x-10 gap-y-9 sm:grid-cols-2 lg:grid-cols-3">
            {features.map((f) => (
              <div key={f.title}>
                <dt className="text-lg font-semibold text-[#F2F5F4]">{f.title}</dt>
                <dd className="mt-1.5 leading-relaxed text-[#B7B9BA]">{f.body}</dd>
              </div>
            ))}
          </dl>
        </div>
      </section>

      <section className="border-t border-[#232D33] py-24">
        <div className={`${wrap} grid items-center gap-12 lg:grid-cols-[1fr_1.05fr]`}>
          <div>
            <h2 className={h2}>Publícalo en tu canal y en tu Página</h2>
            <p className="mt-4 max-w-[46ch] text-lg leading-relaxed text-[#B7B9BA]">
              Escribes el título, eliges YouTube, Facebook o los dos y presionas «Publicar». Tu video sale para todo el mundo y recibes la liga para compartirlo.
            </p>
            <p className="mt-4 max-w-[46ch] leading-relaxed text-[#9AA7AA]">En YouTube también puedes dejarlo sólo para quien tenga la liga. Facebook permite publicar en Páginas, no en perfiles personales.</p>
          </div>
          <img src="/geekstudio-app/publicar.jpg" alt="Hoja «Publicar» de Geek Studio con título, un canal de YouTube y una Página de Facebook" width={1280} height={1180} loading="lazy" className="h-auto w-full rounded-2xl border border-white/10" />
        </div>
      </section>

      {/* La de Mac graba y edita; transmitir sólo lo hace la web. */}
      <section className="border-t border-[#232D33] py-20">
        <div className={`${wrap} grid items-center gap-12 lg:grid-cols-[1.05fr_1fr]`}>
          <RoomPreview />
          <div>
            <h2 className={h2}>Transmite a YouTube desde tu navegador</h2>
            <p className="mt-4 max-w-[46ch] text-lg leading-relaxed text-[#B7B9BA]">
              Para dar tu evento en vivo no instalas nada. Abres una sala, invitas a tus participantes con una liga y sale en tu canal. Se paga por separado.
            </p>
            <a href="/en-vivo" className={`${geekStudioCtaQuiet} mt-8`}>
              Conoce la sala en vivo
            </a>
          </div>
        </div>
      </section>

      <section id="precio" className="scroll-mt-20 border-t border-[#232D33] py-20">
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

      <section className="border-t border-[#232D33] py-20">
        <div className={`${wrap} grid gap-8 lg:grid-cols-[1fr_1.9fr]`}>
          <h2 className={h2}>Antes de comprar</h2>
          <div className="border-t border-[#232D33] lg:border-t-0">
            {faqs.map((f) => (
              <details key={f.q} className="group border-b border-[#232D33]">
                <summary className="flex cursor-pointer list-none items-center justify-between gap-4 py-4 text-lg font-semibold text-[#F2F5F4] focus-visible:outline focus-visible:outline-2 focus-visible:outline-brand-500 [&::-webkit-details-marker]:hidden">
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

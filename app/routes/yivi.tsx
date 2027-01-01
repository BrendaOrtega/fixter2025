// `/yivi`: escaparate de Yivi, la agente de Ghosty Video. Ocupa el lugar de la guía `/integraciones`, que redirige aquí.
// Lo que hace y lo que cuesta sale de https://video.ghosty.studio/llms.txt; si cambia allá, se cambia aquí.
import tira from "~/assets/yivi/tira.webp";
import { Footer } from "~/components/Footer";
import { geekStudioCta, geekStudioLink } from "~/components/geekstudio/GeekStudioBlocks";
import { useInView } from "~/components/geekstudio/useInView";
import { Yivi } from "~/components/yivi/Yivi";
import { YiviShowcase } from "~/components/yivi/YiviShowcase";
import getMetaTags from "~/utils/getMetaTags";

const APP = "https://video.ghosty.studio/?utm_source=fixtergeek&utm_medium=yivi";
const PRICES = "https://video.ghosty.studio/anuncios-con-ia?utm_source=fixtergeek&utm_medium=yivi";

export const meta = () =>
  getMetaTags({
    title: "Yivi, la agente de IA que hace videos | FixterGeek",
    description:
      "Yivi es nuestra agente más avanzada: le cuentas tu idea y ella escribe la historia, la dibuja, la anima y le pone voz y música. Desde $199 MXN por video.",
    url: "https://www.fixtergeek.com/yivi",
    image: "https://www.fixtergeek.com/og/yivi.jpg",
    imageWidth: 1200,
    imageHeight: 630,
    imageAlt: "Yivi junto a tres videos que hizo",
    keywords: "agente de ia para video, hacer videos con ia, yivi, ghosty video, videos animados para negocios",
  });

const wrap = "mx-auto w-full max-w-[1160px] px-5";
const h2 = "text-balance text-[2rem] font-bold leading-[1.1] tracking-tight text-[#F2F5F4] sm:text-5xl";

const steps = [
  { title: "Te propone la historia", body: "Te enseña dos ideas en carteles y te dice cuál haría ella." },
  { title: "Prueba que se entienda", body: "La lee alguien que no sabe nada del tema. La frase que confunde se cambia." },
  { title: "Arma el video", body: "Dibuja, anima y acomoda la voz, la música y los efectos, escena por escena." },
  { title: "Lo mira y lo corrige", body: "Saca cuadros del video, los revisa y arregla lo que quedó mal." },
];

const more = [
  ["Cambios", "Le escribes «pon el precio más grande» y lo cambia. También puedes tocar algo del video y decirle «esto»."],
  ["Tu marca", "Subes tu logo, tus fotos o la liga de tu página, y usa tus colores y tus datos."],
  ["Voces", "La voz de Santa es gratis. Hay otras 116, 33 de ellas mexicanas."],
  ["Tu equipo", "Invitas con una liga y decides quién sólo mira y quién también pide cambios."],
  ["Tus redes", "Publica o programa en YouTube, Facebook y LinkedIn cuando tú se lo pides."],
  ["Su límite", "Hace animación: dibujo, papel, letras y 3D. No graba con cámara."],
];

const CSS = `
.yv-pass{animation:yv-pass 9s cubic-bezier(.6,0,.3,1) infinite alternate;animation-play-state:paused}
.yv-strip[data-on=true] .yv-pass{animation-play-state:running}
@keyframes yv-pass{0%,8%{left:0}20%,28%{left:16.667%}40%,48%{left:33.333%}58%,66%{left:50%}76%,82%{left:66.667%}94%,100%{left:83.333%}}
@media (prefers-reduced-motion:reduce){.yv-pass{animation:none}}
`;

/** Yivi pasa cuadro por cuadro sobre un video suyo. */
function ReviewStrip() {
  const [ref, inView] = useInView<HTMLDivElement>(0.3);
  return (
    <div ref={ref} data-on={inView} className="yv-strip relative mt-24 sm:mt-32" aria-hidden="true">
      <style>{CSS}</style>
      <img src={tira} alt="" width={1800} height={533} loading="lazy" className="w-full rounded-xl opacity-50 sm:rounded-3xl" />
      <div className="yv-pass absolute inset-y-0 w-1/6">
        <div className="absolute inset-0 rounded-lg ring-2 ring-brand-500 sm:rounded-2xl sm:ring-4" />
        <Yivi mood="search" className="absolute -top-16 left-1/2 w-24 -translate-x-1/2 sm:-top-32 sm:w-44" />
      </div>
    </div>
  );
}

export default function YiviPage() {
  return (
    <>
      <main className="overflow-hidden bg-background text-[#D9E0DE]">
        <section className="pb-20 pt-28 sm:pb-28 sm:pt-36">
          <div className={`${wrap} grid items-center gap-x-12 gap-y-24 lg:grid-cols-[1fr_600px]`}>
            <div>
              <h1 className="text-balance text-[2.6rem] font-bold leading-[1.03] tracking-[-0.03em] text-[#F2F5F4] sm:text-6xl">
                ¿Tienes algo que contar y no sabes hacer video?
              </h1>
              <p className="mt-6 max-w-[44ch] text-lg leading-relaxed text-[#B7B9BA]">
                Platícaselo a Yivi, nuestra agente más avanzada. Ella escribe la historia, la dibuja, la anima y le pone voz y música.
              </p>
              <div className="mt-8 flex flex-wrap items-center gap-x-5 gap-y-3">
                <a href={APP} target="_blank" rel="noopener" className={geekStudioCta}>
                  Hacer mi video
                </a>
                <span className="text-[#B7B9BA]">Desde $199 MXN por video</span>
              </div>
            </div>
            <YiviShowcase />
          </div>
        </section>

        <section className="bg-[#141B20] py-20 sm:py-28">
          <div className={wrap}>
            <h2 className={`${h2} max-w-[18ch]`}>Yivi revisa su propio video antes de dártelo</h2>
            <p className="mt-5 max-w-[56ch] text-lg leading-relaxed text-[#B7B9BA]">
              Por eso es la más avanzada de nuestros agentes: lleva el trabajo completo, desde la historia hasta la última corrección.
            </p>
            <ReviewStrip />
            <ol className="mt-10 grid gap-x-8 gap-y-8 sm:grid-cols-2 lg:grid-cols-4">
              {steps.map((s, i) => (
                <li key={s.title}>
                  <h3 className="text-xl font-semibold tracking-tight text-[#F2F5F4]">
                    <span className="text-brand-500">{i + 1}.</span> {s.title}
                  </h3>
                  <p className="mt-2 leading-relaxed text-[#B7B9BA]">{s.body}</p>
                </li>
              ))}
            </ol>
          </div>
        </section>

        <section className="py-20 sm:py-28">
          <div className={`${wrap} grid gap-x-12 gap-y-10 lg:grid-cols-[1fr_1.7fr]`}>
            <h2 className={h2}>Lo que puedes pedirle</h2>
            <dl className="divide-y divide-[#232D33]">
              {more.map(([term, text]) => (
                <div key={term} className="grid gap-1 py-5 first:pt-0 sm:grid-cols-[9rem_1fr] sm:gap-6">
                  <dt className="text-lg font-semibold text-[#F2F5F4]">{term}</dt>
                  <dd className="max-w-[56ch] text-lg leading-relaxed text-[#B7B9BA]">{text}</dd>
                </div>
              ))}
            </dl>
          </div>
        </section>

        <section className="relative bg-[#191A20] pb-24 pt-10 text-center sm:pb-32">
          {/* Las nubes de Ghosty Video */}
          <svg viewBox="0 0 1200 90" preserveAspectRatio="none" aria-hidden="true" className="absolute inset-x-0 bottom-full block h-10 w-full fill-[#191A20] sm:h-20">
            <path d="M0 90V52Q90 0 200 48Q300 -4 430 44Q560 6 660 50Q770 -6 900 42Q1010 4 1100 46Q1160 26 1200 40V90Z" />
          </svg>
          <div className={wrap}>
            <Yivi mood="hello" className="mx-auto w-44 sm:w-56" />
            <h2 className={`${h2} mx-auto max-w-[16ch]`}>Cuéntale tu idea a Yivi</h2>
            <p className="mx-auto mt-4 max-w-[46ch] text-lg leading-relaxed text-[#B7B9BA]">
              Tu primer video cuesta $199 MXN. Lo pagas una vez, no caduca y lo bajas en HD sin marca de agua.
            </p>
            <div className="mt-8 flex flex-col items-center gap-4">
              <a href={APP} target="_blank" rel="noopener" className={geekStudioCta}>
                Hacer mi video
              </a>
              <a href={PRICES} target="_blank" rel="noopener" className={`${geekStudioLink} py-2`}>
                Ver todos los precios
              </a>
            </div>
          </div>
        </section>
      </main>
      <Footer />
    </>
  );
}

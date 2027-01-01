// «Pídele cambios a Yivi»: un video de ejemplo que cambia con cada petición. Los cambios se acumulan, como en un proyecto
// real. Corre solo una vez, al llegar a la vista, y se detiene en cuanto la persona escoge algo.
import { useEffect, useState } from "react";
import { FaFacebook, FaLinkedin, FaYoutube } from "react-icons/fa";
import { useInView } from "~/components/geekstudio/useInView";
import { recordClick, type ClickLabel } from "~/lib/clicks";
import { Yivi } from "./Yivi";

const REQUESTS: { id: ClickLabel; title: string; from: string; ask: string; body: string }[] = [
  { id: "peticion-cambios", title: "Cambia lo que le digas", from: "Tú", ask: "Pon el precio más grande", body: "Se lo escribes con tus palabras. También puedes tocar una parte del video y decirle qué le cambias. Cada video trae 5 cambios platicando con ella." },
  { id: "peticion-marca", title: "Usa tu marca", from: "Tú", ask: "Usa mi logo y mis colores", body: "Subes tu logo, tus fotos o la liga de tu página, y de ahí toma tus colores y tus datos." },
  { id: "peticion-voz", title: "Le pone voz", from: "Tú", ask: "Ponle una voz mexicana", body: "La voz de Santa es gratis. Hay otras 116 para escoger, 33 de ellas mexicanas." },
  { id: "peticion-equipo", title: "Trabaja con tu equipo", from: "Brenda", ask: "Que salgan tres conchas", body: "Invitas con una liga y decides quién sólo mira y quién también pide cambios." },
  { id: "peticion-redes", title: "Publica en tus redes", from: "Tú", ask: "Publícalo el lunes a las 10", body: "Lo publica o lo programa en YouTube, Facebook y LinkedIn cuando tú se lo pides. Para Instagram, TikTok o WhatsApp, lo bajas y lo subes tú." },
];
const NETWORKS = [
  { name: "YouTube", Icon: FaYoutube, color: "#FF0033" },
  { name: "Facebook", Icon: FaFacebook, color: "#1877F2" },
  { name: "LinkedIn", Icon: FaLinkedin, color: "#0A66C2" },
];
const WORDS = ["Pasa", "por", "la", "tuya"];
const THINK_MS = 1300; // lo que Yivi tarda en hacer el cambio
const STEP_MS = 5200;

const CSS = `
.yr{--paper:#D5DCE3;--awn:#8A97A6;--ink:#2B3440;--tag:#5B6878;--tagink:#fff}
.yr[data-brand=true]{--paper:#FFD98A;--awn:#C8372D;--ink:#5A1F16;--tag:#C8372D;--tagink:#FFF3D6}
.yr [data-c]{transition:fill .7s ease}
.yr-move{transform-box:fill-box;transform-origin:center;transition:transform .7s cubic-bezier(.3,1.5,.5,1),opacity .35s ease}
.yr-steam{stroke-dasharray:26 40;animation:yr-steam 2.6s linear infinite}
.yr-bar{transform-box:fill-box;transform-origin:center;animation:yr-bar .7s ease-in-out infinite alternate}
.yr-word{animation:yr-word 2.4s step-end infinite}
.yr-in{animation:yr-in .45s cubic-bezier(.2,1.3,.4,1) both}
.yr-dot{animation:yr-dot .9s ease-in-out infinite alternate}
.yr-time{transform-origin:left;animation:yr-time ${STEP_MS}ms linear both}
.yr[data-live=false] *{animation-play-state:paused}
@keyframes yr-steam{from{stroke-dashoffset:66;opacity:0}30%{opacity:.9}to{stroke-dashoffset:0;opacity:0}}
@keyframes yr-bar{from{transform:scaleY(.3)}to{transform:scaleY(1)}}
@keyframes yr-word{0%{fill:#FFD24D}25%,100%{fill:#fff}}
@keyframes yr-in{from{opacity:0;transform:translateY(14px) scale(.94)}}
@keyframes yr-dot{to{transform:translateY(-4px)}}
@keyframes yr-time{from{transform:scaleX(0)}}
@media (prefers-reduced-motion:reduce){.yr *{animation:none!important;transition:none!important}}
`;

/** Una concha de vainilla o fresa, en caricatura plana. */
function Concha({ x, y, scale, top, show }: { x: number; y: number; scale: number; top: string; show: boolean }) {
  return (
    <g transform={`translate(${x} ${y}) scale(${scale})`}>
      <g className="yr-move" style={{ transform: show ? "none" : "translateY(40px) scale(.2)", opacity: show ? 1 : 0 }}>
        <path d="M-66 22C-66-26-38-48 0-48S66-26 66 22C66 38 40 42 0 42S-66 38-66 22Z" fill="#D98B45" />
        <path d="M-58 8C-56-28-32-44 0-44S56-28 58 8C40 20 22 12 0 18-22 12-40 20-58 8Z" fill={top} />
        <path d="M0-43V16M-5-43C-26-32-32-10-30 13M5-43C26-32 32-10 30 13M-14-41C-44-28-50-10-50 11M14-41C44-28 50-10 50 11" fill="none" stroke="#fff" strokeWidth="3.5" strokeLinecap="round" opacity=".75" />
      </g>
    </g>
  );
}

function Scene({ done }: { done: number }) {
  const big = done >= 0;
  const brand = done >= 1;
  const voice = done >= 2;
  const three = done >= 3;
  return (
    <svg viewBox="0 0 270 480" className="block h-full w-full" aria-hidden="true" fontFamily="inherit">
      <rect width="270" height="480" data-c fill="var(--paper)" />
      <g data-c fill="var(--awn)">
        {[0, 2, 4].map((i) => (
          <path key={i} data-c d={`M${i * 54} 0h54v44a27 22 0 0 1-54 0Z`} />
        ))}
      </g>
      {[1, 3].map((i) => (
        <path key={i} d={`M${i * 54} 0h54v44a27 22 0 0 1-54 0Z`} fill="#fff" />
      ))}
      <g className="yr-move" style={{ transform: brand ? "none" : "scale(0)", opacity: brand ? 1 : 0 }}>
        <circle cx="135" cy="97" r="25" fill="#C8372D" />
        <path transform="translate(0 7)" d="M135 106V80M135 84c-8 0-11-5-11-10 7 0 11 4 11 10Zm0 0c8 0 11-5 11-10-7 0-11 4-11 10Zm0 12c-8 0-11-5-11-10 7 0 11 4 11 10Zm0 0c8 0 11-5 11-10-7 0-11 4-11 10Z" fill="#FFD98A" stroke="#FFD98A" strokeWidth="2" strokeLinecap="round" />
      </g>
      <text x="135" y="152" textAnchor="middle" fontSize="31" fontWeight="800" letterSpacing="-1" data-c fill="var(--ink)">
        <tspan x="135">Conchas recién</tspan>
        <tspan x="135" dy="32">horneadas</tspan>
      </text>
      <rect y="352" width="270" height="128" fill="#fff" opacity=".55" />
      {[108, 135, 162].map((x, i) => (
        <path key={x} className="yr-steam" style={{ animationDelay: `${i * -0.8}s` }} d={`M${x} 250c-9-11 9-18 0-30s9-18 0-28`} fill="none" stroke="#fff" strokeWidth="5" strokeLinecap="round" />
      ))}
      <Concha x={66} y={330} scale={0.62} top="#F7E3B5" show={three} />
      <Concha x={204} y={330} scale={0.62} top="#9A5B34" show={three} />
      <Concha x={135} y={314} scale={1} top="#F08FA8" show />
      <g className="yr-move" style={{ transform: big ? "scale(1.5)" : "scale(.72)" }}>
        <rect x="93" y="374" width="84" height="40" rx="20" data-c fill="var(--tag)" />
        <text x="135" y="403" textAnchor="middle" fontSize="26" fontWeight="800" data-c fill="var(--tagink)">
          $18
        </text>
      </g>
      {voice && (
        <g className="yr-in">
          <rect x="24" y="434" width="222" height="34" rx="17" fill="#191A20" />
          {[0, 1, 2, 3].map((i) => (
            <rect key={i} className="yr-bar" style={{ animationDelay: `${i * -0.23}s` }} x={40 + i * 7} y="442" width="4" height="18" rx="2" fill="#85DDCB" />
          ))}
          <text x="78" y="457" fontSize="16" fontWeight="700" fill="#fff">
            {WORDS.map((w, i) => (
              <tspan key={w} className="yr-word" style={{ animationDelay: `${i * 0.6}s` }}>
                {w}{" "}
              </tspan>
            ))}
          </text>
        </g>
      )}
    </svg>
  );
}

export function YiviRequests({ heading }: { heading: string }) {
  const [step, setStep] = useState(0);
  const [done, setDone] = useState(-1); // hasta qué petición ya cumplió
  const [auto, setAuto] = useState(true);
  const [stage, inView] = useInView<HTMLDivElement>(0.4);
  const now = REQUESTS[step];
  const ready = done >= step;

  useEffect(() => {
    if (!matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    setAuto(false);
    setDone(0);
  }, []);
  useEffect(() => {
    if (!inView || ready) return;
    const t = setTimeout(() => setDone(step), THINK_MS);
    return () => clearTimeout(t);
  }, [inView, ready, step]);
  useEffect(() => {
    if (!inView || !auto || step === REQUESTS.length - 1) return;
    const t = setTimeout(() => setStep(step + 1), STEP_MS);
    return () => clearTimeout(t);
  }, [inView, auto, step]);

  const pick = (i: number) => {
    recordClick(REQUESTS[i].id);
    setAuto(false);
    setStep(i);
    setDone(i - 1); // vuelve a hacer ese cambio, para que se vea
  };

  return (
    <div data-brand={done >= 1} data-live={inView} className="yr grid gap-x-16 gap-y-10 lg:grid-cols-[440px_1fr]">
      <style>{CSS}</style>
      <h2 className="text-balance text-[2rem] font-bold leading-[1.1] tracking-tight text-[#F2F5F4] sm:text-5xl lg:col-start-2 lg:self-end">{heading}</h2>

      <div ref={stage} className="relative rounded-[32px] bg-[#1A2229] px-4 pb-4 pt-8 sm:pt-10 lg:col-start-1 lg:row-span-2 lg:row-start-1 lg:pb-7" aria-hidden="true">
        <div className="relative mx-auto w-[172px] sm:w-[250px]">
          <div className="aspect-[9/16] overflow-hidden rounded-[24px]">
            <Scene done={done} />
          </div>
          <Yivi mood={ready ? "happy" : "working"} className="absolute -right-16 -top-9 w-24 sm:-right-24 sm:-top-10 sm:w-36" />
          {step === 3 && (
            <span className="yr-in absolute -left-9 top-[46%] flex flex-col items-start sm:-left-16">
              <svg width="26" height="28" viewBox="0 0 26 28">
                <path d="M3 2l20 12-9 2-5 9Z" fill="#F5A97F" stroke="#fff" strokeWidth="2" strokeLinejoin="round" />
              </svg>
              <span className="ml-4 rounded-full bg-[#F5A97F] px-3 py-1 text-sm font-semibold text-[#3A1A0C]">Brenda</span>
            </span>
          )}
          {step === 4 && ready && (
            <span className="absolute -left-14 top-[26%] grid gap-2.5 sm:-left-[74px] sm:gap-3">
              {NETWORKS.map(({ name, Icon, color }, i) => (
                <span key={name} className="yr-in grid h-11 w-11 place-items-center rounded-full bg-white sm:h-14 sm:w-14" style={{ animationDelay: `${i * 0.18}s` }}>
                  <Icon size={24} color={color} />
                </span>
              ))}
            </span>
          )}
        </div>
        <div key={step} className={`yr-in mx-auto mt-5 flex w-fit items-center gap-3 rounded-[22px] px-4 py-2.5 text-[15px] leading-snug ${now.from === "Tú" ? "bg-brand-500 text-background" : "bg-[#F5A97F] text-[#3A1A0C]"}`}>
          <span>
            <strong className="font-semibold">{now.from}:</strong> {now.ask}
          </span>
          <span className="flex w-5 shrink-0 justify-center gap-[3px]">
            {ready ? (
              <svg width="18" height="18" viewBox="0 0 18 18" fill="none" stroke="currentColor" strokeWidth="2.6" strokeLinecap="round" strokeLinejoin="round">
                <path d="M3 9.5l4 4 8-9" />
              </svg>
            ) : (
              [0, 1, 2].map((i) => <i key={i} className="yr-dot h-1 w-1 rounded-full bg-current" style={{ animationDelay: `${i * -0.25}s` }} />)
            )}
          </span>
        </div>
      </div>

      <div className="lg:col-start-2">
        <ul>
          {REQUESTS.map((r, i) => {
            const open = i === step;
            return (
              <li key={r.title} className="relative border-b border-[#232D33]">
                <h3>
                  <button
                    type="button"
                    onClick={() => pick(i)}
                    aria-expanded={open}
                    aria-controls={`yr-${i}`}
                    className={`flex min-h-14 w-full items-center py-3 text-left text-xl font-semibold tracking-tight transition-colors focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand-500 sm:text-2xl ${open ? "text-[#F2F5F4]" : "text-[#9AA7AA] hover:text-[#F2F5F4]"}`}
                  >
                    {r.title}
                  </button>
                </h3>
                <div id={`yr-${i}`} className={`grid transition-[grid-template-rows,visibility] duration-500 ease-out ${open ? "visible grid-rows-[1fr]" : "invisible grid-rows-[0fr]"}`}>
                  <p className="overflow-hidden">
                    <span className="block min-h-[136px] max-w-[52ch] pb-5 sm:min-h-0 text-lg leading-relaxed text-[#B7B9BA]">
                      {r.body}
                      <span className="sr-only"> Por ejemplo: «{r.ask}».</span>
                    </span>
                  </p>
                </div>
                {open && <span className={`absolute inset-x-0 -bottom-px h-0.5 bg-brand-500 ${auto && i < REQUESTS.length - 1 ? "yr-time" : ""}`} />}
              </li>
            );
          })}
        </ul>
        <p className="mt-6 max-w-[56ch] leading-relaxed text-[#B7B9BA]">Yivi hace animación: dibujo, papel, letras y 3D. Si necesitas grabar con cámara, ella no lo hace.</p>
      </div>
    </div>
  );
}

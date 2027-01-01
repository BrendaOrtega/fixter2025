// La hoja «Publicar» real: el cursor presiona el botón y aparece dónde salió el video. Corre una vez al verla.
import { useEffect, useState } from "react";
import publicar from "~/assets/geekstudio/publicar.webp";
import { SafeImg } from "./SafeImg";
import { useInView } from "./useInView";

const PLACES = ["Ya en YouTube", "Ya en Facebook"];

export function PublishDemo() {
  const [ref, inView] = useInView<HTMLDivElement>(0.6);
  const [phase, setPhase] = useState(0); // 0 quieto · 1 el cursor llega · 2 clic · 3 publicado
  useEffect(() => {
    if (!inView || phase === 3) return;
    const timers = [200, 1300, 1750].map((ms, i) => setTimeout(() => setPhase(i + 1), ms));
    return () => timers.forEach(clearTimeout);
  }, [inView]);
  const move = "transition-all duration-1000 ease-[cubic-bezier(.5,0,.1,1)] motion-reduce:transition-none";
  return (
    <div ref={ref} className="relative pb-10">
      <SafeImg
        src={publicar}
        alt="Hoja «Publicar» de Geek Studio con título, un canal de YouTube y una Página de Facebook"
        width={1280}
        height={1180}
        loading="lazy"
        className="h-auto w-full rounded-3xl bg-[#151D23]"
      />
      <div aria-hidden className={`absolute ${move}`} style={{ left: phase ? "76%" : "40%", top: phase ? "79%" : "48%" }}>
        <span className={`absolute -left-7 -top-7 h-14 w-14 rounded-full border-4 border-[#0E1317]/60 transition duration-500 ${phase >= 2 ? "scale-100 opacity-0" : "scale-0"} ${phase === 2 ? "!opacity-100" : ""}`} />
        <svg viewBox="0 0 24 24" className={`h-9 w-9 transition-transform duration-150 sm:h-11 sm:w-11 ${phase === 2 ? "scale-75" : ""}`} fill="#0E1317" stroke="#fff" strokeWidth="1.5" strokeLinejoin="round">
          <path d="M4 2l15 12.5-6.7.6 3.8 7-3 1.5-3.7-7.1L4 21z" />
        </svg>
      </div>
      <ul className="absolute inset-x-0 bottom-0 flex gap-2 text-nowrap sm:flex-col sm:inset-x-auto sm:left-6">
        {PLACES.map((p, i) => (
          <li
            key={p}
            className={`flex w-fit items-center gap-2.5 rounded-xl bg-[#F2F5F4] py-2 pl-2 pr-3 text-xs font-semibold sm:rounded-2xl sm:py-3 sm:pl-3 sm:pr-5 sm:text-base text-[#0E1317] shadow-xl transition duration-500 ease-[cubic-bezier(.3,1.5,.4,1)] motion-reduce:transition-none ${phase === 3 ? "" : "translate-y-6 scale-90 opacity-0"}`}
            style={{ transitionDelay: `${i * 180}ms` }}
          >
            <svg viewBox="0 0 24 24" className="h-5 w-5 shrink-0 rounded-full bg-[#37AB93] p-1 sm:h-7 sm:w-7 sm:p-1.5" fill="none" stroke="#fff" strokeWidth="3.5" strokeLinecap="round" strokeLinejoin="round" aria-hidden>
              <path d="M4 12.5l5.5 5.5L20 6.5" />
            </svg>
            {p}
          </li>
        ))}
      </ul>
    </div>
  );
}

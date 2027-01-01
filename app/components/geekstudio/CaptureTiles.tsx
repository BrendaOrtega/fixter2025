// Qué graba la app, cada cosa con su dibujo en movimiento. Sólo CSS: corre a la vista y se queda quieto si la
// persona pidió menos movimiento. El estado sin animación ya se entiende completo.
import type { ReactNode } from "react";
import host from "~/assets/geekstudio/live-host.webp";
import ventana from "~/assets/geekstudio/ventana.webp";
import { SafeImg } from "./SafeImg";
import { useInView } from "./useInView";

const CSS = `
.gst *{animation-play-state:paused}
.gst[data-on=true] *{animation-play-state:running}
.gst-note{animation:gst-note 6s cubic-bezier(.3,1.3,.4,1) infinite}
@keyframes gst-note{0%,8%{transform:translate(115%,0)}18%,72%{transform:none}84%,100%{transform:translate(115%,0)}}
.gst-face{animation:gst-face 8s cubic-bezier(.5,0,.1,1) infinite}
@keyframes gst-face{0%,20%{transform:none}30%,48%{transform:translateX(-215%)}58%,76%{transform:translateX(-215%) scale(1.3)}88%,100%{transform:none}}
.gst-bar{transform-origin:bottom;animation:gst-bar .9s ease-in-out infinite alternate}
@keyframes gst-bar{from{transform:scaleY(.35)}to{transform:none}}
.gst-word{animation:gst-word 4.2s steps(1) infinite}
@keyframes gst-word{0%{color:#85DDCB}14%,100%{color:#F2F5F4}}
.gst-key{animation:gst-key 3s ease-out infinite}
@keyframes gst-key{0%,30%,62%,100%{transform:none;box-shadow:0 7px 0 #26333B}36%,54%{transform:translateY(6px);box-shadow:0 1px 0 #26333B}}
.gst-fast{animation:gst-fast 5s cubic-bezier(.5,0,.1,1) infinite}
@keyframes gst-fast{0%,20%{flex-grow:5}45%,85%{flex-grow:1}100%{flex-grow:5}}
@media (prefers-reduced-motion:reduce){.gst *{animation:none!important}.gst-fast{flex-grow:1!important}}
`;

function Tile({ title, body, className = "", children }: { title: string; body: string; className?: string; children: ReactNode }) {
  const [ref, inView] = useInView<HTMLLIElement>(0.3);
  return (
    <li ref={ref} data-on={inView} className={`gst flex min-w-0 flex-col overflow-hidden rounded-3xl bg-[#151D23] ${className}`}>
      <div className="relative h-48 overflow-hidden sm:h-56" aria-hidden>
        {children}
      </div>
      <div className="p-6 pt-5">
        <h3 className="text-xl font-semibold tracking-tight text-[#F2F5F4]">{title}</h3>
        <p className="mt-1.5 max-w-[48ch] leading-relaxed text-[#B7B9BA]">{body}</p>
      </div>
    </li>
  );
}

const key = "gst-key grid h-16 place-items-center rounded-2xl bg-[#3A4B56] text-2xl font-semibold text-[#F2F5F4] shadow-[0_7px_0_#26333B]";

export function CaptureTiles() {
  return (
    <>
      <style>{CSS}</style>
      <ul className="grid gap-4 md:grid-cols-6">
        <Tile title="Graba sólo la ventana que eliges" body="Tus notificaciones y tus otras apps quedan fuera del video, aunque otra ventana la tape." className="md:col-span-3">
          <div className="absolute inset-x-8 top-8 rounded-t-xl ring-4 ring-brand-500">
            <SafeImg src={ventana} alt="" width={1100} height={688} loading="lazy" className="w-full rounded-t-xl" />
          </div>
          <div className="gst-note absolute right-3 top-3 flex items-center gap-3 rounded-2xl bg-[#2B3942] py-2.5 pl-3 pr-4 shadow-xl">
            <span className="grid h-9 w-9 place-items-center rounded-xl bg-grass text-[#0E1317]">
              <svg viewBox="0 0 24 24" className="h-5 w-5" fill="currentColor">
                <path d="M12 3c5 0 9 3.4 9 7.7s-4 7.7-9 7.7c-.9 0-1.8-.1-2.6-.3L5 21v-4.3C3.7 15 3 13 3 10.7 3 6.4 7 3 12 3z" />
              </svg>
            </span>
            <span className="text-sm leading-tight text-[#D9E0DE]">
              <strong className="block text-[#F2F5F4]">Mensaje nuevo</strong>
              No sale en tu video
            </span>
          </div>
        </Tile>
        <Tile title="Graba tu cara, tu voz y el sonido de la app" body="Tu cámara queda en un círculo que después mueves, agrandas o escondes." className="md:col-span-3">
          <div className="absolute inset-x-8 top-8">
            <SafeImg src={ventana} alt="" width={1100} height={688} loading="lazy" className="w-full rounded-t-xl opacity-60" />
          </div>
          <div className="gst-face absolute bottom-5 right-12 h-20 w-20 overflow-hidden rounded-full ring-4 ring-brand-500 sm:h-24 sm:w-24">
            <SafeImg src={host} alt="" width={1200} height={678} loading="lazy" className="h-full w-full object-cover" />
          </div>
          <div className="absolute left-1/2 top-4 flex h-10 -translate-x-1/2 items-center gap-1 rounded-full bg-[#0E1317] px-4">
            {[12, 20, 14, 24, 16, 22, 10].map((h, i) => (
              <span key={i} className="gst-bar w-1 rounded-full bg-brand-500" style={{ height: h, animationDelay: `${-i * 0.37}s` }} />
            ))}
          </div>
        </Tile>
        <Tile title="Subtitula lo que dices" body="Los subtítulos salen de tu voz, en tres estilos. Si cortas una palabra, también se va del subtítulo." className="md:col-span-2">
          <p className="absolute inset-0 m-auto flex h-fit w-fit max-w-[88%] flex-wrap justify-center gap-x-[.28em] rounded-2xl bg-[#0E1317] px-5 py-3 text-2xl font-bold">
            {["Tu", "pedido", "ya", "está", "listo."].map((w, i) => (
              <span key={w} className="gst-word" style={{ animationDelay: `${i * 0.6}s` }}>
                {w}
              </span>
            ))}
          </p>
        </Tile>
        <Tile title="Muestra tus atajos de teclado" body="Quien te ve sabe cuándo presionas ⌘S. Las letras que escribes y tus contraseñas nunca se guardan." className="md:col-span-2">
          <div className="flex h-full items-center justify-center gap-3">
            <span className={`${key} w-24`}>⌘</span>
            <span className={`${key} w-16`} style={{ animationDelay: ".12s" }}>
              S
            </span>
          </div>
        </Tile>
        <Tile title="Acelera lo lento y exporta en 4K" body="Un pedazo puede ir hasta 5 veces más rápido. Eliges resolución, 30 o 60 cuadros por segundo y calidad." className="md:col-span-2">
          <div className="flex h-full items-center gap-1.5 px-6">
            <span className="h-16 min-w-0 flex-[2] rounded-xl bg-[#2F4A4A]" />
            <span className="gst-fast grid h-16 min-w-[56px] basis-0 place-items-center rounded-xl bg-brand-500 text-lg font-bold text-[#0E1317]" style={{ flexGrow: 1 }}>
              5×
            </span>
            <span className="h-16 min-w-0 flex-[2] rounded-xl bg-[#2F4A4A]" />
          </div>
        </Tile>
      </ul>
    </>
  );
}

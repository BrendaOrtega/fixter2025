// El escaparate de `/yivi`: escoges un video y Yivi reacciona mientras entra. Todos los hizo ella en video.ghosty.studio y
// son nuestros (Ghosty, FixterGeek y MailMask): los de clientes no se publican aquí.
import { useEffect, useRef, useState } from "react";
import cerro from "~/assets/yivi/cerro.mp4";
import cerroPoster from "~/assets/yivi/cerro.webp";
import corrido from "~/assets/yivi/corrido.mp4";
import corridoPoster from "~/assets/yivi/corrido.webp";
import idea from "~/assets/yivi/idea.mp4";
import ideaPoster from "~/assets/yivi/idea.webp";
import precio from "~/assets/yivi/precio.mp4";
import precioPoster from "~/assets/yivi/precio.webp";
import tula from "~/assets/yivi/tula.mp4";
import tulaPoster from "~/assets/yivi/tula.webp";
import { useInView } from "~/components/geekstudio/useInView";
import { Yivi, type YiviMood } from "./Yivi";

export const YIVI_VIDEOS: { name: string; kind: string; src: string; poster: string; sound: boolean; mood: YiviMood }[] = [
  { name: "Los gigantes de Tula", kind: "Un misterio en papel recortado", src: tula, poster: tulaPoster, sound: true, mood: "surprised" },
  { name: "La idea atorada", kind: "Un cuento que se abre como libro", src: idea, poster: ideaPoster, sound: true, mood: "happy" },
  { name: "El corrido de Yivi", kind: "Una canción con músicos en 3D", src: corrido, poster: corridoPoster, sound: true, mood: "dance" },
  { name: "La pirámide de Cholula", kind: "Un dato explicado a escala", src: cerro, poster: cerroPoster, sound: false, mood: "yes" },
  { name: "El precio de MailMask", kind: "Un anuncio con función de teatro", src: precio, poster: precioPoster, sound: false, mood: "celebrate" },
];

const ring = "focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-brand-500";

export function YiviShowcase() {
  const [picked, setPicked] = useState(0);
  const [muted, setMuted] = useState(true);
  const [paused, setPaused] = useState(true);
  const [mood, setMood] = useState<YiviMood>("hello");
  const [box, inView] = useInView<HTMLDivElement>(0.35);
  const video = useRef<HTMLVideoElement>(null);
  const stopped = useRef(false); // la persona lo pausó: no se reanuda solo
  const now = YIVI_VIDEOS[picked];

  useEffect(() => {
    const t = setTimeout(() => setMood("idle"), 2800);
    return () => clearTimeout(t);
  }, [mood]);

  useEffect(() => {
    const v = video.current!;
    const calm = matchMedia("(prefers-reduced-motion: reduce)").matches;
    if (inView && !stopped.current && (!calm || !muted)) v.play().catch(() => {});
    else v.pause();
  }, [inView, picked]);

  const pick = (i: number) => {
    stopped.current = false;
    setPicked(i);
    setMood(YIVI_VIDEOS[i].mood);
  };
  const toggle = () => {
    const v = video.current!;
    stopped.current = !v.paused;
    if (v.paused) v.play().catch(() => {});
    else v.pause();
  };
  const sound = () => {
    const v = video.current!;
    if (muted) {
      v.currentTime = 0; // con sonido se ve desde el principio
      stopped.current = false;
      v.play().catch(() => {});
      setMood(now.mood);
    }
    setMuted(!muted);
  };

  return (
    <div ref={box} className="mx-auto flex w-full max-w-[340px] flex-col gap-5 sm:max-w-[600px] sm:flex-row sm:items-center sm:gap-6">
      <div className="relative sm:w-[340px] sm:shrink-0">
        <Yivi mood={mood} className="absolute -left-4 -top-16 z-10 w-32 sm:-left-16 sm:-top-20 sm:w-44" />
        <video
          key={now.src}
          ref={video}
          src={now.src}
          poster={now.poster}
          muted={muted || !now.sound}
          loop
          playsInline
          preload="none"
          onPlay={() => setPaused(false)}
          onPause={() => setPaused(true)}
          aria-label={`${now.name}, video hecho por Yivi`}
          className="aspect-[9/16] w-full rounded-[28px] bg-[#191A20] object-cover"
        />
        <div className="absolute inset-x-3 bottom-3 flex justify-between gap-2">
          <button type="button" onClick={toggle} className={`min-h-11 rounded-full bg-[#191A20] px-4 text-sm font-semibold text-[#FFF8EC] ${ring}`}>
            {paused ? "Reproducir" : "Pausar"}
          </button>
          {now.sound && (
            <button type="button" onClick={sound} className={`min-h-11 rounded-full bg-brand-500 px-4 text-sm font-semibold text-background ${ring}`}>
              {muted ? "Oír con sonido" : "Quitar sonido"}
            </button>
          )}
        </div>
      </div>

      <div className="min-w-0 flex-1">
        <p aria-live="polite" className="sm:hidden">
          <strong className="block text-lg font-semibold text-[#F2F5F4]">{now.name}</strong>
          <span className="text-[#B7B9BA]">{now.kind}</span>
        </p>
        <ul className="mt-4 grid grid-cols-5 gap-2 sm:mt-0 sm:grid-cols-1 sm:gap-1">
          {YIVI_VIDEOS.map((v, i) => (
            <li key={v.name}>
              <button
                type="button"
                onClick={() => pick(i)}
                aria-pressed={i === picked}
                aria-label={`Ver «${v.name}»: ${v.kind}`}
                className={`group flex w-full items-center gap-4 rounded-2xl text-left transition sm:p-2 ${ring} ${i === picked ? "sm:bg-[#1A2229]" : "sm:hover:bg-[#141B20]"}`}
              >
                <img
                  src={v.poster}
                  alt=""
                  width={540}
                  height={960}
                  className={`aspect-[3/4] w-full rounded-xl object-cover transition sm:w-14 ${i === picked ? "ring-2 ring-brand-500 ring-offset-2 ring-offset-background" : "opacity-60 group-hover:opacity-100"}`}
                />
                <span className="hidden min-w-0 sm:block">
                  <span className="block font-semibold leading-snug text-[#F2F5F4]">{v.name}</span>
                  <span className="mt-0.5 block text-sm leading-snug text-[#B7B9BA]">{v.kind}</span>
                </span>
              </button>
            </li>
          ))}
        </ul>
      </div>
    </div>
  );
}

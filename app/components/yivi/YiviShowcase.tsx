// El escaparate de `/yivi`: escoges un video y Yivi reacciona mientras entra. Son nuestros, más Mercadito Verde,
// que bliss autorizó mostrar; los demás de clientes no se publican. El orden también es suyo (1-ene-2027).
import { useEffect, useRef, useState } from "react";
import { flushSync } from "react-dom";
import cholula from "~/assets/yivi/cholula.mp4";
import cholulaPoster from "~/assets/yivi/cholula.webp";
import corrido from "~/assets/yivi/corrido.mp4";
import corridoPoster from "~/assets/yivi/corrido.webp";
import mercadito from "~/assets/yivi/mercadito.mp4";
import mercaditoPoster from "~/assets/yivi/mercadito.webp";
import idea from "~/assets/yivi/idea.mp4";
import ideaPoster from "~/assets/yivi/idea.webp";
import tula from "~/assets/yivi/tula.mp4";
import tulaPoster from "~/assets/yivi/tula.webp";
import { useInView } from "~/components/geekstudio/useInView";
import { recordClick, type ClickLabel } from "~/lib/clicks";
import { Yivi, type YiviMood } from "./Yivi";

export const YIVI_VIDEOS: { id: ClickLabel; name: string; kind: string; src: string; poster: string; mood: YiviMood }[] = [
  { id: "video-corrido", name: "El corrido de Yivi", kind: "Una canción con músicos en 3D", src: corrido, poster: corridoPoster, mood: "dance" },
  { id: "video-idea", name: "La idea atorada", kind: "Un cuento que se abre como libro", src: idea, poster: ideaPoster, mood: "happy" },
  { id: "video-cholula", name: "La pirámide de Cholula", kind: "Un dato explicado a escala", src: cholula, poster: cholulaPoster, mood: "yes" },
  { id: "video-tula", name: "Los gigantes de Tula", kind: "Un misterio en papel recortado", src: tula, poster: tulaPoster, mood: "surprised" },
  { id: "video-mercadito", name: "Mercadito Verde", kind: "Un anuncio de fruta a domicilio", src: mercadito, poster: mercaditoPoster, mood: "celebrate" },
];

const STALL_MS = 6000; // sin avanzar este tiempo, se vuelve a pedir desde donde iba
const MAX_RETRIES = 3;

const ring = "focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-brand-500";

export function YiviShowcase() {
  const [picked, setPicked] = useState(0);
  const [muted, setMuted] = useState(true);
  const [paused, setPaused] = useState(true);
  const [loading, setLoading] = useState(false);
  const [failed, setFailed] = useState(false);
  const [loaded, setLoaded] = useState(false); // el video espera a que la página termine de cargar
  const [mood, setMood] = useState<YiviMood>("hello");
  // Se pausa sólo cuando el video ya casi no se ve: antes se callaba con bajar un poco la página.
  const [box, inView] = useInView<HTMLDivElement>(0.05);
  // Un solo <video> para los cinco: Safari da permiso de sonar al elemento, y uno nuevo lo pierde.
  const video = useRef<HTMLVideoElement>(null);
  const stopped = useRef(false); // la persona lo pausó: no se reanuda solo
  const retries = useRef(0);
  const now = YIVI_VIDEOS[picked];

  // Cuando la red falla, el navegador también manda «pause»: ese no lo pidió nadie y no debe frenar los reintentos.
  const hasSource = () => !video.current!.error && video.current!.networkState !== HTMLMediaElement.NETWORK_NO_SOURCE;
  // Estos avisos llegan también al vaciarse, o atrasados del video anterior: sólo cuentan si ya hay imagen.
  const advanced = () => {
    if (video.current!.readyState < 3) return;
    setLoading(false);
    retries.current = 0;
  };

  const play = () => {
    setFailed(false);
    const v = video.current!;
    v.play().catch((e: DOMException) => {
      if (e.name === "AbortError") return; // se cambió de video antes de que arrancara
      // El navegador pidió un toque: queda en «Reproducir». Cualquier otra cosa es la red: se sigue intentando.
      const blocked = e.name === "NotAllowedError";
      setPaused(blocked);
      setLoading(!blocked);
    });
  };

  useEffect(() => {
    const t = setTimeout(() => setMood("idle"), 2800);
    return () => clearTimeout(t);
  }, [mood]);

  useEffect(() => {
    const done = () => setLoaded(true);
    if (document.readyState === "complete") return done();
    window.addEventListener("load", done, { once: true });
    return () => window.removeEventListener("load", done);
  }, []);

  useEffect(() => {
    const calm = matchMedia("(prefers-reduced-motion: reduce)").matches;
    if (!inView) video.current!.pause();
    else if (loaded && !stopped.current && (!calm || !muted)) play();
  }, [inView, loaded]);

  // Vuelve a pedir el video y sigue en el mismo segundo.
  const reload = () => {
    const v = video.current!;
    const at = v.currentTime;
    v.load();
    if (at) v.addEventListener("loadedmetadata", () => (v.currentTime = at), { once: true });
    play();
  };

  useEffect(() => {
    if (!loading || paused) return;
    const t = setInterval(() => {
      if (retries.current++ < MAX_RETRIES) return reload();
      video.current!.pause();
      setPaused(true);
      setFailed(true);
    }, STALL_MS);
    return () => clearInterval(t);
  }, [loading, paused, picked]);

  const pick = (i: number) => {
    recordClick(YIVI_VIDEOS[i].id);
    stopped.current = false;
    retries.current = 0;
    // El cambio se aplica ya, para que `play()` ocurra dentro del toque y conserve el sonido.
    flushSync(() => {
      setPicked(i);
      setMood(YIVI_VIDEOS[i].mood);
      setLoading(true);
    });
    play();
  };
  const toggle = () => {
    const v = video.current!;
    stopped.current = !paused;
    if (!paused) {
      setPaused(true);
      return v.pause();
    }
    retries.current = 0;
    if (failed || v.error) reload();
    else play();
  };
  const sound = () => {
    const v = video.current!;
    v.muted = !muted;
    setMuted(!muted);
    if (!muted) return;
    recordClick("sonido");
    v.currentTime = 0; // con sonido se ve desde el principio
    stopped.current = false;
    setMood(now.mood);
    play();
  };

  return (
    <div ref={box} className="mx-auto flex w-full max-w-[340px] flex-col gap-5 sm:max-w-[600px] sm:flex-row sm:items-center sm:gap-6">
      <div className="relative sm:w-[340px] sm:shrink-0">
        <Yivi mood={mood} className="absolute -left-4 -top-16 z-10 w-32 sm:-left-16 sm:-top-20 sm:w-44" />
        <video
          ref={video}
          src={now.src}
          poster={now.poster}
          muted={muted}
          loop
          playsInline
          preload="none"
          onClick={toggle}
          onPlay={() => setPaused(false)}
          onPause={() => hasSource() && setPaused(true)}
          onWaiting={() => setLoading(true)}
          onPlaying={advanced}
          onTimeUpdate={advanced}
          aria-label={`Video: ${now.name}`}
          className="aspect-[9/16] w-full cursor-pointer rounded-[28px] bg-[#191A20] object-cover"
        />
        <div className="absolute inset-x-3 bottom-3 flex justify-between gap-2">
          <button type="button" onClick={toggle} className={`min-h-11 rounded-full bg-[#191A20] px-4 text-sm font-semibold text-[#FFF8EC] ${ring}`}>
            {failed ? "Reintentar" : paused ? "Reproducir" : loading ? "Cargando…" : "Pausar"}
          </button>
          <button type="button" onClick={sound} className={`min-h-11 rounded-full bg-brand-500 px-4 text-sm font-semibold text-background ${ring}`}>
            {muted ? "Oír con sonido" : "Quitar sonido"}
          </button>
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

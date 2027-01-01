// Demostraciones de Geek Studio para la home y la landing. Los videos salieron de la propia app.
// Los archivos se importan para que salgan con huella en el nombre y el navegador los guarde un año.
import { useEffect, useRef, useState, type PointerEvent } from "react";
import crudoPoster from "~/assets/geekstudio/crudo.webp";
import crudo from "~/assets/geekstudio/crudo.mp4";
import arco from "~/assets/geekstudio/fondo-arco.webp";
import bloques from "~/assets/geekstudio/fondo-bloques.webp";
import cinta from "~/assets/geekstudio/fondo-cinta.webp";
import coral from "~/assets/geekstudio/fondo-coral.webp";
import flor from "~/assets/geekstudio/fondo-flor.webp";
import orbe from "~/assets/geekstudio/fondo-orbe.webp";
import terminadoPoster from "~/assets/geekstudio/terminado.webp";
import terminado from "~/assets/geekstudio/terminado.mp4";
import ventana from "~/assets/geekstudio/ventana.webp";
import { SafeImg } from "./SafeImg";
import { useInView } from "./useInView";

const calm = () => window.matchMedia("(prefers-reduced-motion: reduce)").matches;

/** El mismo clip antes y después, con una división que se arrastra. La placa se endereza al bajar la página. */
export function BeforeAfter() {
  const stage = useRef<HTMLDivElement>(null);
  const plate = useRef<HTMLDivElement>(null);
  const raw = useRef<HTMLVideoElement>(null);
  const done = useRef<HTMLVideoElement>(null);
  const touched = useRef(false);
  const [cut, setCut] = useState(34);

  useEffect(() => {
    const el = stage.current!, a = raw.current!, b = done.current!;
    if (calm()) return;
    let seen = false, frame = 0, scrollFrame = 0;
    const lean = () => {
      scrollFrame = 0;
      const top = el.getBoundingClientRect().top / window.innerHeight;
      const tilt = Math.max(0, Math.min(1, (top - 0.12) / 0.6)) * 16;
      plate.current?.style.setProperty("transform", `rotateX(${tilt.toFixed(2)}deg)`);
    };
    const onScroll = () => {
      if (!scrollFrame) scrollFrame = requestAnimationFrame(lean);
    };
    // Los dos videos van juntos: el crudo sigue al terminado.
    const sync = setInterval(() => {
      if (!b.paused && Math.abs(a.currentTime - b.currentTime) > 0.06) a.currentTime = b.currentTime;
    }, 400);
    // Un vaivén, una sola vez, enseña que la división se mueve.
    const nudge = () => {
      const start = performance.now() + 700;
      const step = (now: number) => {
        if (touched.current) return;
        const u = Math.max(0, Math.min(1, (now - start) / 2600));
        setCut(34 + Math.sin(u * Math.PI) ** 2 * 38);
        if (u < 1) frame = requestAnimationFrame(step);
      };
      frame = requestAnimationFrame(step);
    };
    const io = new IntersectionObserver(
      ([e]) => {
        if (!e.isIntersecting) return [a, b].forEach((v) => v.pause());
        void Promise.all([a.play(), b.play()]).catch(() => {});
        if (!seen) nudge();
        seen = true;
      },
      { threshold: 0.35 },
    );
    io.observe(el);
    lean();
    window.addEventListener("scroll", onScroll, { passive: true });
    return () => {
      io.disconnect();
      clearInterval(sync);
      cancelAnimationFrame(frame);
      cancelAnimationFrame(scrollFrame);
      window.removeEventListener("scroll", onScroll);
    };
  }, []);

  const follow = (e: PointerEvent<HTMLDivElement>) => {
    if (e.type === "pointermove" && !(e.buttons & 1)) return;
    touched.current = true;
    const r = e.currentTarget.getBoundingClientRect();
    setCut(Math.max(3, Math.min(97, ((e.clientX - r.left) / r.width) * 100)));
  };
  const video = "absolute inset-0 h-full w-full object-cover";
  const tag = "pointer-events-none absolute bottom-3 rounded-full px-3 py-1.5 text-xs font-semibold sm:bottom-5 sm:px-4 sm:text-sm";
  return (
    <div ref={stage} className="[perspective:1400px]">
      <div
        ref={plate}
        className="relative aspect-video origin-bottom cursor-ew-resize touch-pan-y select-none overflow-hidden rounded-2xl border border-white/15 bg-[#141B20] shadow-[0_40px_90px_-20px_rgba(0,0,0,0.75)] will-change-transform sm:rounded-[28px]"
        onPointerDown={(e) => {
          e.currentTarget.setPointerCapture(e.pointerId);
          follow(e);
        }}
        onPointerMove={follow}
      >
        <video ref={done} className={video} src={terminado} poster={terminadoPoster} muted loop playsInline preload="metadata" aria-label="Video terminado en Geek Studio: fondo 3D, acercamientos, cursor grande y subtítulos" />
        <div className="absolute inset-0" style={{ clipPath: `inset(0 ${100 - cut}% 0 0)` }}>
          <video ref={raw} className={video} src={crudo} poster={crudoPoster} muted loop playsInline preload="metadata" aria-label="La misma grabación sin editar" />
        </div>
        <span className={`${tag} left-3 bg-[#0E1317]/85 text-[#D9E0DE] transition-opacity sm:left-5 ${cut < 20 ? "opacity-0" : ""}`}>Lo que grabaste</span>
        <span className={`${tag} right-3 bg-brand-500 text-[#0E1317] transition-opacity sm:right-5 ${cut > 74 ? "opacity-0" : ""}`}>Lo que entregas</span>
        <div className="pointer-events-none absolute inset-y-0 w-[3px] -translate-x-1/2 bg-brand-500" style={{ left: `${cut}%` }}>
          <span className="absolute left-1/2 top-1/2 grid h-11 w-11 -translate-x-1/2 -translate-y-1/2 place-items-center rounded-full bg-brand-500 text-[#0E1317] sm:h-14 sm:w-14">
            <svg viewBox="0 0 24 24" className="h-6 w-6" fill="none" stroke="currentColor" strokeWidth="2.6" strokeLinecap="round" strokeLinejoin="round" aria-hidden>
              <path d="M9 6l-6 6 6 6M15 6l6 6-6 6" />
            </svg>
          </span>
        </div>
        <input
          type="range"
          min={3}
          max={97}
          value={Math.round(cut)}
          onChange={(e) => {
            touched.current = true;
            setCut(Number(e.target.value));
          }}
          aria-label="Comparar la grabación con el video terminado"
          className="peer pointer-events-none absolute inset-x-0 bottom-0 h-full w-full opacity-0"
        />
        <span aria-hidden className="pointer-events-none absolute inset-0 rounded-[inherit] peer-focus-visible:ring-4 peer-focus-visible:ring-inset peer-focus-visible:ring-brand-500" />
      </div>
    </div>
  );
}

// ── Cortar borrando palabras ──────────────────────────────────────────────────
/** Palabra, segundos que dura y si salió mal. */
const SPEECH: [string, number, boolean?][] = [
  ["Hoy", 0.4], ["vamos", 0.4], ["a,", 0.2], ["este…", 1.1, true], ["agregar", 0.6], ["un", 0.2], ["pedido.", 0.7],
  ["No,", 0.5, true], ["me", 0.2, true], ["equivoqué", 0.8, true], ["de", 0.2, true], ["botón.", 0.9, true],
  ["Escribes", 0.6], ["el", 0.2], ["nombre,", 0.6], ["eliges", 0.5], ["la", 0.2], ["rosca", 0.5], ["y", 0.2], ["guardas.", 0.8],
];
const BAD = SPEECH.flatMap((w, i) => (w[2] ? [i] : []));
// Alturas fijas de la onda: se ve como voz y es igual en el servidor y en el navegador.
const wave = (i: number, b: number) => 28 + ((i * 37 + b * 53 + i * b * 11) % 66);

export function WordCutDemo() {
  const [gone, setGone] = useState<number[]>([]);
  const [touched, setTouched] = useState(false);
  const [ref, inView] = useInView<HTMLDivElement>(0.6);
  const cut = (i: number) => {
    setTouched(true);
    setGone((g) => (g.includes(i) ? g.filter((x) => x !== i) : [...g, i]));
  };
  // Se corta solo una vez, palabra por palabra, hasta que alguien lo toca.
  useEffect(() => {
    if (!inView || touched || calm()) return;
    const next = BAD.find((i) => !gone.includes(i));
    if (next === undefined) return;
    const t = setTimeout(() => setGone((g) => [...g, next]), gone.length ? 420 : 1100);
    return () => clearTimeout(t);
  }, [inView, touched, gone]);
  const clean = BAD.every((i) => gone.includes(i));
  const seconds = SPEECH.reduce((s, w, i) => s + (gone.includes(i) ? 0 : w[1]), 0);
  return (
    <div ref={ref} className="flex flex-col gap-6">
      <p className="text-xl font-medium leading-[1.9] sm:text-2xl sm:leading-[1.9]">
        {SPEECH.map(([w, , wrong], i) => {
          const out = gone.includes(i);
          return (
            <button
              key={i}
              type="button"
              onClick={() => cut(i)}
              aria-pressed={out}
              title={out ? "Regresar esta palabra" : "Quitar esta palabra"}
              className={`mr-[0.1em] rounded-md px-1 py-1 leading-tight transition-colors duration-200 focus-visible:outline focus-visible:outline-2 focus-visible:outline-brand-500 ${
                out ? "text-[#5C6A70] line-through decoration-2" : wrong ? "bg-[#4A3A1C] text-[#FFD58A] hover:bg-[#5C4823]" : "text-[#F2F5F4] hover:bg-white/10"
              }`}
            >
              {w}
            </button>
          );
        })}
      </p>
      <div className="flex h-20 items-center overflow-hidden rounded-2xl bg-[#0E1317] px-3" aria-hidden>
        {SPEECH.map(([, length, wrong], i) => (
          <span
            key={i}
            className="flex h-full min-w-0 basis-0 items-center justify-evenly overflow-hidden transition-[flex-grow,opacity] duration-500 ease-[cubic-bezier(.3,1,.4,1)] motion-reduce:transition-none"
            style={{ flexGrow: gone.includes(i) ? 0.0001 : length, opacity: gone.includes(i) ? 0 : 1 }}
          >
            {Array.from({ length: Math.max(2, Math.round(length * 8)) }, (_, b) => (
              <span key={b} className={`w-[3px] shrink-0 rounded-full ${wrong ? "bg-[#E4B45B]" : "bg-brand-500"}`} style={{ height: `${wave(i, b)}%` }} />
            ))}
          </span>
        ))}
      </div>
      <div className="flex flex-wrap items-center justify-between gap-4">
        <button
          type="button"
          onClick={() => {
            setTouched(true);
            setGone(clean ? [] : BAD);
          }}
          className="inline-flex min-h-11 items-center rounded-full bg-white/10 px-5 text-[15px] font-semibold text-[#F2F5F4] transition hover:bg-white/20 focus-visible:outline focus-visible:outline-2 focus-visible:outline-brand-500"
        >
          {clean ? "Regresar todo" : "Quitar lo que salió mal"}
        </button>
        <p className="text-[#B7B9BA]" aria-live={touched ? "polite" : "off"}>
          El video dura <strong className="tabular-nums text-[#F2F5F4]">{seconds.toFixed(1)} s</strong>
        </p>
      </div>
    </div>
  );
}

// ── Fondo y formato ───────────────────────────────────────────────────────────
const BACKDROPS = [[cinta, "Cinta azul"], [coral, "Coral"], [arco, "Arco"], [flor, "Flor"], [bloques, "Bloques"], [orbe, "Orbe"]];
const SHAPES: { name: string; use: string; ratio: number; window: number }[] = [
  { name: "16:9", use: "YouTube", ratio: 16 / 9, window: 78 },
  { name: "9:16", use: "TikTok y Reels", ratio: 9 / 16, window: 172 },
  { name: "1:1", use: "Publicaciones", ratio: 1, window: 112 },
];

export function BackdropDemo() {
  const [bg, setBg] = useState(1);
  const [shape, setShape] = useState(0);
  const [touched, setTouched] = useState(false);
  const [ref, inView] = useInView<HTMLDivElement>(0.5);
  const s = SHAPES[shape];
  // Pasa por los fondos y los formatos hasta que alguien elige uno.
  useEffect(() => {
    if (!inView || touched || calm()) return;
    const t = setTimeout(() => {
      setBg((b) => (b + 1) % BACKDROPS.length);
      setShape((v) => (v + 1) % SHAPES.length);
    }, 2400);
    return () => clearTimeout(t);
  }, [inView, touched, bg]);
  return (
    <div ref={ref} className="flex flex-col gap-5">
      <div className="grid h-[--h] grid-cols-1 place-items-center [--h:186px] sm:[--h:340px]">
        <div
          className="relative h-full max-w-full overflow-hidden rounded-2xl transition-[width] duration-500 ease-[cubic-bezier(.3,1.2,.4,1)] motion-reduce:transition-none"
          style={{ width: `calc(var(--h) * ${s.ratio})` }}
        >
          {BACKDROPS.map(([src, name], i) => (
            <SafeImg key={name} src={src} alt="" loading="lazy" className={`absolute inset-0 h-full w-full object-cover transition-opacity duration-500 ${i === bg ? "" : "opacity-0"}`} />
          ))}
          <SafeImg
            src={ventana}
            alt="Ventana de una app con la lista de pedidos de una panadería"
            loading="lazy"
            className="absolute left-1/2 top-1/2 max-w-none -translate-x-1/2 -translate-y-1/2 rounded-lg shadow-[0_18px_40px_rgba(0,0,0,0.45)] transition-[width] duration-500 motion-reduce:transition-none"
            style={{ width: `${s.window}%` }}
          />
        </div>
      </div>
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div className="flex flex-wrap gap-2.5" role="group" aria-label="Fondo">
          {BACKDROPS.map(([src, name], i) => (
            <button
              key={name}
              type="button"
              aria-label={name}
              aria-pressed={i === bg}
              onClick={() => {
                setTouched(true);
                setBg(i);
              }}
              className={`h-10 w-10 overflow-hidden rounded-xl transition hover:scale-110 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand-500 ${i === bg ? "ring-2 ring-brand-500 ring-offset-2 ring-offset-[#151D23]" : ""}`}
            >
              <SafeImg src={src} alt="" loading="lazy" className="h-full w-full object-cover" />
            </button>
          ))}
        </div>
        <div className="flex rounded-full bg-[#0E1317] p-1" role="group" aria-label="Formato">
          {SHAPES.map((f, i) => (
            <button
              key={f.name}
              type="button"
              title={f.use}
              aria-pressed={i === shape}
              onClick={() => {
                setTouched(true);
                setShape(i);
              }}
              className={`min-h-10 rounded-full px-4 text-sm font-semibold transition focus-visible:outline focus-visible:outline-2 focus-visible:outline-brand-500 ${i === shape ? "bg-brand-500 text-[#0E1317]" : "text-[#B7B9BA] hover:text-white"}`}
            >
              {f.name}
            </button>
          ))}
        </div>
      </div>
    </div>
  );
}

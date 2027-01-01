// Recorrido por el editor: al bajar la página, la cámara se acerca a cada parte, igual que en los videos de la app.
import { useEffect, useRef, useState } from "react";
import editor from "~/assets/geekstudio/editor.webp";
import { SafeImg } from "./SafeImg";

/** `x` y `y` son el punto de la captura (0 a 1) que queda al centro; `zoom`, cuánto se acerca. */
const STEPS = [
  {
    title: "El editor se abre con los acercamientos puestos",
    body: "Tu video ya trae fondo, cursor grande y cámara en movimiento. Si te gusta así, lo exportas.",
    x: 0.5, y: 0.5, zoom: 1,
  },
  {
    title: "Te acerca a donde haces clic",
    body: "La cámara sigue a tu cursor. Si quieres otro encuadre, arrastras un recuadro sobre el video.",
    x: 0.5, y: 0.42, zoom: 1.9,
  },
  {
    title: "Ves cada corte en la línea de tiempo",
    body: "Partes el video donde quieras y quitas lo que sobra. Si te arrepientes, regresas el pedazo.",
    x: 0.52, y: 0.9, zoom: 2,
  },
  {
    title: "Ajustas el fondo, el margen y el cursor",
    body: "Mueves un control y lo ves al momento. También puedes usar tu propia foto de fondo.",
    x: 0.9, y: 0.4, zoom: 2.3,
  },
];

/** Mueve la captura sin enseñar sus orillas. */
function camera({ x, y, zoom }: (typeof STEPS)[number]) {
  const shift = (p: number) => Math.min(0, Math.max(1 - zoom, 0.5 - p * zoom)) * 100;
  return `translate(${shift(x).toFixed(2)}%, ${shift(y).toFixed(2)}%) scale(${zoom})`;
}

export function CameraTour() {
  const [step, setStep] = useState(0);
  const list = useRef<HTMLOListElement>(null);
  useEffect(() => {
    const items = [...list.current!.children];
    // En el teléfono la captura ocupa la parte de arriba; el paso activo es el que va debajo.
    const wide = window.matchMedia("(min-width: 1024px)");
    let io: IntersectionObserver;
    const watch = () => {
      io?.disconnect();
      io = new IntersectionObserver(
        (entries) => entries.forEach((e) => e.isIntersecting && setStep(items.indexOf(e.target))),
        { rootMargin: wide.matches ? "-50% 0px -49% 0px" : "-66% 0px -33% 0px" },
      );
      items.forEach((el) => io.observe(el));
    };
    watch();
    wide.addEventListener("change", watch);
    return () => {
      io.disconnect();
      wide.removeEventListener("change", watch);
    };
  }, []);

  return (
    <div className="lg:grid lg:grid-cols-[minmax(0,1fr)_minmax(0,1.9fr)] lg:gap-14">
      <div className="sticky top-14 z-10 -mx-5 bg-background px-5 pb-4 pt-3 lg:order-2 lg:top-[calc(50vh-15rem)] lg:mx-0 lg:self-start lg:p-0">
        <div className="relative aspect-[16/10] overflow-hidden rounded-2xl bg-[#141B20] shadow-[0_30px_70px_-20px_rgba(0,0,0,0.8)] sm:rounded-3xl">
          <SafeImg
            src={editor}
            alt="Editor de Geek Studio con la vista previa del video, los fondos y la línea de tiempo con cortes y acercamientos"
            width={1600}
            height={1000}
            loading="lazy"
            className="h-full w-full max-w-none origin-top-left object-cover transition-transform duration-[1100ms] ease-[cubic-bezier(.6,0,.15,1)] motion-reduce:transition-none"
            style={{ transform: camera(STEPS[step]) }}
          />
        </div>
      </div>
      <ol ref={list} className="lg:py-[calc(50vh-17rem)]">
        {STEPS.map((s, i) => (
          <li
            key={s.title}
            className={`flex min-h-[46vh] flex-col justify-center transition-opacity duration-500 lg:min-h-[62vh] ${i === step ? "" : "opacity-40"}`}
          >
            <h3 className="text-balance text-2xl font-bold tracking-tight text-[#F2F5F4] sm:text-3xl">{s.title}</h3>
            <p className="mt-3 max-w-[40ch] text-lg leading-relaxed text-[#B7B9BA]">{s.body}</p>
          </li>
        ))}
      </ol>
    </div>
  );
}

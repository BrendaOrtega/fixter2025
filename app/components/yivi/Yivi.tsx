// Yivi viva: el mismo rig de video.ghosty.studio (`ship.js`), cargado desde allá para que sea una sola pieza.
// Mientras carga, o si no llega, se ve el dibujo fijo, con el mismo encuadre. El rig ya respeta «menos movimiento».
import { useEffect, useRef } from "react";
import still from "~/assets/yivi/yivi.svg";

export type YiviMood = "idle" | "hello" | "happy" | "working" | "search" | "celebrate" | "dance" | "surprised" | "yes";
type Ship = { set: (state: string) => void };
type Rig = { mount: (host: HTMLElement, state: string) => Ship };
declare global {
  interface Window {
    Ship?: Rig;
  }
}

const loadScript = (src: string) =>
  new Promise<void>((resolve, reject) => {
    const el = document.createElement("script");
    el.src = src;
    el.onload = () => resolve();
    el.onerror = () => reject(new Error(src));
    document.head.append(el);
  });

let rig: Promise<Rig> | null = null;
const loadRig = () =>
  (rig ??= (async () => {
    // En orden: `ship.js` usa las curvas al arrancar.
    if (!window.Ship) for (const file of ["curves.js", "ship.js"]) await loadScript(`https://video.ghosty.studio/${file}`);
    if (!window.Ship) throw new Error("rig de Yivi");
    return window.Ship;
  })().catch((e) => {
    rig = null;
    throw e;
  }));

// Siempre el mismo objeto: React no debe volver a tocar lo que dibuja el rig.
const STILL = { __html: `<img src="${still}" alt="" width="640" height="640" style="display:block;width:100%;height:auto">` };

export function Yivi({ mood = "idle", className = "" }: { mood?: YiviMood; className?: string }) {
  const host = useRef<HTMLSpanElement>(null);
  const ship = useRef<Ship | null>(null);
  const wanted = useRef<YiviMood>(mood);
  wanted.current = mood;
  // El rig dibuja todo lo que siga en el documento, se vea o no. Por eso va en un cajón que se quita al salir de la
  // vista (queda el dibujo fijo, del mismo tamaño) y se pone otra vez al volver.
  useEffect(() => {
    const box = host.current!;
    let near = false;
    const io = new IntersectionObserver(
      ([e]) => {
        near = e.isIntersecting;
        if (!near) {
          if (ship.current) box.innerHTML = STILL.__html;
          ship.current = null;
          return;
        }
        loadRig().then(
          (r) => {
            if (!near || ship.current) return;
            const stage = document.createElement("span");
            stage.style.display = "block";
            box.replaceChildren(stage);
            ship.current = r.mount(stage, wanted.current);
          },
          () => {},
        );
      },
      { rootMargin: "120px" },
    );
    io.observe(box);
    return () => {
      near = false;
      ship.current = null;
      io.disconnect();
    };
  }, []);
  useEffect(() => ship.current?.set(mood), [mood]);
  return (
    <span
      ref={host}
      aria-hidden="true"
      className={`pointer-events-none block [&_svg]:block [&_svg]:w-full [&_svg]:overflow-visible ${className}`}
      dangerouslySetInnerHTML={STILL}
    />
  );
}

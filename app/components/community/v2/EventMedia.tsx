import { useEffect, useRef, useState } from "react";

// Portada de un evento: imagen o video. El video arranca solo y en silencio, en bucle, y nunca se
// detiene: tocarlo sólo prende o apaga el sonido. Al prenderlo vuelve a empezar, para oírlo completo.

/** La llave del archivo va en la URL (`/api/wall-image?key=…mp4`): la extensión dice si es video. */
export const isVideoUrl = (url: string) => /\.mp4(?:$|[?&#])/i.test(url);

export function EventMedia({
  src,
  title,
  className = "",
  mediaClassName = "w-full",
  video = isVideoUrl(src),
}: {
  src: string;
  title: string;
  /** Clases del contenedor (márgenes, ancho). */
  className?: string;
  /** Clases de la imagen o del video (tamaño, esquinas). */
  mediaClassName?: string;
  /** Para vistas previas locales (`blob:`), cuya URL no trae extensión. */
  video?: boolean;
}) {
  if (!video) {
    return <img src={src} alt={`Imagen de «${title}»`} className={`${className} ${mediaClassName} object-contain`} />;
  }
  return <LoopVideo key={src} src={src} title={title} className={className} mediaClassName={mediaClassName} />;
}

function LoopVideo({ src, title, className, mediaClassName }: { src: string; title: string; className: string; mediaClassName: string }) {
  const ref = useRef<HTMLVideoElement>(null);
  const [muted, setMuted] = useState(true);

  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    // React no escribe el atributo `muted` en el HTML del servidor y sin él el navegador bloquea el
    // arranque automático: se pone a mano y se vuelve a pedir.
    el.muted = true;
    const keepPlaying = () => {
      if (document.visibilityState === "visible" && el.paused) el.play().catch(() => {});
    };
    keepPlaying();
    el.addEventListener("pause", keepPlaying);
    el.addEventListener("canplay", keepPlaying);
    document.addEventListener("visibilitychange", keepPlaying);
    return () => {
      el.removeEventListener("pause", keepPlaying);
      el.removeEventListener("canplay", keepPlaying);
      document.removeEventListener("visibilitychange", keepPlaying);
    };
  }, []);

  function toggleSound() {
    const el = ref.current;
    if (!el) return;
    const next = !el.muted;
    if (!next) el.currentTime = 0;
    el.muted = next;
    setMuted(next);
    // Si el navegador no deja sonar, sigue en silencio: el movimiento nunca se detiene.
    el.play().catch(() => {
      el.muted = true;
      setMuted(true);
      el.play().catch(() => {});
    });
  }

  return (
    <div className={`relative ${className}`}>
      <video
        ref={ref}
        src={src}
        autoPlay
        muted
        loop
        playsInline
        preload="auto"
        disablePictureInPicture
        aria-label={`Video de «${title}»`}
        className={`block ${mediaClassName} object-contain`}
      />
      <button
        type="button"
        onClick={toggleSound}
        aria-label={muted ? "Activar el sonido y ver desde el inicio" : "Silenciar el video"}
        className="group absolute inset-0 flex cursor-pointer items-end justify-end p-2.5 focus-visible:outline-2 focus-visible:outline-brand-500"
      >
        <span className="grid size-10 place-items-center rounded-full bg-background/85 text-[#F2F5F4] transition-colors group-hover:text-brand-500">
          <svg viewBox="0 0 24 24" className="size-5" fill="none" stroke="currentColor" strokeWidth={2} strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
            <path d="M11 5 6 9H3v6h3l5 4z" fill="currentColor" />
            {muted ? <path d="m16 9 5 6m0-6-5 6" /> : <path d="M15.5 8.5a5 5 0 0 1 0 7M18.5 5.5a9 9 0 0 1 0 13" />}
          </svg>
        </span>
      </button>
    </div>
  );
}

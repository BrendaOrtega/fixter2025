import { useRef, useState } from "react";
import { FiVolume2, FiVolumeX } from "react-icons/fi";

/**
 * Short vertical de las landings: autoplay mudo (lo único que el navegador deja arrancar solo),
 * sin controles. El botón grande de sonido lo reinicia desde el principio: la narración y el golpe
 * de la música sólo tienen sentido completos. Porte fiel de `MutedShort` de ghosty-studio, con la
 * paleta de FixterGeek.
 */
export function MutedShort({ src, poster, onUnmute }: { src: string; poster: string; onUnmute?: () => void }) {
  const ref = useRef<HTMLVideoElement>(null);
  const [muted, setMuted] = useState(true);
  const toggle = () => {
    const v = ref.current;
    if (!v) return;
    if (muted) {
      v.currentTime = 0;
      v.muted = false;
      void v.play();
      onUnmute?.();
    } else {
      v.muted = true;
    }
    setMuted(!muted);
  };
  return (
    <div className="relative w-full max-w-[300px]">
      <video
        ref={ref}
        src={src}
        poster={poster}
        className="aspect-[9/16] w-full rounded-[1.75rem] border-[6px] border-[#19262A] bg-[#0E1317] shadow-[0_30px_60px_-25px_rgba(0,0,0,0.75)]"
        autoPlay
        muted
        loop
        playsInline
        preload="auto"
      />
      <button
        type="button"
        onClick={toggle}
        className={
          "absolute bottom-6 left-1/2 inline-flex h-10 -translate-x-1/2 items-center gap-2 whitespace-nowrap rounded-full px-4 text-sm font-semibold shadow-lg transition-colors " +
          (muted ? "bg-[#F2F5F4] text-[#0E1317] hover:bg-[#85DDCB]" : "bg-[#0E1317]/70 text-[#F2F5F4] hover:bg-[#0E1317]")
        }
        aria-label={muted ? "Escuchar con sonido" : "Silenciar"}
      >
        {muted ? <FiVolume2 className="h-4 w-4" aria-hidden /> : <FiVolumeX className="h-4 w-4" aria-hidden />}
        {muted ? "Escúchalo con sonido" : "Silenciar"}
      </button>
    </div>
  );
}

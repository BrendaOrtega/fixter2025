// Íconos de línea de la casa del club (v2). Mismos trazos que el mockup aprobado
// (docs/club-rediseno/mockup-comunidad-v2.html).

const PATHS = {
  wall: (
    <>
      <rect x="4" y="5" width="16" height="5" rx="1.5" />
      <rect x="4" y="14" width="16" height="5" rx="1.5" />
    </>
  ),
  calendar: (
    <>
      <rect x="4" y="5" width="16" height="15" rx="2" />
      <path d="M4 10h16M8 3v4M16 3v4" />
    </>
  ),
  recording: (
    <>
      <rect x="3" y="5" width="18" height="14" rx="2" />
      <path d="m10 9 5 3-5 3z" />
    </>
  ),
  book: (
    <>
      <path d="M5 4h12a2 2 0 0 1 2 2v14H7a2 2 0 0 1-2-2z" />
      <path d="M5 17h14" />
    </>
  ),
  person: (
    <>
      <circle cx="12" cy="8" r="4" />
      <path d="M4 21a8 8 0 0 1 16 0" />
    </>
  ),
  settings: (
    <>
      <path d="M4 7h9M19 7h1M4 17h1M11 17h9" />
      <circle cx="16" cy="7" r="2.5" />
      <circle cx="8" cy="17" r="2.5" />
    </>
  ),
  // videopodcast del club: micrófono
  mic: (
    <>
      <rect x="9" y="3" width="6" height="11" rx="3" />
      <path d="M6 11a6 6 0 0 0 12 0M12 17v4M9 21h6" />
    </>
  ),
  // quiz en vivo: tarjeta con signo de pregunta
  quiz: (
    <>
      <rect x="4" y="4" width="16" height="16" rx="3" />
      <path d="M9.5 9.5a2.5 2.5 0 1 1 3.6 2.2c-.7.4-1.1.9-1.1 1.8M12 16.5v.1" />
    </>
  ),
  image: (
    <>
      <rect x="3" y="5" width="18" height="14" rx="2" />
      <circle cx="9" cy="10" r="1.6" />
      <path d="m5 18 5-5 3 3 3-3 3 3" />
    </>
  ),
  heart: <path d="M12 20s-7-4.5-7-10a4 4 0 0 1 7-2.5A4 4 0 0 1 19 10c0 5.5-7 10-7 10z" />,
  bubble: <path d="M5 5h14v11H10l-5 4z" />,
  back: <path d="m14 6-6 6 6 6" />,
  close: <path d="M6 6l12 12M18 6 6 18" />,
  // «Mundo»: planeta con anillo
  world: (
    <>
      <circle cx="12" cy="12" r="6" />
      <path d="M5.2 14.6C3 16.2 2 17.7 2.6 18.6c1 1.5 6-.2 11.2-3.7S22.400 7.3 21.4 5.800c-.6-.9-2.4-.7-4.8.3" />
    </>
  ),
  // nave (selector «Mi nave»)
  ship: (
    <>
      <path d="M12 3c3 2.5 4.5 6 4.5 10v3h-9v-3C7.500 9 9 5.500 12 3z" />
      <circle cx="12" cy="10" r="1.8" />
      <path d="M7.5 13 5 16v3l2.5-1.500M16.500 13 19 16v3l-2.500-1.500M10.500 19v2M13.500 19v2" />
    </>
  ),
  // chat del Mundo: globo de texto
  chat: <path d="M5 5h14a2 2 0 0 1 2 2v8a2 2 0 0 1-2 2h-7l-4 3.5V17H5a2 2 0 0 1-2-2V7a2 2 0 0 1 2-2z" />,
  // sonido encendido / apagado
  sound: <path d="M4 10v4h3l5 4V6l-5 4zM16 9a4 4 0 0 1 0 6M18.5 6.5a8 8 0 0 1 0 11" />,
  mute: <path d="M4 10v4h3l5 4V6l-5 4zM16 9.5l5 5M21 9.5l-5 5" />,
  expand: <path d="M9 4H4v5M15 4h5v5M9 20H4v-5M15 20h5v-5" />,
  collapse: <path d="M4 9h5V4M20 9h-5V4M4 15h5v5M20 15h-5v5" />,
} as const;

export type IconName = keyof typeof PATHS;

export function Icon({
  name,
  className = "h-[18px] w-[18px]",
  filled = false,
}: {
  name: IconName;
  className?: string;
  /** Relleno con el color del texto (el corazón ya marcado). */
  filled?: boolean;
}) {
  return (
    <svg
      viewBox="0 0 24 24"
      aria-hidden
      className={`shrink-0 ${className}`}
      fill={filled ? "currentColor" : "none"}
      stroke="currentColor"
      strokeWidth={1.6}
      strokeLinecap="round"
      strokeLinejoin="round"
    >
      {PATHS[name]}
    </svg>
  );
}

/** Tres puntos del menú: van rellenos, no en línea. */
export function DotsIcon() {
  return (
    <svg viewBox="0 0 24 24" aria-hidden className="h-[18px] w-[18px] shrink-0" fill="currentColor">
      <circle cx="5" cy="12" r="1.7" />
      <circle cx="12" cy="12" r="1.7" />
      <circle cx="19" cy="12" r="1.7" />
    </svg>
  );
}

/** Triángulo de reproducir, relleno. */
export function PlayIcon({ className = "h-3.5 w-3.5" }: { className?: string }) {
  return (
    <svg viewBox="0 0 24 24" aria-hidden className={`shrink-0 ${className}`} fill="currentColor">
      <path d="M7 4l13 8-13 8z" />
    </svg>
  );
}

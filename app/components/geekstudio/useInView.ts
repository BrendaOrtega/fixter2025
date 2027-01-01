import { useEffect, useRef, useState } from "react";

/** Dice si el elemento está a la vista. Las animaciones se pausan fuera de pantalla para no gastar batería. */
export function useInView<T extends HTMLElement>(threshold = 0.4) {
  const ref = useRef<T>(null);
  const [inView, setInView] = useState(false);
  useEffect(() => {
    const io = new IntersectionObserver(([e]) => setInView(e.isIntersecting), { threshold });
    io.observe(ref.current!);
    return () => io.disconnect();
  }, [threshold]);
  return [ref, inView] as const;
}

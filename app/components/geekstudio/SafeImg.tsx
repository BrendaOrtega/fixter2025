// Imagen que se vuelve a pedir si la descarga falla. Sin esto, un corte de red deja el ícono roto hasta recargar.
import { useEffect, useRef, useState, type ImgHTMLAttributes } from "react";

const RETRIES = 5; // con esperas crecientes cubre unos 18 s: lo que tarda en volver el servidor tras un deploy

export function SafeImg({ src, alt, ...rest }: ImgHTMLAttributes<HTMLImageElement> & { src: string; alt: string }) {
  const ref = useRef<HTMLImageElement>(null);
  const timer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);
  const [attempt, setAttempt] = useState(0);
  const retry = () => {
    if (attempt >= RETRIES) return;
    clearTimeout(timer.current);
    timer.current = setTimeout(() => setAttempt(attempt + 1), 1200 * (attempt + 1));
  };
  useEffect(() => {
    // Si falló antes de que cargara React, `onError` ya no avisa.
    const img = ref.current;
    if (attempt === 0 && img?.complete && img.currentSrc && !img.naturalWidth) retry();
    return () => clearTimeout(timer.current);
  }, [attempt]);
  return <img ref={ref} {...rest} alt={alt} src={attempt ? `${src}${src.includes("?") ? "&" : "?"}r=${attempt}` : src} onError={retry} />;
}

import { NavBar } from "../components/common/NavBar";
import { useEffect, type ReactNode } from "react";
import { GlobalBanner } from "~/components/common/GlobalBanner";
import { WebinarBanner } from "~/components/common/WebinarBanner";
import { useFetcher, useLocation } from "react-router";

export const MainLayout = ({ children }: { children: ReactNode }) => {
  const fetcher = useFetcher();
  const location = useLocation();

  useEffect(() => {
    fetcher.submit({ intent: "self" }, { action: "/api/user", method: "post" });
  }, []);

  const user = fetcher.data?.user;

  // Ocultar navbar en rutas de libros, admin y viewer
  const isBookRoute = location.pathname.startsWith('/libros/');
  const isAdminRoute = location.pathname === '/admin' || location.pathname.startsWith('/admin/');
  // La URL canónica del reproductor dejó de ser `/viewer`: ahora es
  // `/cursos/:curso/:video`. Al detectar solo "/viewer", la navbar y el promo
  // flotante volvieron a aparecer encima del video.
  const isViewerRoute =
    location.pathname.includes('/viewer') ||
    /^\/cursos\/[^/]+\/[^/]+$/.test(location.pathname);
  const isCoachRoute = location.pathname.startsWith('/coach');
  const isExcalidrawDemo = location.pathname === '/excalidraw-demo';
  const isSecuenciasRoute =
    location.pathname.startsWith('/secuencias') ||
    location.pathname === '/s' ||
    location.pathname.startsWith('/s/');
  // El promo flotante promociona Animaciones con AI; no mostrarlo en su propia landing
  const isSistemasRoute = location.pathname.startsWith('/animaciones-ai');
  // Landing de una sola pantalla: el promo flotante la taparía
  // /software-factory y /anti-factory son la misma landing: el botón flotante tapaba su CTA.
  const isFactoryRoute = location.pathname.startsWith('/software-factory') || location.pathname.startsWith('/anti-factory');
  // Reproductor para insertar en otro sitio (iframe): sólo el video.
  const isEmbedRoute = location.pathname.startsWith('/en-vivo/embed/');

  return (
    <>
      {!isBookRoute && !isAdminRoute && !isExcalidrawDemo && !isEmbedRoute && <NavBar user={user} />}
      {children}
      {/* FloatingPromo (Software Factory, «Próximamente») apagado el 7-dic-2026: la promo caducó. */}
      {/* <WebinarBanner /> */}
      {/* <GlobalBanner /> */}
    </>
  );
};

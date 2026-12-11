import type { ReactNode } from "react";

// Carpeta de vidrio esmerilado (receta motion-lab `glass-folder`, réplica de un loop de Blender, 9-dic-2026).
// La tapa gira hacia el frente sobre su bisagra inferior, se aclara y deja asomar lo de adentro (`children`).
// Abre en 1.6 s desacelerando y cierra en 1.0 s, igual que el original. Todo es CSS: sin video ni JS.
// Se abre con `open` o con hover sobre el ancestro que tenga la clase `group/folder`.
// Lineamientos para usarla o crear otro objeto (caja, sobre): videos/_shared/recipes/motion-lab/glass-folder/SKILL.md

const FLAP_BASE =
  "absolute left-[-3.5%] right-[-3.5%] top-[21%] bottom-[3%] origin-bottom rounded-[14%_14%_12%_12%/18%_18%_14%_14%] " +
  "transition-[transform,background-color,box-shadow,backdrop-filter] motion-reduce:transition-none";
const FLAP_CLOSED =
  "[transform:rotateX(0deg)] bg-[rgba(133,221,203,0.55)] backdrop-blur-[8px] duration-1000 ease-[cubic-bezier(.65,0,.35,1)] " +
  "shadow-[inset_0_1px_0_rgba(255,255,255,.7),inset_0_0_4px_1px_rgba(40,90,80,.2)] " +
  // hover del padre: mismo estado que `open`, escrito literal para que Tailwind lo genere
  "group-hover/folder:[transform:rotateX(-32deg)] group-hover/folder:bg-[rgba(133,221,203,0.14)] group-hover/folder:backdrop-blur-[2px] " +
  "group-hover/folder:duration-[1600ms] group-hover/folder:ease-[cubic-bezier(.16,1,.3,1)] " +
  "group-hover/folder:shadow-[inset_0_1px_0_rgba(255,255,255,.8),inset_0_0_14px_5px_rgba(70,140,125,.65)]";
// Abierta fija (la carpeta elegida): la tapa NO gira, sólo se aclara, para que mida lo mismo que las demás
// (con el giro de -32° su borde bajaba ~10 px y se veía más chica). El giro queda para el hover.
const FLAP_OPEN =
  "[transform:rotateX(0deg)] bg-[rgba(133,221,203,0.3)] backdrop-blur-[3px] duration-[1600ms] ease-[cubic-bezier(.16,1,.3,1)] " +
  "shadow-[inset_0_1px_0_rgba(255,255,255,.8),inset_0_0_14px_5px_rgba(70,140,125,.65)]";

const INSIDE_BASE =
  "absolute left-[12%] right-[12%] top-[24%] h-[47%] overflow-hidden rounded-[8px] border-2 border-brand-500 bg-background " +
  "transition-[opacity,transform] duration-1000 ease-[cubic-bezier(.22,1,.36,1)] motion-reduce:transition-none";
const INSIDE_CLOSED =
  "opacity-0 translate-y-[30%] group-hover/folder:opacity-100 group-hover/folder:-translate-y-[22%]";
const INSIDE_OPEN = "opacity-100 -translate-y-[22%]";

export function GlassFolder({
  open = false,
  width = 112,
  children,
  className = "",
}: {
  open?: boolean;
  /** Ancho en px; el alto sale de la proporción 180×156 (lámina visible ~5:4, como la carpeta de macOS). */
  width?: number;
  /** Lo que asoma al abrir: un póster, un ícono, un número. */
  children?: ReactNode;
  className?: string;
}) {
  return (
    <span aria-hidden className={`relative block shrink-0 ${className}`} style={{ width, height: (width * 156) / 180 }}>
      {/* sombra de contacto */}
      <span className="absolute inset-x-[6%] bottom-[-10%] h-[18%] rounded-[50%] bg-black opacity-50 blur-[10px]" />
      {/* lámina trasera con pestaña (10-dic: más alta; con 180×140 se veía aplastada, 95×67 px) */}
      <svg viewBox="0 0 180 156" className="absolute inset-0 h-full w-full">
        <path d="M8 26 Q8 16 18 16 H66 Q72 16 75 20 L84 30 H162 Q172 30 172 40 V148 H8 Z" fill="#5fb9a6" />
      </svg>
      <span className={`${INSIDE_BASE} ${open ? INSIDE_OPEN : INSIDE_CLOSED}`}>{children}</span>
      {/* tapa de vidrio: perspectiva larga para que el canto se abra poco, como en el render */}
      <span className="absolute inset-0 [perspective:700px]">
        <span className={`${FLAP_BASE} ${open ? FLAP_OPEN : FLAP_CLOSED}`} />
      </span>
    </span>
  );
}

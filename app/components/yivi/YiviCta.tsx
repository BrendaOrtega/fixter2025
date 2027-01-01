// Los botones que llevan a Ghosty Video: dicen desde qué lugar se tocaron y de dónde venía la visita.
import type { ReactNode } from "react";
import { arrivedFrom, ghostyVideoUrl, recordClick, type ClickLabel } from "~/lib/clicks";

export function YiviCta({ place, to = "/", className, children = "Hacer mi video" }: { place: ClickLabel; to?: string; className: string; children?: ReactNode }) {
  return (
    <a
      href={ghostyVideoUrl(to, place)}
      target="_blank"
      rel="noopener"
      className={className}
      onClick={(e) => {
        e.currentTarget.href = ghostyVideoUrl(to, place, arrivedFrom());
        recordClick(place);
      }}
    >
      {children}
    </a>
  );
}

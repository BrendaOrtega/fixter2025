import { useEffect, useState } from "react";
import { Check, Link2 } from "lucide-react";
import { btnGhost } from "./ui";

// «Copiar liga de invitación» (17-dic-2026): la landing pública de un evento, para mandarla por
// WhatsApp o redes. La abre cualquiera, sin sesión.

const SITE = "https://www.fixtergeek.com";

/** Ruta pública de la invitación a un evento del club. */
export const invitePath = (slug: string, eventId: string) => `/comunidad/${slug}/invitacion/${eventId}`;
export const inviteUrl = (slug: string, eventId: string) => `${SITE}${invitePath(slug, eventId)}`;

export function CopyInviteLink({
  slug,
  eventId,
  variant = "button",
  className = "",
}: {
  slug: string;
  eventId: string;
  /** `icon`: botón cuadrado de la lista de eventos del panel. */
  variant?: "button" | "icon";
  className?: string;
}) {
  const [copied, setCopied] = useState(false);
  useEffect(() => {
    if (!copied) return;
    const id = setTimeout(() => setCopied(false), 2000);
    return () => clearTimeout(id);
  }, [copied]);

  async function copy() {
    const url = inviteUrl(slug, eventId);
    try {
      await navigator.clipboard.writeText(url);
      setCopied(true);
    } catch {
      // Sin permiso para el portapapeles (iframe, http): se enseña la liga para copiarla a mano.
      window.prompt("Copia la liga de invitación:", url);
    }
  }

  const label = copied ? "Liga copiada" : "Copiar liga de invitación";
  if (variant === "icon") {
    return (
      <button type="button" onClick={copy} className={className} title={label} aria-label={label}>
        {copied ? <Check size={16} /> : <Link2 size={16} />}
      </button>
    );
  }
  return (
    <button type="button" onClick={copy} className={`${btnGhost} ${className}`} aria-live="polite">
      {copied ? <Check size={15} aria-hidden /> : <Link2 size={15} aria-hidden />}
      {label}
    </button>
  );
}

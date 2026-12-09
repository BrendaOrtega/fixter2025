// Banner de las landings de comunidad que manda a `/en-vivo`.
// Hasta el 9-dic-2026 aquí vivían las «cajas de llamadas» (Asesoría, Taller, Evento) con precios y
// límites propios que contradecían a los planes de `/en-vivo`. La única fuente ahora es
// `app/lib/live-plans.ts`: este banner sólo lee de ahí.
import { formatPrice, livePlans } from "~/lib/live-plans";

const monthly = livePlans.filter((p) => p.billing === "month");
const cheapest = Math.min(...monthly.map((p) => p.priceMxn));

/** Landing de una comunidad: una sola línea que manda a los planes de transmisión. */
export function CallBoxBand() {
  return (
    <a
      href="/en-vivo#precios"
      className="mt-16 flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-brand-100/10 bg-brand-900/40 px-5 py-4 transition hover:border-brand-500/50"
    >
      <span className="text-sm text-brand-100">
        <strong className="text-white">¿Das clases o eventos en vivo?</strong> Ten tu propia sala como la de esta
        comunidad y transmite a tu canal de YouTube, desde {formatPrice(cheapest)} MXN al mes.
      </span>
      <span className="text-sm font-semibold text-brand-500">Ver los planes →</span>
    </a>
  );
}

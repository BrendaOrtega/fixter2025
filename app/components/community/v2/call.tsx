import { Suspense, createContext, useContext, useEffect, useState, type ReactNode } from "react";
import { Await, Form, Link, useActionData, useFetcher, useNavigation } from "react-router";
import { Avatar, btn, btnGhost } from "./ui";
import type { ClubData, ClubEvent } from "./types";
import { CallRoom } from "../CallRoom";

// La llamada en vivo en la casa v2: mismos `intent` que la página de hoy (call, rec-start,
// rec-stop), sólo cambia cómo se ve.

const CDMX = "America/Mexico_City";

/** Reloj del cliente. `null` en el servidor y en el primer pintado: nada depende de la hora ahí. */
export function useNow(everyMs = 30_000) {
  const [now, setNow] = useState<number | null>(null);
  useEffect(() => {
    setNow(Date.now());
    const id = setInterval(() => setNow(Date.now()), everyMs);
    return () => clearInterval(id);
  }, [everyMs]);
  return now;
}

const dayKey = (d: Date | number) => new Date(d).toLocaleDateString("en-CA", { timeZone: CDMX });
const timeOf = (iso: string) =>
  new Date(iso).toLocaleTimeString("es-MX", { hour: "numeric", minute: "2-digit", timeZone: CDMX });

/** «2 h 14 min», «3 d 4 h» o «14 min». */
function remaining(ms: number) {
  const totalMin = Math.floor(ms / 60_000);
  if (totalMin < 1) return "menos de un minuto";
  const d = Math.floor(totalMin / 1440);
  const h = Math.floor((totalMin % 1440) / 60);
  const m = totalMin % 60;
  if (d > 0) return h > 0 ? `${d} d ${h} h` : `${d} d`;
  if (h > 0) return m > 0 ? `${h} h ${m} min` : `${h} h`;
  return `${m} min`;
}

/** Los textos de una llamada según la hora: etiqueta, cuándo es y qué falta. */
export function describeCall(event: ClubEvent, now: number | null) {
  const start = new Date(event.startsAt);
  const end = new Date(event.endsAt);
  const isLive = now !== null && now >= start.getTime() && now < end.getTime();
  // «Hoy» también se decide en el servidor (misma fecha salvo al filo de la medianoche).
  const isToday = dayKey(now ?? Date.now()) === dayKey(start);
  const weekday = start.toLocaleDateString("es-MX", { weekday: "long", timeZone: CDMX });
  const day = start.toLocaleDateString("es-MX", { day: "numeric", month: "short", timeZone: CDMX });
  const dayLabel = isToday ? "Hoy" : `${weekday.charAt(0).toUpperCase()}${weekday.slice(1)} ${day}`;
  const pill = isLive ? "EN VIVO" : event.open ? "ABIERTA" : `${dayLabel} · ${timeOf(event.startsAt)}`.toUpperCase();
  const status = isLive
    ? "La llamada ya empezó"
    : event.open
      ? `La sala ya está abierta · empieza a las ${timeOf(event.startsAt)}`
      : now === null || now >= start.getTime()
        ? "Se abre 15 minutos antes"
        : `Se abre 15 minutos antes · faltan ${remaining(start.getTime() - now)}`;
  return {
    isLive,
    pill,
    status,
    /** «Hoy · 7:00 p.m. – 10:00 p.m. (CDMX)» */
    when: `${dayLabel} · ${timeOf(event.startsAt)} – ${timeOf(event.endsAt)} (CDMX)`,
    month: start.toLocaleDateString("es-MX", { month: "short", timeZone: CDMX }).replace(".", "").toUpperCase(),
    dayOfMonth: start.toLocaleDateString("es-MX", { day: "numeric", timeZone: CDMX }),
  };
}

/** Hoja de calendario con mes y día. */
export function DateTile({ month, day }: { month: string; day: string }) {
  return (
    <div className="w-11 shrink-0 overflow-hidden rounded-lg border border-[#232D33] bg-[#141B20] text-center" suppressHydrationWarning>
      <span className="block bg-[#1C252B] text-[10px] font-semibold leading-4 tracking-wider text-[#7C8A8E]" suppressHydrationWarning>
        {month}
      </span>
      <span className="block text-[17px] font-bold leading-[26px] text-[#F2F5F4]" suppressHydrationWarning>
        {day}
      </span>
    </div>
  );
}

/**
 * Ventana de llamada del club (casa v2): la sala se abre encima de la página, sin salir de ella, y se
 * puede achicar a una esquina para seguir en el Mundo, el Muro o las grabaciones mientras escuchas.
 * Vive arriba de las secciones: cambiar de sección no la desmonta (su ticket es de un solo uso).
 */
type CallDockApi = { enter: () => void; entering: boolean; inCall: boolean; error?: string; paywallUrl?: string };
const CallDockContext = createContext<CallDockApi | null>(null);

export function CallDock({ slug, children }: { slug: string; children: ReactNode }) {
  const fetcher = useFetcher<{ callLink?: string; error?: string; paywallUrl?: string }>();
  const [src, setSrc] = useState<string | null>(null);
  const [small, setSmall] = useState(false);
  // La liga llega una vez por entrada; si ya hay sala abierta no se cambia (remontarla la tira).
  useEffect(() => {
    const link = fetcher.data?.callLink;
    if (fetcher.state === "idle" && link && !src) {
      setSrc(link); setSmall(false);
      // «Atrás» con la sala abierta: en vez de sacarte del club (y tirar la llamada), la minimiza.
      window.history.pushState({ ...(window.history.state ?? {}), callDock: true }, "");
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [fetcher.data, fetcher.state]);
  useEffect(() => {
    if (!src) return;
    const onPop = () => setSmall(true);
    window.addEventListener("popstate", onPop);
    return () => window.removeEventListener("popstate", onPop);
  }, [src]);
  const leave = () => {
    setSrc(null); setSmall(false);
    // Si la entrada de la sala sigue arriba del historial, se quita para que «atrás» vuelva a ser el de siempre.
    if (window.history.state?.callDock) window.history.back();
  };
  const inCall = !!src;
  // La sala llega con `lang=en` cuando el panel está en inglés: la barra de la ventana la sigue.
  const en = !!src && /[?&]lang=en(&|$)/.test(src);
  const api: CallDockApi = {
    enter: () => { if (inCall) setSmall(false); else fetcher.submit({ intent: "call", embed: "1" }, { method: "post" }); },
    entering: fetcher.state !== "idle",
    inCall,
    error: fetcher.state === "idle" && !inCall ? fetcher.data?.error : undefined,
    paywallUrl: fetcher.state === "idle" && !inCall ? fetcher.data?.paywallUrl : undefined,
  };
  return (
    <CallDockContext.Provider value={api}>
      {children}
      {src && (
        // Un solo contenedor que cambia de tamaño con clases: el iframe de adentro nunca se desmonta.
        <div
          className={
            small
              ? "fixed bottom-20 right-3 z-[2147483000] flex h-[min(34dvh,236px)] w-[min(92vw,380px)] flex-col overflow-hidden rounded-xl border border-[#232D33] bg-[#0E1317] shadow-lg lg:bottom-4 lg:right-4"
              : "fixed inset-0 z-[2147483000] flex flex-col bg-[#0E1317]"
          }
        >
          <div className="flex shrink-0 items-center gap-2 border-b border-[#232D33] bg-[#141B20] px-3 py-1.5">
            <span aria-hidden className="h-[7px] w-[7px] rounded-full bg-[#F08A80]" />
            <b className="min-w-0 flex-1 truncate text-[12.5px] font-semibold text-[#F2F5F4]">{en ? "Club call" : "Llamada del club"}</b>
            <button type="button" className={btnGhost} onClick={() => setSmall((v) => !v)}>
              {en ? (small ? "Expand" : "Minimize and stay in the club") : small ? "Ampliar" : "Minimizar y seguir en el club"}
            </button>
          </div>
          <CallRoom slug={slug} src={src} onLeave={leave} compact={small} />
        </div>
      )}
    </CallDockContext.Provider>
  );
}

/**
 * «Entrar a la llamada»: apagado hasta que la sala abre (15 min antes). Pide el ticket al dar clic.
 * El anfitrión (`host`) puede abrir su sala en cualquier momento: «Iniciar llamada ahora».
 */
export function EnterCallButton({
  event,
  label = "Entrar a la llamada",
  block = false,
  host = false,
}: {
  event: ClubEvent;
  label?: string;
  block?: boolean;
  host?: boolean;
}) {
  const navigation = useNavigation();
  const dock = useContext(CallDockContext);
  const entering = dock ? dock.entering : navigation.formData?.get("intent") === "call";
  const formData = useActionData<{ error?: string; paywallUrl?: string }>();
  const actionData = dock ? { error: dock.error, paywallUrl: dock.paywallUrl } : formData;
  if (dock?.inCall) {
    return (
      <div className={block ? "grid gap-1" : "grid justify-items-end gap-1"}>
        <button type="button" className={`${btn} ${block ? "w-full" : ""}`} onClick={dock.enter}>Volver a la llamada</button>
      </div>
    );
  }
  return (
    // Con ventana de llamada (casa v2) la sala se abre aquí mismo; sin ella, el formulario lleva a la página de la sala.
    <Form method="post" onSubmit={dock ? (e) => { e.preventDefault(); dock.enter(); } : undefined} className={block ? "grid gap-1" : "grid justify-items-end gap-1"}>
      <button
        name="intent"
        value="call"
        disabled={(!event.open && !host) || entering}
        aria-busy={entering}
        className={`${btn} ${block ? "w-full" : ""}`}
      >
        {entering ? "Abriendo la sala…" : !event.open && host ? "Iniciar llamada ahora" : label}
      </button>
      {actionData?.error && !entering && (
        <p role="alert" className="max-w-[16rem] text-xs text-[#F08A80]">
          {actionData.error}
        </p>
      )}
      {/* Sesión de paga sin compra: el aviso trae la liga para inscribirse. */}
      {actionData?.paywallUrl && !entering && (
        <Link to={actionData.paywallUrl} className={`${btn} ${block ? "w-full" : ""} text-center`}>
          Ver el taller
        </Link>
      )}
    </Form>
  );
}

/**
 * Confirmar asistencia: caras de quien ya confirmó, la cuenta y el botón «Voy». Optimista: el
 * botón y la cuenta cambian al clic y el servidor confirma después.
 */
export function RsvpControl({ event, me, block = false }: { event: ClubEvent; me: ClubData["me"]; block?: boolean }) {
  const fetcher = useFetcher<{ error?: string }>();
  const pending = fetcher.state !== "idle";
  const { going } = event;
  const mine = pending ? !going.mine : going.mine;
  const count = Math.max(0, going.count + (pending ? (going.mine ? -1 : 1) : 0));
  const others = going.people.filter((p) => p.id !== me?.id);
  const faces = (mine && me ? [me, ...others] : others).slice(0, 6);
  return (
    <div className={`flex flex-wrap items-center gap-x-3 gap-y-2 ${block ? "justify-between" : ""}`}>
      <div className="flex min-w-0 items-center gap-2">
        {faces.length > 0 && (
          <span className="flex -space-x-2">
            {faces.map((p) => (
              <span key={p.id} title={p.name} className="rounded-full ring-2 ring-[#141B20]">
                <Avatar person={p} size={24} />
              </span>
            ))}
          </span>
        )}
        <span className="text-xs text-[#7C8A8E]">
          {count === 0 ? "Nadie ha confirmado todavía" : count === 1 ? "1 persona confirmó" : `${count} personas confirmaron`}
        </span>
      </div>
      {me && (
        <fetcher.Form method="post">
          <input type="hidden" name="eventId" value={event.id} />
          <button
            name="intent"
            value="rsvp"
            aria-pressed={mine}
            title={mine ? "Clic para cancelar tu asistencia" : undefined}
            className={`${btnGhost} ${mine ? "border-brand-500/60 text-brand-500" : ""}`}
          >
            {mine ? "✓ Vas a ir" : "Confirmar asistencia"}
          </button>
        </fetcher.Form>
      )}
      {fetcher.data?.error && !pending && (
        <p role="alert" className="basis-full text-xs text-[#F08A80]">
          {fetcher.data.error}
        </p>
      )}
    </div>
  );
}

type RecState = { recording: boolean; busy: boolean; startedAt: string | null } | null;

function RecButton({ rec, block }: { rec: RecState; block: boolean }) {
  const fetcher = useFetcher<{ error?: string }>();
  const busy = fetcher.state !== "idle";
  if (!rec) return <p className="text-xs text-[#7C8A8E]">Grabación: la caja no contestó.</p>;
  const width = block ? "w-full" : "";
  return (
    <fetcher.Form method="post" className={block ? "grid gap-1" : "grid justify-items-end gap-1"}>
      {rec.recording ? (
        <button name="intent" value="rec-stop" disabled={busy} className={`${btnGhost} ${width} border-[#F08A80] text-[#F08A80]`}>
          <span className="h-2 w-2 rounded-full bg-[#F08A80]" />
          {busy ? "Guardando…" : "Grabando · Detener y guardar"}
        </button>
      ) : (
        <button name="intent" value="rec-start" disabled={busy || rec.busy} className={`${btnGhost} ${width}`}>
          <span className="h-2 w-2 rounded-full bg-[#F08A80]" />
          {rec.busy ? "La caja graba otra sala" : busy ? "Arrancando…" : "Grabar"}
        </button>
      )}
      {fetcher.data?.error && (
        <p role="alert" className="max-w-[16rem] text-xs text-[#F08A80]">
          {fetcher.data.error}
        </p>
      )}
    </fetcher.Form>
  );
}

/** «Grabar» del anfitrión: sólo con la llamada abierta. El estado del grabador llega diferido. */
export function HostRecControl({
  rec,
  show,
  block = false,
}: {
  rec: ClubData["rec"];
  show: boolean;
  block?: boolean;
}) {
  if (!show) return null;
  return (
    <Suspense
      fallback={<span aria-busy className={`inline-block h-9 animate-pulse rounded-full border border-[#232D33] ${block ? "w-full" : "w-24"}`} />}
    >
      <Await resolve={rec} errorElement={<RecButton rec={null} block={block} />}>
        {(state) => <RecButton rec={state} block={block} />}
      </Await>
    </Suspense>
  );
}

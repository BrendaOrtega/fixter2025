import { useEffect, useRef, useState } from "react";
import { data, useFetcher, type ActionFunctionArgs } from "react-router";
import { motion } from "motion/react";
import { FiBox, FiCalendar, FiDollarSign, FiFilm, FiRadio, FiSmartphone } from "react-icons/fi";
import { checkSignupRequest } from "~/.server/signup-guard";
import { recordOrigin } from "~/.server/origen";
import { recordPageVisit } from "~/.server/page-visit.server";
import {
  countHackatonParticipants,
  registerHackatonParticipant,
  registerHackatonSponsor,
} from "~/.server/services/hackaton-videos.server";
import { CanvasConfetti } from "~/components/common/CanvasConfetti";
import { MutedShort } from "~/components/common/MutedShort";
import { useBotTrap } from "~/hooks/useBotTrap";
import getMetaTags from "~/utils/getMetaTags";
import {
  HACKATON_VIDEOS_TITLE,
  HACKATON_VIDEOS_URL,
  TODO_BLISS,
  hackatonPriceText,
  hackatonWhenText,
} from "~/constants/hackaton-videos";
import type { Route } from "./+types/hackaton-videos";

// ===========================================
// Hackatón de creación de videos con IA: puerta de entrada al club de video con agentes.
// El video se arma con Ghosty (ghosty.studio), un agente en la nube: nadie instala nada.
// Dos CTA: «Participa» (registro) y, más chico, «Sé patrocinador» (abre más lugares y premios).
// Los datos sin decidir viven en `app/constants/hackaton-videos.ts` (TODO_BLISS).
// ===========================================

/// Abajo de esto el contador no se enseña: un «2 personas» resta.
const MIN_COUNT_SHOWN = 5;

/// Patrocinio: directo al WhatsApp de Héctorbliss con el mensaje ya escrito.
const SPONSOR_WHATSAPP = `https://wa.me/527712412825?text=${encodeURIComponent(
  "Hola Héctorbliss, quiero patrocinar el Hackatón de creación de videos con IA."
)}`;

export const meta = () =>
  getMetaTags({
    title: `${HACKATON_VIDEOS_TITLE} | FixterGeek`,
    description:
      "Hackatón en vivo en español: haces un motion graphic, un short o una escena 3D con Ghosty, un agente de IA en la nube, sin instalar nada. Te llevas el video terminado.",
    url: HACKATON_VIDEOS_URL,
    keywords: "hackatón, videos con ia, motion graphics, shorts, 3d, agentes de ia, ghosty, club de agentes de ia",
  });

export const loader = async ({ request }: Route.LoaderArgs) => {
  recordPageVisit(request); // analítica por UTM, sin cookies
  return { count: await countHackatonParticipants() };
};

const clean = (v: FormDataEntryValue | null, max: number) => String(v ?? "").trim().slice(0, max);

export const action = async ({ request }: ActionFunctionArgs) => {
  const formData = await request.formData();
  const intent = formData.get("intent");
  const email = clean(formData.get("email"), 200).toLowerCase();
  const name = clean(formData.get("name"), 80);

  // Defensas compartidas (honeypot, tiempo, IP, desechables, lista negra)
  const guard = await checkSignupRequest(request, formData, { email, name, label: `hackaton-videos-${intent}` });
  if (!guard.ok) {
    return guard.fake
      ? data({ ok: true as const, intent: String(intent) })
      : data({ ok: false as const, intent: String(intent), error: guard.error }, { status: 400 });
  }

  try {
    if (intent === "sponsor") {
      const company = clean(formData.get("company"), 120);
      if (!company) return data({ ok: false as const, intent, error: "Escribe el nombre de tu empresa." }, { status: 400 });
      await registerHackatonSponsor({ email, name, company, message: clean(formData.get("message"), 1500) });
      return data({ ok: true as const, intent });
    }
    const reason = clean(formData.get("reason"), 1500);
    if (reason.length < 15)
      return data({ ok: false as const, intent, error: "Cuéntanos en una o dos frases por qué y para qué quieres participar." }, { status: 400 });
    await registerHackatonParticipant({ email, name, reason, ip: guard.ip });
    await recordOrigin(email, request);
    return data({ ok: true as const, intent: "register" });
  } catch (error) {
    console.error("[hackaton-videos] action:", error);
    return data(
      { ok: false as const, intent: String(intent), error: "No pudimos guardarlo. Intenta de nuevo en un momento." },
      { status: 500 },
    );
  }
};

const MAKES = [
  { Icon: FiFilm, name: "Motion graphic", what: "títulos, números y logos que se mueven con tu marca" },
  { Icon: FiSmartphone, name: "Short vertical", what: "un video de 9:16 con voz, subtítulos y música, listo para subir" },
  { Icon: FiBox, name: "Escena 3D", what: "un objeto o personaje con cámara y luz, render en la nube" },
];

const STEPS = [
  { n: "1", text: "Entras a la llamada desde el navegador. No instalas nada." },
  { n: "2", text: "Le pides el video a Ghosty: motion graphic, short o escena 3D." },
  { n: "3", text: "Ghosty publica tu video terminado directo en tu canal de YouTube, y lo enseñas al cierre." },
];

const FIELD =
  "h-12 w-full rounded-xl border border-[#F2F5F4]/15 bg-[#F2F5F4]/5 px-4 text-base text-[#F2F5F4] placeholder:text-[#F2F5F4]/35 focus:border-[#85DDCB] focus:outline-none focus:ring-2 focus:ring-[#85DDCB]/40";

/** Ilustración del hero: Ghosty flota junto a una claqueta que marca y un celular que reproduce el video.
 *  En la landing la animación es permanente (en video el bucle es finito; aquí no aplica). */
function HeroArt() {
  const loop = { repeat: Infinity, ease: "easeInOut" as const };
  const short = TODO_BLISS.short;
  // Con short: el video ocupa el lugar del celular dibujado y Ghosty con la claqueta lo acompañan.
  return (
    <div
      className={short ? "relative flex w-80 justify-center pb-4 lg:w-[30rem]" : "relative h-56 w-72 sm:h-64 sm:w-80 lg:h-[17rem] lg:w-[26rem]"}
      aria-hidden={!short}
    >
      {/* halo suave detrás del celular */}
      <motion.div
        style={{ x: "-50%", y: "-50%" }}
        className="absolute left-[62%] top-1/2 h-48 w-48 rounded-full bg-[#85DDCB]/15 blur-3xl lg:h-64 lg:w-64"
        animate={{ scale: [1, 1.15, 1], opacity: [0.6, 1, 0.6] }}
        transition={{ duration: 4, ...loop }}
      />
      {short ? (
        <div className="relative z-10">
          <MutedShort src={short.src} poster={short.poster} />
        </div>
      ) : (
      <>
      {/* celular que reproduce */}
      <motion.svg
        viewBox="0 0 80 140"
        style={{ x: "-50%", y: "-50%" }}
        className="absolute left-[62%] top-1/2 h-48 w-auto lg:h-60"
        animate={{ rotate: [-3, 3, -3] }}
        transition={{ duration: 6, ...loop }}
      >
        <rect x="2" y="2" width="76" height="136" rx="14" fill="#19262A" stroke="#85DDCB" strokeWidth="2" />
        <rect x="9" y="14" width="62" height="104" rx="6" fill="#0E1317" />
        <motion.polygon
          points="33,50 33,78 55,64"
          fill="#85DDCB"
          style={{ originX: "44px", originY: "64px" }}
          animate={{ scale: [1, 1.18, 1] }}
          transition={{ duration: 1.4, ...loop }}
        />
        <rect x="17" y="98" width="46" height="5" rx="2.5" fill="#F2F5F4" opacity="0.12" />
        <motion.rect
          x="17" y="98" height="5" rx="2.5" fill="#8DCF6E"
          animate={{ width: [0, 46] }}
          transition={{ duration: 3.2, repeat: Infinity, ease: "linear" }}
        />
        <rect x="17" y="108" width="28" height="3" rx="1.5" fill="#7C8A8E" />
      </motion.svg>
      {/* cuadros de película que salen del celular */}
      {[0, 1, 2, 3].map((i) => (
        <span key={i} className="absolute left-[62%] top-1/2 -translate-x-1/2 -translate-y-1/2">
        <motion.span
          className="block h-5 w-7 rounded-md border-2 border-[#85DDCB]/70 bg-[#85DDCB]/10 lg:h-7 lg:w-10"
          initial={{ x: 0, y: 0, opacity: 0, scale: 0.4 }}
          animate={{
            x: [0, [130, -150, 150, -120][i]],
            y: [0, [-110, -70, 60, 100][i]],
            opacity: [0, 1, 0],
            scale: [0.4, 1, 0.8],
            rotate: [0, [18, -22, 12, -14][i]],
          }}
          transition={{ duration: 2.6, delay: i * 0.65, repeat: Infinity, ease: "easeOut" }}
        />
        </span>
      ))}
      </>
      )}
      {/* Ghosty oficial, flotando */}
      <motion.img
        src="https://formmy.app/logo.png"
        alt=""
        className="absolute bottom-2 left-0 z-20 h-20 w-auto drop-shadow-[0_10px_20px_rgba(0,0,0,0.45)] sm:h-24 lg:h-28"
        animate={{ y: [0, -14, 0], rotate: [-4, 4, -4] }}
        transition={{ duration: 3, ...loop }}
      />
      {/* claqueta que marca cada toma */}
      <motion.svg
        viewBox="0 0 60 50"
        className="absolute left-0 top-2 z-20 h-14 w-auto cursor-pointer overflow-visible sm:h-16 lg:h-20"
        initial="rest"
        animate="rest"
        whileHover="hover"
        variants={{ rest: { scale: 1, rotate: 0 }, hover: { scale: 1.12, rotate: -4 } }}
        transition={{ type: "spring", stiffness: 300, damping: 14 }}
      >
        <rect x="2" y="14" width="56" height="34" rx="6" fill="#F2F5F4" />
        {/* la tapa gira sobre su bisagra (esquina inferior izquierda) */}
        <motion.g
          style={{ transformBox: "fill-box", originX: 0, originY: 1 }}
          variants={{
            rest: { rotate: [-26, 0, -26], transition: { duration: 1.8, times: [0, 0.25, 1], repeat: Infinity, repeatDelay: 1 } },
            hover: { rotate: [0, -38, 0, -22, 0], transition: { duration: 0.55, repeat: Infinity, repeatDelay: 0.15, ease: "easeOut" } },
          }}
        >
          <rect x="2" y="2" width="56" height="10" rx="3" fill="#85DDCB" />
          <path d="M12 2 L20 12 M28 2 L36 12 M44 2 L52 12" stroke="#0E1317" strokeWidth="4" />
        </motion.g>
        <motion.rect
          x="10" y="24" height="4" rx="2" fill="#7C8A8E"
          variants={{ rest: { width: 30, fill: "#7C8A8E" }, hover: { width: 40, fill: "#85DDCB" } }}
        />
        <motion.rect
          x="10" y="33" height="4" rx="2" fill="#7C8A8E"
          variants={{ rest: { width: 20, fill: "#7C8A8E" }, hover: { width: 32, fill: "#8DCF6E" } }}
        />
      </motion.svg>
    </div>
  );
}

function RegisterForm() {
  const fetcher = useFetcher<typeof action>();
  const inputRef = useRef<HTMLInputElement>(null);
  const [sentTo, setSentTo] = useState("");
  // Es una aplicación: el «por qué» aparece en cuanto el correo parece válido.
  const [showReason, setShowReason] = useState(false);
  const { trap } = useBotTrap();
  const busy = fetcher.state !== "idle";
  const res = fetcher.data;
  const done = res?.ok === true;
  const error = res && !res.ok && "error" in res ? res.error : null;

  useEffect(() => {
    if (error) inputRef.current?.focus();
  }, [error]);

  if (done) {
    return (
      <div role="status" className="mt-8 flex w-full flex-col items-center">
        <CanvasConfetti />
        <h2 className="text-4xl font-black tracking-tight text-[#8DCF6E] sm:text-5xl">¡Recibimos tu solicitud!</h2>
        <p className="mt-4 max-w-md rounded-2xl border border-[#85DDCB]/40 bg-[#85DDCB]/10 px-5 py-4 text-sm sm:text-base">
          <span className="font-mono text-[#85DDCB]">{sentTo}</span>
          <br />
          Revisamos cada solicitud y te escribimos a este correo para avisarte si quedas.
        </p>
      </div>
    );
  }

  return (
    <fetcher.Form
      method="post"
      onSubmit={() => setSentTo(inputRef.current?.value ?? "")}
      className="mt-5 flex w-full max-w-xl flex-col gap-3"
    >
      {trap}
      <input type="hidden" name="intent" value="register" />
      <label htmlFor="hk-name" className="sr-only">Nombre</label>
      <input id="hk-name" name="name" autoComplete="given-name" placeholder="Tu nombre" className={FIELD} />
      <div className="flex flex-col gap-3 sm:flex-row">
        <label htmlFor="hk-email" className="sr-only">Correo</label>
        <input
          ref={inputRef}
          id="hk-email"
          name="email"
          type="email"
          required
          autoComplete="email"
          placeholder="tu@correo.com"
          aria-invalid={!!error}
          onChange={(e) => setShowReason((v) => v || /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(e.target.value.trim()))}
          className={`${FIELD} flex-1`}
        />
        <button
          type="submit"
          disabled={busy}
          className="h-12 shrink-0 rounded-xl bg-[#85DDCB] px-8 text-lg font-bold text-[#0E1317] shadow-[0_18px_40px_-20px_rgba(133,221,203,0.6)] transition hover:brightness-110 disabled:opacity-60"
        >
          {busy ? "Enviando…" : "Aplica"}
        </button>
      </div>
      {showReason && (
        <motion.div initial={{ opacity: 0, height: 0 }} animate={{ opacity: 1, height: "auto" }} className="overflow-hidden">
          <label htmlFor="hk-reason" className="mb-2 block text-left text-sm text-[#F2F5F4]/80">
            ¿Por qué y para qué quieres participar?
          </label>
          <textarea
            id="hk-reason"
            name="reason"
            required
            minLength={15}
            maxLength={1500}
            rows={3}
            autoFocus
            placeholder="Ej.: tengo una tienda en línea y quiero hacer los videos de mis productos sin depender de nadie."
            className={`${FIELD} h-auto min-h-[6rem] w-full py-3`}
          />
        </motion.div>
      )}
      {error && <p role="alert" className="text-sm text-[#8DCF6E]">{error}</p>}
    </fetcher.Form>
  );
}

export default function HackatonVideos({ loaderData }: Route.ComponentProps) {
  const { count } = loaderData;
  // Con cupo: «12 de 40 lugares ocupados»; sin cupo, el contador sólo a partir de MIN_COUNT_SHOWN.
  const seatsText = TODO_BLISS.seats
    ? `${Math.min(count, TODO_BLISS.seats)} de ${TODO_BLISS.seats} lugares ocupados`
    : count >= MIN_COUNT_SHOWN
      ? `${count} personas ya aplicaron`
      : null;
  const details = [
    { Icon: FiCalendar, label: hackatonWhenText() },
    { Icon: FiRadio, label: TODO_BLISS.streamWhere ?? "Transmisión por anunciar" },
    { Icon: FiDollarSign, label: hackatonPriceText() },
  ];

  return (
    // Desktop: todo cabe en una sola pantalla (sin scroll). Móvil: se apila y se desplaza normal.
    <main className="relative flex min-h-screen flex-col items-center overflow-hidden bg-[#0E1317] px-5 py-12 text-[#F2F5F4] sm:px-8 lg:h-[calc(100dvh-4.5rem)] lg:min-h-0 lg:justify-center lg:py-4">
      {/* Malla de puntos sutil; nunca un negro plano */}
      <div
        aria-hidden
        className="pointer-events-none absolute inset-0"
        style={{
          backgroundImage: "radial-gradient(rgba(242,245,244,0.12) 1px, transparent 1px)",
          backgroundSize: "22px 22px",
          maskImage: "radial-gradient(ellipse 70% 60% at 50% 30%, #000 30%, transparent 100%)",
          WebkitMaskImage: "radial-gradient(ellipse 70% 60% at 50% 30%, #000 30%, transparent 100%)",
        }}
      />

      <section className="relative z-10 grid w-full max-w-6xl items-center gap-10 text-center lg:grid-cols-[1.15fr_0.85fr] lg:gap-12 lg:text-left">
        {/* derecha: ilustración (o el short) + cómo funciona */}
        <div className="flex flex-col items-center lg:order-2">
          <HeroArt />
          <ol className="mt-6 grid w-full max-w-md gap-2 text-left">
            {STEPS.map((s) => (
              <li key={s.n} className="flex items-center gap-3 rounded-xl border border-[#F2F5F4]/10 bg-[#F2F5F4]/[0.04] px-4 py-2.5">
                <span className="grid h-7 w-7 shrink-0 place-items-center rounded-full bg-[#8DCF6E]/20 text-sm font-bold text-[#8DCF6E]">{s.n}</span>
                <span className="text-sm leading-snug text-[#F2F5F4]/85">{s.text}</span>
              </li>
            ))}
          </ol>
        </div>

        {/* izquierda: promesa, datos, registro y patrocinio */}
        <div className="flex flex-col items-center lg:items-start">
          <p className="font-mono text-[11px] uppercase tracking-[0.18em] text-[#8DCF6E] sm:text-xs sm:tracking-[0.3em]">
            Hackatón en vivo · Club de Agentes de IA
          </p>
          <h1 className="mt-3 text-4xl font-black leading-[1.03] tracking-tight sm:text-5xl xl:text-6xl">
            ¿Quieres hacer tu primer video con un agente de IA, sin instalar nada?
          </h1>
          <p className="mt-4 max-w-2xl text-base text-[#F2F5F4]/75">
            Le pides el video a Ghosty, un agente que trabaja en su propia compu en la nube
            (<a href="https://ghosty.studio" target="_blank" rel="noopener" className="text-[#85DDCB] underline underline-offset-4">ghosty.studio</a>),
            y sales con tu video terminado.
          </p>

          <ul className="mt-4 flex flex-wrap justify-center gap-2 text-sm lg:justify-start">
            {MAKES.map((m) => (
              <li key={m.name} title={m.what} className="flex items-center gap-2 rounded-full bg-[#85DDCB]/12 px-3.5 py-1.5 font-semibold text-[#85DDCB]">
                <m.Icon className="h-4 w-4" aria-hidden />
                {m.name}
              </li>
            ))}
          </ul>

          <ul className="mt-3 flex flex-wrap justify-center gap-2 text-sm lg:justify-start">
            {details.map((d) => (
              <li key={d.label} className="flex items-center gap-2 rounded-full border border-[#F2F5F4]/15 px-3.5 py-1.5 text-[#F2F5F4]/85">
                <d.Icon className="h-4 w-4 text-[#85DDCB]" aria-hidden />
                {d.label}
              </li>
            ))}
            {seatsText && (
              <li className="rounded-full border border-[#85DDCB]/40 bg-[#85DDCB]/10 px-3.5 py-1.5">{seatsText}</li>
            )}
          </ul>

          <RegisterForm />

          {/* CTA secundario, más chico: patrocinadores → WhatsApp */}
          <motion.a
            href={SPONSOR_WHATSAPP}
            target="_blank"
            rel="noopener"
            className="group relative mt-5 inline-block w-full max-w-xl overflow-hidden rounded-2xl border border-[#85DDCB]/35 bg-[#85DDCB]/[0.06] px-5 py-3 text-sm text-[#F2F5F4]/80 transition hover:border-[#85DDCB]/70 hover:text-[#F2F5F4]"
            animate={{ boxShadow: ["0 0 0 0 rgba(133,221,203,0)", "0 0 0 8px rgba(133,221,203,0.12)", "0 0 0 0 rgba(133,221,203,0)"] }}
            transition={{ duration: 2.4, repeat: Infinity, ease: "easeOut" }}
          >
            {/* destello que cruza el botón */}
            <motion.span
              aria-hidden
              className="pointer-events-none absolute inset-y-0 -left-1/3 w-1/3 -skew-x-12 bg-[#F2F5F4]/10"
              animate={{ x: ["0%", "450%"] }}
              transition={{ duration: 1.6, repeat: Infinity, repeatDelay: 2.2, ease: "easeInOut" }}
            />
            <span className="relative">
              {TODO_BLISS.seats ? `Hay ${TODO_BLISS.seats} lugares. ` : ""}
              ¿Tu empresa quiere abrir más lugares y poner premios en efectivo?
              <br />
              <span className="whitespace-nowrap font-semibold text-[#85DDCB]">Sé patrocinador →</span>
            </span>
          </motion.a>

          <p className="mt-4 text-xs text-[#F2F5F4]/45">
            Por{" "}
            <a href="https://www.hectorbliss.com" target="_blank" rel="noopener" className="underline decoration-[#F2F5F4]/25 underline-offset-4 hover:text-[#F2F5F4]">
              Héctorbliss
            </a>{" "}
            y Brenda Ortega · FixterGeek
          </p>
        </div>
      </section>
    </main>
  );
}

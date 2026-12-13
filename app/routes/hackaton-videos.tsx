import { useEffect, useRef, useState } from "react";
import { data, useFetcher, type ActionFunctionArgs } from "react-router";
import { AnimatePresence, MotionConfig, motion, useInView, useReducedMotion } from "motion/react";
import {
  FiBox,
  FiBriefcase,
  FiCheck,
  FiChevronDown,
  FiEdit3,
  FiFilm,
  FiLayers,
  FiMessageCircle,
  FiScissors,
  FiStar,
  FiTarget,
  FiKey,
  FiMic,
  FiMusic,
  FiRefreshCw,
  FiShoppingBag,
  FiType,
  FiUsers,
  FiVideo,
  FiZap,
} from "react-icons/fi";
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
// Hackatón de creación de videos con IA: puerta de entrada a Short IA (Ghosty hace el reel desde una idea).
// Estructura de landing que funciona (ficha submagic-a-fondo-dic12 de gs): hero con un solo CTA,
// antes y después en dos teléfonos, funciones con pantallitas animadas, 3 pasos, quién paga los tokens,
// audiencias, preguntas frecuentes y cierre con cifras + la solicitud.
// Los datos sin decidir viven en `app/constants/hackaton-videos.ts` (TODO_BLISS).
// Reels de la página: `public/media-hackaton/` (540×960, crf 27, póster = fotograma 0).
// ===========================================

/// Abajo de esto el contador no se enseña: un «2 personas» resta.
const MIN_COUNT_SHOWN = 5;

/// Patrocinio: directo al WhatsApp de Héctorbliss con el mensaje ya escrito.
const SPONSOR_WHATSAPP = `https://wa.me/527712412825?text=${encodeURIComponent(
  "Hola Héctorbliss, quiero patrocinar el Hackatón de creación de videos con IA."
)}`;

const REELS = {
  hackaton: { src: "/media-hackaton/reel-hackaton.mp4", poster: "/media-hackaton/reel-hackaton.jpg" },
  patitos: { src: "/media-hackaton/reel-patitos.mp4", poster: "/media-hackaton/reel-patitos.jpg" },
};

/// Cómo paga cada quien los tokens del agente. El valor viaja como prefijo del «por qué».
const TOKEN_MODES = {
  patrocinado: "Con tokens patrocinados",
  "cuenta-propia": "Con mi cuenta o mi agente",
} as const;
type TokenMode = keyof typeof TOKEN_MODES;

/// Formatos del reto. Todos compiten entre sí con los mismos criterios; el formato sólo dice qué tipo de reel haces.
/// El storyboard es metodología de la casa (un boceto por escena antes de producir): va en el paso 2, no como formato.
const FORMATS = [
  { key: "short", Icon: FiScissors, name: "Short desde un video largo", text: "Tomas tu grabación larga y Ghosty saca el short vertical con subtítulos." },
  { key: "2d", Icon: FiFilm, name: "Reel 2D", text: "Desde tu idea: escenas animadas, voz, subtítulos karaoke y música." },
  { key: "hibrido", Icon: FiLayers, name: "Reel 2D con escenas 3D", text: "Lo mismo que el 2D, con escenas 3D renderizadas en nuestra nube de GPUs." },
  { key: "3d", Icon: FiBox, name: "Reel 3D", text: "Todo el reel en 3D: personajes y cámara animados, renderizados en nuestra nube de GPUs." },
] as const;
type FormatKey = (typeof FORMATS)[number]["key"];

/// Criterios de calificación: los mismos para todos los formatos (como Runway AI Festival o Chroma Awards).
const CRITERIA = [
  { Icon: FiMessageCircle, name: "Historia y gancho", text: "El inicio atrapa y la historia se entiende de principio a fin." },
  { Icon: FiStar, name: "Acabado visual y de audio", text: "Imagen limpia, voz clara, subtítulos legibles y música bien mezclada." },
  { Icon: FiZap, name: "Uso creativo de la IA", text: "Dirigiste a Ghosty hacia algo que no saldría de una plantilla." },
  { Icon: FiTarget, name: "Sirve para algo real", text: "El reel vende, explica o comunica algo de un negocio o proyecto real." },
];

export const meta = () =>
  getMetaTags({
    title: `${HACKATON_VIDEOS_TITLE} | FixterGeek`,
    description:
      "Hackatón en vivo en español, martes 22 de diciembre, 7 pm (CDMX): llegas con una idea y Ghosty te entrega el reel con guion, voz, escenas 3D, subtítulos y música. Gratis, sin instalar nada.",
    url: HACKATON_VIDEOS_URL,
    keywords: "hackatón, videos con ia, reels con ia, shorts, 3d, agentes de ia, ghosty, club de agentes de ia",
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
    // Sin modelo nuevo: el modo de tokens va al inicio del «por qué», visible en /admin/hackaton.
    const modeKey = clean(formData.get("tokens"), 20);
    const mode = modeKey in TOKEN_MODES ? TOKEN_MODES[modeKey as TokenMode] : null;
    const formatKey = clean(formData.get("format"), 20);
    const format = FORMATS.find((x) => x.key === formatKey);
    const prefix = [format ? `[Formato: ${format.name}]` : "", mode ? `[${mode}]` : ""].join(" ").trim();
    await registerHackatonParticipant({ email, name, reason: prefix ? `${prefix} ${reason}` : reason, ip: guard.ip });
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

// -------------------------------------------
// Piezas chicas
// -------------------------------------------

const FIELD =
  "h-12 w-full rounded-xl border border-[#F2F5F4]/15 bg-[#F2F5F4]/5 px-4 text-base text-[#F2F5F4] placeholder:text-[#F2F5F4]/35 focus:border-[#85DDCB] focus:outline-none focus:ring-2 focus:ring-[#85DDCB]/40";

const FOCUS = "focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#85DDCB] focus-visible:ring-offset-2 focus-visible:ring-offset-[#0E1317]";

const CTA =
  `inline-flex h-14 items-center justify-center gap-2 rounded-2xl bg-[#85DDCB] px-6 text-base font-bold text-[#0E1317] shadow-[0_18px_40px_-20px_rgba(133,221,203,0.7)] sm:px-8 sm:text-lg transition hover:brightness-110 active:scale-[0.98] ${FOCUS}`;

const DISPLAY = "font-['Space_Grotesk',Inter,sans-serif]";

function ApplyButton({ label = "Aplica para participar" }: { label?: string }) {
  return (
    <a href="#aplica" className={CTA}>
      {label}
    </a>
  );
}

function SectionTitle({ title, lead }: { title: string; lead?: string }) {
  return (
    <div className="mx-auto max-w-2xl text-center">
      <h2 className={`${DISPLAY} text-3xl font-bold leading-tight tracking-tight sm:text-4xl`}>{title}</h2>
      {lead && <p className="mt-3 text-base text-[#F2F5F4]/70 sm:text-lg">{lead}</p>}
    </div>
  );
}

/** Cuenta regresiva al arranque. Se calcula sólo en el cliente para no chocar con el HTML del servidor. */
function Countdown() {
  const [left, setLeft] = useState<{ d: number; h: number; m: number } | null>(null);
  useEffect(() => {
    if (!TODO_BLISS.startsAt) return;
    const target = new Date(TODO_BLISS.startsAt).getTime();
    const tick = () => {
      const ms = Math.max(0, target - Date.now());
      setLeft({ d: Math.floor(ms / 86_400_000), h: Math.floor(ms / 3_600_000) % 24, m: Math.floor(ms / 60_000) % 60 });
    };
    tick();
    const id = setInterval(tick, 30_000);
    return () => clearInterval(id);
  }, []);
  if (!left || left.d + left.h + left.m === 0) return null;
  const cells = [
    { v: left.d, u: left.d === 1 ? "día" : "días" },
    { v: left.h, u: "horas" },
    { v: left.m, u: "min" },
  ];
  return (
    <div className="flex items-end gap-2" aria-label={`Faltan ${left.d} días, ${left.h} horas y ${left.m} minutos`}>
      {cells.map((c) => (
        <div key={c.u} className="min-w-[4.25rem] rounded-2xl bg-[#19262A] px-3 py-2 text-center">
          <div className={`${DISPLAY} text-2xl font-bold tabular-nums text-[#F2F5F4]`}>{String(c.v).padStart(2, "0")}</div>
          <div className="text-xs text-[#7C8A8E]">{c.u}</div>
        </div>
      ))}
    </div>
  );
}

// -------------------------------------------
// Hero
// -------------------------------------------

function Hero({ seatsText }: { seatsText: string | null }) {
  const reduce = useReducedMotion();
  return (
    <section className="relative mx-auto grid w-full max-w-6xl items-center gap-12 px-5 pb-16 pt-24 sm:px-8 lg:grid-cols-[1.1fr_0.9fr] lg:pb-24 lg:pt-32">
      <div className="flex flex-col items-start">
        <p
          className="inline-flex items-center gap-2 rounded-full bg-[#8DCF6E]/15 px-3.5 py-1.5 text-sm font-semibold text-[#8DCF6E]"
        >
          <span className="relative flex h-2 w-2">
            {!reduce && <span className="absolute inline-flex h-full w-full animate-ping rounded-full bg-[#8DCF6E] opacity-60" />}
            <span className="relative inline-flex h-2 w-2 rounded-full bg-[#8DCF6E]" />
          </span>
          Hackatón en vivo, {hackatonWhenText()}
        </p>

        <h1
          className={`${DISPLAY} mt-5 text-[2.6rem] font-bold leading-[1.02] tracking-tight sm:text-6xl xl:text-7xl`}
        >
          Llega con una idea y sal con tu reel terminado.
        </h1>

        <p
          className="mt-5 max-w-xl text-lg leading-relaxed text-[#F2F5F4]/75"
        >
          Le escribes tu idea a Ghosty, un agente de IA que trabaja en su propia compu en la nube, y te entrega el
          reel con guion, voz, escenas 3D, subtítulos y música. Lo haces en vivo con nosotros, desde el navegador.
        </p>

        <div
          className="mt-8 flex w-full flex-col gap-5 sm:w-auto sm:flex-row sm:items-center"
        >
          <ApplyButton />
          <Countdown />
        </div>

        <p className="mt-5 text-sm text-[#7C8A8E]">
          {hackatonPriceText()}. Cada participante aceptado se lleva un reel de cortesía, 2D, 3D o híbrido.
          {seatsText ? ` ${seatsText}.` : ""}
        </p>
      </div>

      {/* derecha: el reel del hackatón, hecho con Ghosty */}
      <div
        className="relative mx-auto flex w-full max-w-[300px] justify-center"
      >
        <div aria-hidden className="absolute left-1/2 top-1/2 h-72 w-72 -translate-x-1/2 -translate-y-1/2 rounded-full bg-[#85DDCB]/15 blur-3xl" />
        <div className="relative w-full">
          <MutedShort src={REELS.hackaton.src} poster={REELS.hackaton.poster} />
          <motion.img
            src="https://formmy.app/logo.png"
            alt=""
            className="absolute -left-8 bottom-24 z-10 h-20 w-auto drop-shadow-[0_10px_20px_rgba(0,0,0,0.45)] sm:-left-20 sm:h-24"
            animate={reduce ? undefined : { y: [0, -12, 0], rotate: [-4, 4, -4] }}
            transition={{ duration: 3.2, repeat: Infinity, ease: "easeInOut" }}
          />
          <p className="mt-3 text-center text-sm text-[#7C8A8E]">Este reel lo hizo Ghosty con una conversación.</p>
        </div>
      </div>
    </section>
  );
}

// -------------------------------------------
// Antes y después: la idea en el chat → el reel
// -------------------------------------------

const IDEA = "Hazme un reel de 60 segundos de los 28,800 patitos de hule que el mar soltó en 1992.";
const PIPELINE = [
  { Icon: FiEdit3, label: "Guion por escenas" },
  { Icon: FiMic, label: "Voz en español" },
  { Icon: FiBox, label: "Escenas 3D" },
  { Icon: FiType, label: "Subtítulos karaoke" },
  { Icon: FiMusic, label: "Música de fondo" },
];

function BeforeAfter() {
  const ref = useRef<HTMLDivElement>(null);
  const inView = useInView(ref, { once: true, amount: 0.4 });
  const reduce = useReducedMotion();
  const [typed, setTyped] = useState(0);
  const [stage, setStage] = useState(0); // pasos del proceso ya listos
  const [run, setRun] = useState(0); // «Otra vez» reinicia la secuencia

  useEffect(() => {
    if (!inView) return;
    if (reduce) {
      setTyped(IDEA.length);
      setStage(PIPELINE.length);
      return;
    }
    setTyped(0);
    setStage(0);
    let i = 0;
    const timers: ReturnType<typeof setTimeout>[] = [];
    const typer = setInterval(() => {
      i += 1;
      setTyped(i);
      if (i >= IDEA.length) {
        clearInterval(typer);
        PIPELINE.forEach((_, k) => timers.push(setTimeout(() => setStage(k + 1), 600 + k * 650)));
      }
    }, 28);
    return () => {
      clearInterval(typer);
      timers.forEach(clearTimeout);
    };
  }, [inView, reduce, run]);

  const done = stage >= PIPELINE.length;

  return (
    <section className="mx-auto w-full max-w-6xl px-5 py-20 sm:px-8">
      <SectionTitle
        title="De una frase a un reel de 60 segundos"
        lead="Así se hizo el reel de los patitos: una persona le escribió la idea a Ghosty y Ghosty hizo todo lo demás."
      />

      <div ref={ref} className="mt-12 grid items-center gap-8 md:grid-cols-[1fr_auto_1fr]">
        {/* teléfono 1: la idea */}
        <div className="mx-auto w-full max-w-[300px]">
          <p className="mb-3 text-center text-sm font-semibold text-[#7C8A8E]">Lo que escribes</p>
          <div className="flex min-h-[23rem] flex-col rounded-[1.75rem] border-[6px] border-[#19262A] bg-[#131C20] p-4 md:aspect-[9/16] md:min-h-0">
            <div className="flex items-center gap-2 border-b border-[#F2F5F4]/10 pb-3">
              <img src="https://formmy.app/logo.png" alt="" className="h-8 w-auto" />
              <div>
                <p className="text-sm font-semibold">Ghosty</p>
                <p className="text-xs text-[#8DCF6E]">{done ? "reel listo" : stage > 0 ? "trabajando…" : "en línea"}</p>
              </div>
            </div>
            <div className="mt-4 flex flex-1 flex-col gap-3 overflow-hidden">
              <div className="ml-auto max-w-[88%] rounded-2xl rounded-br-md bg-[#85DDCB] px-3.5 py-2.5 text-[0.9rem] leading-snug text-[#0E1317]">
                {IDEA.slice(0, typed)}
                {typed < IDEA.length && <span className="ml-0.5 inline-block h-4 w-0.5 translate-y-0.5 animate-pulse bg-[#0E1317]" />}
              </div>
              <AnimatePresence>
                {stage > 0 && (
                  <motion.ul
                    initial={{ opacity: 0, y: 10 }}
                    animate={{ opacity: 1, y: 0 }}
                    className="mr-auto w-[88%] space-y-2 rounded-2xl rounded-bl-md bg-[#19262A] px-3.5 py-3"
                  >
                    {PIPELINE.map((p, k) => (
                      <li key={p.label} className="flex items-center gap-2.5 text-sm">
                        <span
                          className={`grid h-6 w-6 shrink-0 place-items-center rounded-full transition-colors duration-300 ${
                            k < stage ? "bg-[#8DCF6E] text-[#0E1317]" : "bg-[#F2F5F4]/10 text-[#7C8A8E]"
                          }`}
                        >
                          {k < stage ? <FiCheck className="h-3.5 w-3.5" aria-hidden /> : <p.Icon className="h-3 w-3" aria-hidden />}
                        </span>
                        <span className={k < stage ? "text-[#F2F5F4]" : "text-[#7C8A8E]"}>{p.label}</span>
                      </li>
                    ))}
                  </motion.ul>
                )}
              </AnimatePresence>
            </div>
          </div>
        </div>

        {/* flecha entre teléfonos */}
        <div className="flex flex-col items-center gap-3 text-[#85DDCB]" aria-hidden>
          <motion.svg
            viewBox="0 0 64 24"
            className="h-6 w-16 rotate-90 md:rotate-0"
            animate={reduce ? undefined : { x: [0, 6, 0] }}
            transition={{ duration: 1.6, repeat: Infinity, ease: "easeInOut" }}
          >
            <path d="M2 12h54M46 3l12 9-12 9" fill="none" stroke="currentColor" strokeWidth="3.5" strokeLinecap="round" strokeLinejoin="round" />
          </motion.svg>
        </div>

        {/* teléfono 2: el reel */}
        <div className="mx-auto w-full max-w-[300px]">
          <p className="mb-3 text-center text-sm font-semibold text-[#7C8A8E]">Lo que te entrega</p>
          <motion.div
            animate={{ opacity: done ? 1 : 0.35, scale: done ? 1 : 0.97 }}
            transition={{ duration: 0.5 }}
          >
            <MutedShort src={REELS.patitos.src} poster={REELS.patitos.poster} />
          </motion.div>
        </div>
      </div>

      <div className="mt-8 flex justify-center">
        <button
          type="button"
          onClick={() => setRun((r) => r + 1)}
          disabled={!done}
          className={`inline-flex items-center gap-2 rounded-full border border-[#F2F5F4]/15 px-4 py-2 text-sm text-[#F2F5F4]/75 transition hover:border-[#85DDCB]/60 hover:text-[#F2F5F4] disabled:opacity-0 ${FOCUS}`}
        >
          <FiRefreshCw className="h-4 w-4" aria-hidden /> Ver el proceso otra vez
        </button>
      </div>
    </section>
  );
}

// -------------------------------------------
// Qué hace Ghosty: cada función con su pantallita animada
// -------------------------------------------

function MiniScript({ on }: { on: boolean }) {
  return (
    <div className="space-y-2">
      {[92, 74, 85, 58].map((w, i) => (
        <motion.div
          key={i}
          className="h-2.5 rounded-full bg-[#F2F5F4]/20"
          initial={{ width: 0 }}
          animate={on ? { width: `${w}%` } : { width: 0 }}
          transition={{ duration: 0.7, delay: 0.2 + i * 0.35, ease: "easeOut" }}
        />
      ))}
    </div>
  );
}

function MiniVoice({ on }: { on: boolean }) {
  const bars = [6, 14, 22, 12, 26, 18, 9, 20, 28, 15, 7, 19, 24, 11, 16, 8];
  return (
    <div className="flex h-12 items-center gap-1">
      {bars.map((h, i) => (
        <motion.span
          key={i}
          className="w-1.5 rounded-full bg-[#85DDCB]"
          initial={{ height: 4 }}
          animate={on ? { height: [4, h * 1.5, 4] } : { height: 4 }}
          transition={{ duration: 0.9, delay: i * 0.06, repeat: on ? 2 : 0, ease: "easeInOut" }}
        />
      ))}
    </div>
  );
}

function MiniCube({ on }: { on: boolean }) {
  return (
    <div className="flex h-16 items-center justify-center">
      <motion.svg
        viewBox="0 0 60 60"
        className="h-16 w-16"
        initial={{ rotate: -12 }}
        animate={on ? { rotate: [-12, 12, -12] } : { rotate: -12 }}
        transition={{ duration: 2.4, repeat: on ? 2 : 0, ease: "easeInOut" }}
      >
        <path d="M30 6 52 18 30 30 8 18Z" fill="#85DDCB" />
        <path d="M8 18 30 30v24L8 42Z" fill="#5FB5A3" />
        <path d="M52 18 30 30v24l22-12Z" fill="#3F8F80" />
      </motion.svg>
    </div>
  );
}

function MiniKaraoke({ on }: { on: boolean }) {
  const words = ["El", "mar", "se", "los", "llevó"];
  const [k, setK] = useState(-1);
  useEffect(() => {
    if (!on) return;
    let i = 0;
    const id = setInterval(() => {
      setK(i);
      i += 1;
      if (i > words.length + 4) clearInterval(id); // dos vueltas cortas y se queda completo
    }, 420);
    return () => clearInterval(id);
  }, [on]);
  const at = k % (words.length + 1);
  const finished = k > words.length + 3;
  return (
    <p className={`${DISPLAY} flex flex-wrap gap-x-1.5 rounded-lg bg-[#0E1317]/70 px-3 py-2 text-lg font-bold`}>
      {words.map((w, i) => (
        <span key={w} className={finished || i < at ? "text-[#F2F5F4]" : i === at ? "text-[#8DCF6E]" : "text-[#7C8A8E]"}>
          {w}
        </span>
      ))}
    </p>
  );
}

function MiniMusic({ on }: { on: boolean }) {
  return (
    <div className="flex items-center gap-3">
      <motion.span
        className="grid h-10 w-10 place-items-center rounded-full bg-[#8DCF6E]/20 text-[#8DCF6E]"
        animate={on ? { scale: [1, 1.12, 1] } : { scale: 1 }}
        transition={{ duration: 0.5, repeat: on ? 5 : 0 }}
      >
        <FiMusic className="h-5 w-5" aria-hidden />
      </motion.span>
      <div className="flex-1">
        <div className="h-2 overflow-hidden rounded-full bg-[#F2F5F4]/10">
          <motion.div
            className="h-full rounded-full bg-[#8DCF6E]"
            initial={{ width: "0%" }}
            animate={on ? { width: "100%" } : { width: "0%" }}
            transition={{ duration: 3, ease: "linear" }}
          />
        </div>
        <p className="mt-1.5 text-xs text-[#7C8A8E]">Instrumental, baja cuando habla la voz</p>
      </div>
    </div>
  );
}

const FEATURES = [
  { title: "Te escribe el guion", text: "Ordena tu idea en escenas con una frase de apertura y un cierre que pide la acción.", Mini: MiniScript, wide: true },
  { title: "Le pone voz", text: "Narración en español con acento mexicano, lista para escucharse sin editar.", Mini: MiniVoice },
  { title: "Anima escenas 3D", text: "Objetos y personajes con cámara y luz, renderizados en nuestra nube de GPUs.", Mini: MiniCube },
  { title: "Subtítulos karaoke", text: "La palabra que se dice se enciende, para quien ve el reel sin audio.", Mini: MiniKaraoke, wide: true },
  { title: "Música y mezcla", text: "Pista instrumental con la voz siempre encima, en vertical 9:16 lista para subir.", Mini: MiniMusic, wide: true },
];

function FeatureCard({ f, index }: { f: (typeof FEATURES)[number]; index: number }) {
  const ref = useRef<HTMLDivElement>(null);
  const inView = useInView(ref, { once: true, amount: 0.6 });
  const reduce = useReducedMotion();
  // Con movimiento reducido, cada pantallita llega directo a su estado final.
  const on = inView || !!reduce;
  return (
    <div
      ref={ref}
      className={`flex flex-col justify-between gap-6 rounded-3xl bg-[#19262A] p-6 ${f.wide ? "md:col-span-2" : ""} ${index === 0 ? "lg:row-span-1" : ""}`}
    >
      <div className="flex min-h-[6.5rem] flex-col justify-center rounded-2xl bg-[#0E1317] p-5">
        <f.Mini on={on} />
      </div>
      <div>
        <h3 className={`${DISPLAY} text-xl font-bold`}>{f.title}</h3>
        <p className="mt-1.5 text-[0.95rem] leading-relaxed text-[#F2F5F4]/70">{f.text}</p>
      </div>
    </div>
  );
}

function Features() {
  return (
    <section className="mx-auto w-full max-w-6xl px-5 py-20 sm:px-8">
      <SectionTitle title="Lo que Ghosty hace por ti" lead="Tú das la idea y apruebas. El trabajo pesado lo hace el agente." />
      <div className="mt-12 grid gap-4 md:grid-cols-4">
        {FEATURES.map((f, i) => (
          <FeatureCard key={f.title} f={f} index={i} />
        ))}
      </div>
    </section>
  );
}

// -------------------------------------------
// Elige tu formato + cómo se califica
// -------------------------------------------

function Formats() {
  return (
    <section className="mx-auto w-full max-w-6xl px-5 py-20 sm:px-8">
      <SectionTitle
        title="Elige tu formato"
        lead="Todos compiten entre sí; el formato sólo dice qué tipo de reel vas a hacer. Duración libre de 15 a 60 segundos, en vertical."
      />
      <ul className="mt-12 grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        {FORMATS.map((x) => (
          <li key={x.key} className="flex flex-col rounded-3xl bg-[#19262A] p-6">
            <span className="grid h-12 w-12 place-items-center rounded-2xl bg-[#85DDCB]/15 text-[#85DDCB]">
              <x.Icon className="h-6 w-6" aria-hidden />
            </span>
            <h3 className={`${DISPLAY} mt-5 text-lg font-bold leading-snug`}>{x.name}</h3>
            <p className="mt-1.5 text-[0.95rem] leading-relaxed text-[#F2F5F4]/70">{x.text}</p>
          </li>
        ))}
      </ul>
      <p className="mx-auto mt-6 max-w-2xl text-center text-[0.95rem] text-[#F2F5F4]/75">
        Puedes mandar hasta 2 entradas de formatos distintos. La cortesía cubre el render de un reel; la segunda entrada
        la haces con tu cuenta o tu agente.
      </p>
      <div className="mt-8 flex flex-col gap-4 rounded-3xl border border-dashed border-[#7C8A8E]/60 p-6 sm:flex-row sm:items-center">
        <span className="grid h-12 w-12 shrink-0 place-items-center rounded-2xl bg-[#F2F5F4]/[0.06] text-[#F2F5F4]/70">
          <FiVideo className="h-6 w-6" aria-hidden />
        </span>
        <div className="flex-1">
          <h3 className={`${DISPLAY} text-lg font-bold text-[#F2F5F4]/85`}>Extra: video generado con IA</h3>
          <p className="mt-1 text-[0.95rem] leading-relaxed text-[#7C8A8E]">
            Video hecho con modelos generativos, sólo para finalistas y si hay patrocinio. No está garantizado.
          </p>
        </div>
      </div>
    </section>
  );
}

function Criteria() {
  return (
    <section className="mx-auto w-full max-w-6xl px-5 py-20 sm:px-8">
      <SectionTitle title="Cómo se califica" lead="Los mismos 4 criterios para todos los reels, sin importar el formato." />
      <ul className="mt-12 grid gap-x-10 gap-y-8 sm:grid-cols-2">
        {CRITERIA.map((c) => (
          <li key={c.name} className="flex gap-4">
            <span className="grid h-11 w-11 shrink-0 place-items-center rounded-full bg-[#8DCF6E]/15 text-[#8DCF6E]">
              <c.Icon className="h-5 w-5" aria-hidden />
            </span>
            <div>
              <h3 className={`${DISPLAY} text-lg font-bold`}>{c.name}</h3>
              <p className="mt-1 text-[0.95rem] leading-relaxed text-[#F2F5F4]/70">{c.text}</p>
            </div>
          </li>
        ))}
      </ul>
    </section>
  );
}

// -------------------------------------------
// Muestras: reels hechos con Ghosty
// -------------------------------------------

function Sample() {
  const short = TODO_BLISS.short;
  // Muestras: el short 3D que ya estaba en la landing (TODO_BLISS.short) + «Ghosty en el cine»
  // (videos/hackaton-cine-ghosty; la música es CC BY y lleva crédito visible).
  const samples = [
    ...(short
      ? [{ key: "lupita", src: short.src, poster: short.poster, title: "Plantas Lupita", text: "Reel con escenas 3D, voz, subtítulos karaoke y música.", credit: null as string | null }]
      : []),
    {
      key: "cine",
      src: "/media-hackaton/reel-cine.mp4",
      poster: "/media-hackaton/reel-cine.jpg",
      title: "Ghosty en el cine",
      text: "Corto con tomas generadas con IA: un dragón de alebrije, trajineras y el Cine Teresa de la CDMX.",
      credit: "Música: «Antigone et Créon» de Ehma (CC BY 3.0)",
    },
  ];
  return (
    <section className="mx-auto w-full max-w-6xl px-5 py-20 sm:px-8">
      <SectionTitle title="Mira reels hechos con Ghosty" lead="Con estos dos anunciamos el hackatón. Ghosty armó cada uno desde una conversación." />
      <ul className="mx-auto mt-12 grid max-w-3xl gap-12 sm:grid-cols-2 sm:gap-8">
        {samples.map((x) => (
          <li key={x.key} className="mx-auto flex w-full max-w-[280px] flex-col">
            <MutedShort src={x.src} poster={x.poster} />
            <h3 className={`${DISPLAY} mt-4 text-lg font-bold`}>{x.title}</h3>
            <p className="mt-1 text-[0.95rem] leading-relaxed text-[#F2F5F4]/70">{x.text}</p>
            {x.credit && (
              <p className="mt-2 text-xs text-[#7C8A8E]">
                {x.credit},{" "}
                <a href="https://www.jamendo.com/track/1687319" target="_blank" rel="noopener" className="underline underline-offset-2 hover:text-[#F2F5F4]">
                  Jamendo
                </a>
                .
              </p>
            )}
          </li>
        ))}
      </ul>
      <div className="mt-12 flex justify-center">
        <ApplyButton />
      </div>
    </section>
  );
}

// -------------------------------------------
// La noche del hackatón: 3 pasos
// -------------------------------------------

const STEPS = [
  { title: "Entras desde el navegador", text: "Te mandamos el pase por correo. No instalas nada." },
  { title: "Eliges tu formato y le pides el video a Ghosty", text: "Escribes tu idea, apruebas el storyboard (un boceto por escena) y le pides cambios en vivo." },
  { title: "Lo enseñas al cierre", text: "Ghosty lo publica en tu canal de YouTube y lo vemos todos juntos." },
];

function Steps() {
  return (
    <section className="mx-auto w-full max-w-6xl px-5 py-20 sm:px-8">
      <SectionTitle title="Así va la noche del 22" />
      <ol className="relative mt-12 grid gap-8 md:grid-cols-3">
        <div aria-hidden className="absolute left-[1.35rem] top-6 h-[calc(100%-3rem)] w-0.5 bg-[#85DDCB]/20 md:left-6 md:right-6 md:top-[1.35rem] md:h-0.5 md:w-auto" />
        {STEPS.map((s, i) => (
          <li key={s.title} className="relative flex gap-4 md:flex-col">
            <span className={`${DISPLAY} relative z-10 grid h-11 w-11 shrink-0 place-items-center rounded-full bg-[#85DDCB] text-lg font-bold text-[#0E1317]`}>
              {i + 1}
            </span>
            <div>
              <h3 className={`${DISPLAY} text-xl font-bold`}>{s.title}</h3>
              <p className="mt-1.5 text-[0.95rem] leading-relaxed text-[#F2F5F4]/70">{s.text}</p>
            </div>
          </li>
        ))}
      </ol>
      <div className="mt-12 flex justify-center">
        <ApplyButton />
      </div>
    </section>
  );
}

// -------------------------------------------
// ¿Quién paga los tokens? (patrocinados vs cuenta propia)
// -------------------------------------------

function Tokens() {
  return (
    <section className="mx-auto w-full max-w-6xl px-5 py-20 sm:px-8">
      <SectionTitle
        title="¿Quién paga los tokens del agente?"
        lead="Cada respuesta del agente gasta tokens del modelo de IA. En el hackatón hay dos formas de cubrirlos; la eliges al aplicar."
      />
      <div className="mt-12 grid gap-4 md:grid-cols-2">
        <div className="rounded-3xl bg-[#19262A] p-7">
          <span className="grid h-12 w-12 place-items-center rounded-2xl bg-[#8DCF6E]/15 text-[#8DCF6E]">
            <FiZap className="h-6 w-6" aria-hidden />
          </span>
          <h3 className={`${DISPLAY} mt-5 text-2xl font-bold`}>Con tokens patrocinados</h3>
          <p className="mt-2 leading-relaxed text-[#F2F5F4]/75">
            Hay 4 lugares patrocinados: los patrocinadores cubren los tokens de tu agente esa noche. Pueden abrirse
            más si entra otra empresa patrocinadora. Los asignamos al revisar las solicitudes.
          </p>
        </div>
        <div className="rounded-3xl bg-[#19262A] p-7">
          <span className="grid h-12 w-12 place-items-center rounded-2xl bg-[#85DDCB]/15 text-[#85DDCB]">
            <FiKey className="h-6 w-6" aria-hidden />
          </span>
          <h3 className={`${DISPLAY} mt-5 text-2xl font-bold`}>Con tu cuenta o tu agente</h3>
          <p className="mt-2 leading-relaxed text-[#F2F5F4]/75">
            Conectas tu cuenta de Claude o de ChatGPT, o usas tu propio agente: Codex, Cursor, Claude Code o el que
            prefieras. Los tokens corren por tu cuenta y tu lugar no depende de los patrocinios.
          </p>
        </div>
      </div>
      <p className="mx-auto mt-6 max-w-2xl rounded-2xl border border-[#85DDCB]/30 bg-[#85DDCB]/[0.07] px-5 py-4 text-center text-[0.95rem] text-[#F2F5F4]/85">
        En los dos casos, el render de tu primer reel va por nuestra cuenta, del formato que elijas: 2D, 3D o híbrido.
      </p>
    </section>
  );
}

// -------------------------------------------
// ¿Para quién es?
// -------------------------------------------

const AUDIENCES = [
  { Icon: FiShoppingBag, name: "Negocios y comercios", text: "El reel de tu producto o de la promoción de la semana, para tu estado y tus Reels." },
  { Icon: FiBriefcase, name: "Agencias", text: "Reels para varios clientes con la tipografía y los colores de cada uno." },
  { Icon: FiVideo, name: "Creadores", text: "Una idea al día convertida en un short con voz y subtítulos que se leen sin audio." },
  { Icon: FiUsers, name: "Coaches y maestros", text: "La idea clave de tu clase explicada en 60 segundos con escenas animadas." },
];

function Audiences() {
  return (
    <section className="mx-auto w-full max-w-6xl px-5 py-20 sm:px-8">
      <SectionTitle title="¿Para quién es?" lead="Para quien necesita publicar video cada semana y no tiene editor." />
      <div className="mt-12 grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        {AUDIENCES.map((a) => (
          <div key={a.name} className="rounded-3xl border border-[#F2F5F4]/10 p-6 transition-colors hover:border-[#85DDCB]/40">
            <a.Icon className="h-7 w-7 text-[#85DDCB]" aria-hidden />
            <h3 className={`${DISPLAY} mt-4 text-lg font-bold`}>{a.name}</h3>
            <p className="mt-1.5 text-[0.95rem] leading-relaxed text-[#F2F5F4]/70">{a.text}</p>
          </div>
        ))}
      </div>
    </section>
  );
}

// -------------------------------------------
// Preguntas frecuentes
// -------------------------------------------

const FAQ = [
  { q: "¿Tengo que instalar algo?", a: "No. Entras a la llamada y hablas con Ghosty desde el navegador; el agente trabaja en su propia compu en la nube." },
  { q: "¿Necesito saber editar video o programar?", a: "No. Le escribes a Ghosty en español, como a una persona, y le pides cambios con palabras." },
  { q: "¿Cuánto cuesta?", a: "Participar es gratis. Cada participante aceptado recibe un reel de cortesía, del formato que elija; los tokens los cubre uno de los 4 lugares patrocinados o tu propia cuenta." },
  { q: "¿Puedo usar mi propia cuenta o mi agente?", a: "Sí. Conectas tu cuenta de Claude o de ChatGPT, o trabajas con tu propio agente (Codex, Cursor, Claude Code u otro). El render de tu primer reel lo ponemos nosotros." },
  { q: "¿Cómo sé si quedé?", a: "Revisamos cada solicitud y te escribimos al correo que dejes, con el pase a la llamada." },
  { q: "¿El video es mío?", a: "Sí. Te lo llevas en MP4 vertical y Ghosty lo puede publicar directo en tu canal de YouTube." },
  { q: "¿Puedo hacer más de un reel?", a: "Sí, hasta 2 entradas de formatos distintos. La cortesía cubre el render de una; la segunda la haces con tu cuenta o tu agente." },
  { q: "¿Puedo cambiar de formato después de aplicar?", a: "Sí. Puedes cambiar de formato el día del evento; el que elijas al aplicar sólo nos ayuda a preparar tu lugar." },
  { q: "¿Cuánto debe durar el reel?", a: "Entre 15 y 60 segundos, en vertical. Todos los formatos se califican con los mismos 4 criterios." },
];

function Faq() {
  const [open, setOpen] = useState<number | null>(0);
  return (
    <section className="mx-auto w-full max-w-3xl px-5 py-20 sm:px-8">
      <SectionTitle title="Preguntas frecuentes" />
      <div className="mt-10 divide-y divide-[#F2F5F4]/10 border-y border-[#F2F5F4]/10">
        {FAQ.map((f, i) => {
          const isOpen = open === i;
          return (
            <div key={f.q}>
              <button
                type="button"
                onClick={() => setOpen(isOpen ? null : i)}
                aria-expanded={isOpen}
                aria-controls={`faq-${i}`}
                className={`flex w-full items-center justify-between gap-4 py-5 text-left text-lg font-semibold ${FOCUS}`}
              >
                {f.q}
                <motion.span animate={{ rotate: isOpen ? 180 : 0 }} transition={{ duration: 0.25 }} className="shrink-0 text-[#85DDCB]">
                  <FiChevronDown className="h-5 w-5" aria-hidden />
                </motion.span>
              </button>
              <AnimatePresence initial={false}>
                {isOpen && (
                  <motion.div
                    id={`faq-${i}`}
                    initial={{ height: 0, opacity: 0 }}
                    animate={{ height: "auto", opacity: 1 }}
                    exit={{ height: 0, opacity: 0 }}
                    transition={{ duration: 0.25 }}
                    className="overflow-hidden"
                  >
                    <p className="pb-5 leading-relaxed text-[#F2F5F4]/70">{f.a}</p>
                  </motion.div>
                )}
              </AnimatePresence>
            </div>
          );
        })}
      </div>
    </section>
  );
}

// -------------------------------------------
// Solicitud
// -------------------------------------------

function RegisterForm() {
  const fetcher = useFetcher<typeof action>();
  const inputRef = useRef<HTMLInputElement>(null);
  const [sentTo, setSentTo] = useState("");
  const [mode, setMode] = useState<TokenMode>("patrocinado");
  const [format, setFormat] = useState<FormatKey>("2d");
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
      <div role="status" className="flex w-full flex-col items-center text-center">
        <CanvasConfetti />
        <h3 className={`${DISPLAY} text-4xl font-bold tracking-tight text-[#8DCF6E]`}>¡Recibimos tu solicitud!</h3>
        <p className="mt-4 max-w-md rounded-2xl border border-[#85DDCB]/40 bg-[#85DDCB]/10 px-5 py-4 text-sm sm:text-base">
          <span className="font-semibold text-[#85DDCB]">{sentTo}</span>
          <br />
          Revisamos cada solicitud y te escribimos a este correo para avisarte si quedas.
        </p>
      </div>
    );
  }

  return (
    <fetcher.Form method="post" onSubmit={() => setSentTo(inputRef.current?.value ?? "")} className="flex w-full flex-col gap-4 text-left">
      {trap}
      <input type="hidden" name="intent" value="register" />
      <input type="hidden" name="tokens" value={mode} />
      <input type="hidden" name="format" value={format} />
      <div className="grid gap-3 sm:grid-cols-2">
        <div>
          <label htmlFor="hk-name" className="mb-1.5 block text-sm text-[#F2F5F4]/75">Nombre</label>
          <input id="hk-name" name="name" autoComplete="given-name" placeholder="Tu nombre" className={FIELD} />
        </div>
        <div>
          <label htmlFor="hk-email" className="mb-1.5 block text-sm text-[#F2F5F4]/75">Correo</label>
          <input
            ref={inputRef}
            id="hk-email"
            name="email"
            type="email"
            required
            autoComplete="email"
            placeholder="tu@correo.com"
            aria-invalid={!!error}
            className={FIELD}
          />
        </div>
      </div>

      <fieldset>
        <legend className="mb-1.5 text-sm text-[#F2F5F4]/75">¿Qué formato vas a hacer?</legend>
        <div role="radiogroup" className="grid grid-cols-2 gap-2">
          {FORMATS.map((x) => {
            const active = format === x.key;
            return (
              <button
                key={x.key}
                type="button"
                role="radio"
                aria-checked={active}
                onClick={() => setFormat(x.key)}
                className={`flex min-h-12 items-center gap-2.5 rounded-xl border px-3 py-2 text-left text-sm leading-tight transition ${FOCUS} ${
                  active ? "border-[#85DDCB] bg-[#85DDCB]/10 text-[#F2F5F4]" : "border-[#F2F5F4]/15 text-[#F2F5F4]/70 hover:border-[#F2F5F4]/35"
                }`}
              >
                <x.Icon className={`h-4 w-4 shrink-0 ${active ? "text-[#85DDCB]" : "text-[#7C8A8E]"}`} aria-hidden />
                {x.name}
              </button>
            );
          })}
        </div>
        <p className="mt-1.5 text-xs text-[#7C8A8E]">Puedes cambiar de formato el día del evento.</p>
      </fieldset>

      <fieldset>
        <legend className="mb-1.5 text-sm text-[#F2F5F4]/75">¿Cómo vas a cubrir los tokens?</legend>
        <div role="radiogroup" className="grid gap-2 sm:grid-cols-2">
          {(Object.keys(TOKEN_MODES) as TokenMode[]).map((k) => {
            const active = mode === k;
            return (
              <button
                key={k}
                type="button"
                role="radio"
                aria-checked={active}
                onClick={() => setMode(k)}
                className={`flex h-12 items-center gap-2.5 rounded-xl border px-4 text-left text-[0.95rem] transition ${FOCUS} ${
                  active ? "border-[#85DDCB] bg-[#85DDCB]/10 text-[#F2F5F4]" : "border-[#F2F5F4]/15 text-[#F2F5F4]/70 hover:border-[#F2F5F4]/35"
                }`}
              >
                <span className={`grid h-5 w-5 shrink-0 place-items-center rounded-full border-2 ${active ? "border-[#85DDCB]" : "border-[#7C8A8E]"}`}>
                  {active && <span className="h-2.5 w-2.5 rounded-full bg-[#85DDCB]" />}
                </span>
                {TOKEN_MODES[k]}
              </button>
            );
          })}
        </div>
      </fieldset>

      <div>
        <label htmlFor="hk-reason" className="mb-1.5 block text-sm text-[#F2F5F4]/75">¿Qué reel quieres hacer y para qué?</label>
        <textarea
          id="hk-reason"
          name="reason"
          required
          minLength={15}
          maxLength={1500}
          rows={3}
          placeholder="Ej.: tengo una tienda en línea y quiero el reel de mi producto estrella para Instagram."
          className={`${FIELD} h-auto min-h-[6rem] py-3`}
        />
      </div>

      {error && <p role="alert" className="text-sm text-[#8DCF6E]">{error}</p>}

      <button type="submit" disabled={busy} className={`${CTA} w-full disabled:opacity-60`}>
        {busy ? "Enviando…" : mode === "patrocinado" ? "Aplica para conseguir patrocinio" : "Aplica para participar"}
      </button>
    </fetcher.Form>
  );
}

const capitalize = (t: string) => t.charAt(0).toUpperCase() + t.slice(1);

const FIGURES = [
  { v: "15–60 s", label: "de reel vertical con voz y subtítulos" },
  { v: "1", label: "reel de cortesía por participante" },
  { v: "0", label: "programas que instalar" },
];

function Apply() {
  return (
    <section id="aplica" className="mx-auto w-full max-w-6xl scroll-mt-24 px-5 py-20 sm:px-8">
      <div className="grid gap-10 rounded-[2rem] bg-[#19262A] p-6 sm:p-10 lg:grid-cols-[0.9fr_1.1fr] lg:gap-14">
        <div>
          <h2 className={`${DISPLAY} text-3xl font-bold leading-tight tracking-tight sm:text-4xl`}>
            Haz tu primer reel con un agente de IA el 22 de diciembre.
          </h2>
          <p className="mt-3 text-[#F2F5F4]/70">{capitalize(hackatonWhenText())}. {TODO_BLISS.streamWhere}.</p>
          <dl className="mt-8 grid grid-cols-3 gap-3">
            {FIGURES.map((f) => (
              <div key={f.label} className="rounded-2xl bg-[#0E1317] p-4">
                <dt className={`${DISPLAY} whitespace-nowrap text-xl font-bold text-[#85DDCB] sm:text-3xl`}>{f.v}</dt>
                <dd className="mt-1 text-xs leading-snug text-[#F2F5F4]/65 sm:text-sm">{f.label}</dd>
              </div>
            ))}
          </dl>
          <a
            href={SPONSOR_WHATSAPP}
            target="_blank"
            rel="noopener"
            className={`mt-8 block rounded-2xl border border-[#85DDCB]/30 px-5 py-4 text-sm text-[#F2F5F4]/75 transition hover:border-[#85DDCB]/70 hover:text-[#F2F5F4] ${FOCUS}`}
          >
            ¿Tu empresa quiere patrocinar tokens para más participantes o poner premios?
            <span className="mt-1 block font-semibold text-[#85DDCB]">Escríbenos por WhatsApp</span>
          </a>
        </div>
        <RegisterForm />
      </div>
      <p className="mt-8 text-center text-xs text-[#F2F5F4]/45">
        Por{" "}
        <a href="https://www.hectorbliss.com" target="_blank" rel="noopener" className="underline decoration-[#F2F5F4]/25 underline-offset-4 hover:text-[#F2F5F4]">
          Héctorbliss
        </a>{" "}
        y Brenda Ortega, FixterGeek. El agente es{" "}
        <a href="https://ghosty.studio" target="_blank" rel="noopener" className="underline decoration-[#F2F5F4]/25 underline-offset-4 hover:text-[#F2F5F4]">
          Ghosty
        </a>
        .
      </p>
    </section>
  );
}

// -------------------------------------------
// Página
// -------------------------------------------

export default function HackatonVideos({ loaderData }: Route.ComponentProps) {
  const { count } = loaderData;
  // Con cupo: «12 de 40 lugares ocupados»; sin cupo, el contador sólo a partir de MIN_COUNT_SHOWN.
  const seatsText = TODO_BLISS.seats
    ? `${Math.min(count, TODO_BLISS.seats)} de ${TODO_BLISS.seats} lugares ocupados`
    : count >= MIN_COUNT_SHOWN
      ? `${count} personas ya aplicaron`
      : null;

  return (
    <MotionConfig reducedMotion="user">
      <main className="relative overflow-x-clip bg-[#0E1317] text-[#F2F5F4]">
        {/* Malla de puntos sutil arriba; nunca un negro plano */}
        <div
          aria-hidden
          className="pointer-events-none absolute inset-x-0 top-0 h-[900px]"
          style={{
            backgroundImage: "radial-gradient(rgba(242,245,244,0.11) 1px, transparent 1px)",
            backgroundSize: "22px 22px",
            maskImage: "radial-gradient(ellipse 70% 60% at 50% 20%, #000 30%, transparent 100%)",
            WebkitMaskImage: "radial-gradient(ellipse 70% 60% at 50% 20%, #000 30%, transparent 100%)",
          }}
        />
        <div className="relative">
          <Hero seatsText={seatsText} />
          <BeforeAfter />
          <Features />
          <Sample />
          <Formats />
          <Criteria />
          <Steps />
          <Tokens />
          <Audiences />
          <Faq />
          <Apply />
        </div>
      </main>
    </MotionConfig>
  );
}

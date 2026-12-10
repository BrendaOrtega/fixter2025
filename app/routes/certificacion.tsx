import { useEffect, useRef, useState } from "react";
import {
  data,
  useFetcher,
  useRevalidator,
  type ActionFunctionArgs,
} from "react-router";
import { motion } from "motion/react";
import { FiAward, FiCode, FiPackage, FiSmartphone, FiUsers } from "react-icons/fi";
import { FaWhatsapp } from "react-icons/fa";
import { db } from "~/.server/db";
import { checkSignupRequest } from "~/.server/signup-guard";
import { recordOrigin } from "~/.server/origen";
import { CanvasConfetti } from "~/components/common/CanvasConfetti";
import { useBotTrap } from "~/hooks/useBotTrap";
import getMetaTags from "~/utils/getMetaTags";
import type { Route } from "./+types/certificacion";

// ===========================================
// Lista de interesados: Certificación Ghosty Studio (entrenamiento en vivo, febrero 2027).
// Nace el 10-dic-2026 para la transmisión del club: la gente se apunta en vivo y el contador sube.
// El entrenamiento enseña a USAR ghosty.studio (no a crear agentes) y la certificación abre la puerta
// al programa de partners de Ghosty.
// ===========================================

/// Audiencia: quien se apunta queda con este tag en `Subscriber.tags`.
const WAITLIST_TAG = "certificacion-ghosty-waitlist";
/// Perfil opcional, para saber a quién le hablamos en enero.
const PROFILES = [
  { id: "negocio", label: "Tengo un negocio" },
  { id: "freelancer", label: "Soy freelancer o agencia" },
  { id: "aprender", label: "Quiero aprender" },
] as const;
const profileTag = (id: string) => `certificacion-ghosty-perfil-${id}`;
/// Abajo de esto el contador no se enseña: un «2 personas» en vivo resta.
const MIN_COUNT_SHOWN = 5;

const PAGE_URL = "https://www.fixtergeek.com/certificacion";

export const meta = () =>
  getMetaTags({
    title: "Certificación Ghosty Studio, en vivo en febrero 2027 | FixterGeek",
    description:
      "Entrenamiento en vivo con Héctorbliss y Brenda Ortega para aprender a usar Ghosty Studio de punta a punta: tu agente personal, Ventas en WhatsApp, Teams, Factory y SDK. Al terminar, tu certificado y la puerta al programa de partners de Ghosty.",
    url: PAGE_URL,
  });

export const loader = async () => {
  const count = await db.subscriber.count({
    where: { tags: { has: WAITLIST_TAG } },
  });
  return { count };
};

export const action = async ({ request }: ActionFunctionArgs) => {
  const formData = await request.formData();
  const email = String(formData.get("email") ?? "")
    .trim()
    .toLowerCase();
  const profile = String(formData.get("profile") ?? "");

  // Defensas compartidas (honeypot, tiempo, IP, desechables, lista negra)
  const guard = await checkSignupRequest(request, formData, {
    email,
    label: "certificacion",
  });
  if (!guard.ok) {
    return guard.fake
      ? data({ ok: true })
      : data({ ok: false, error: guard.error }, { status: 400 });
  }

  const tags = [WAITLIST_TAG];
  if (PROFILES.some((p) => p.id === profile)) tags.push(profileTag(profile));

  const existing = await db.subscriber.findUnique({
    where: { email },
    select: { id: true, tags: true },
  });
  if (!existing) {
    await db.subscriber.create({ data: { email, tags, confirmed: false } });
  } else {
    // Sin duplicar tags: apuntarse dos veces cuenta una.
    const missing = tags.filter((t) => !existing.tags.includes(t));
    if (missing.length) {
      await db.subscriber.update({
        where: { id: existing.id },
        data: { tags: { push: missing } },
      });
    }
  }

  await recordOrigin(email, request);
  return data({ ok: true });
};

const MODULES = [
  { name: "Agente personal", Icon: FiSmartphone, what: "documentos, recordatorios y tu brief de la mañana desde el celular" },
  { name: "Ventas", Icon: FaWhatsapp, what: "el agente atiende WhatsApp, cotiza con tu catálogo y llena el CRM" },
  { name: "Teams", Icon: FiUsers, what: "tu equipo y el agente en el mismo chat, con tareas y llamadas" },
  { name: "Factory", Icon: FiCode, what: "la fábrica que escribe código y te pide aprobar cada paso" },
  { name: "SDK", Icon: FiPackage, what: "el agente dentro de tu sitio o tu app, con memoria por cliente" },
];

export default function Route({ loaderData }: Route.ComponentProps) {
  const fetcher = useFetcher<typeof action>();
  const inputRef = useRef<HTMLInputElement>(null);
  const [submittedEmail, setSubmittedEmail] = useState("");
  const { trap } = useBotTrap();
  const revalidator = useRevalidator();
  const isLoading = fetcher.state !== "idle";
  const done = fetcher.data?.ok === true;
  const error =
    fetcher.data && "error" in fetcher.data && typeof fetcher.data.error === "string"
      ? fetcher.data.error
      : null;

  // En la transmisión la página se queda abierta: el contador se refresca solo.
  useEffect(() => {
    const t = setInterval(() => {
      if (document.visibilityState === "visible" && revalidator.state === "idle") revalidator.revalidate();
    }, 20_000);
    return () => clearInterval(t);
  }, [revalidator]);

  useEffect(() => {
    if (error) inputRef.current?.focus();
  }, [error]);

  const count = loaderData.count;

  return (
    <main className="relative flex min-h-screen flex-col items-center overflow-hidden bg-[#0E1317] px-5 py-14 text-[#F2F5F4] sm:px-8 sm:py-20">
      {done && <CanvasConfetti />}

      {/* Malla de puntos sutil; nunca un negro plano */}
      <div
        aria-hidden
        className="pointer-events-none absolute inset-0"
        style={{
          backgroundImage: "radial-gradient(rgba(242,245,244,0.12) 1px, transparent 1px)",
          backgroundSize: "22px 22px",
          maskImage: "radial-gradient(ellipse 70% 60% at 50% 35%, #000 30%, transparent 100%)",
          WebkitMaskImage: "radial-gradient(ellipse 70% 60% at 50% 35%, #000 30%, transparent 100%)",
        }}
      />

      <section className="relative z-10 flex w-full max-w-3xl flex-col items-center text-center">
        <img
          src="https://formmy.app/logo.png"
          alt="Ghosty"
          className="h-20 w-auto drop-shadow-[0_6px_18px_rgba(0,0,0,0.35)] sm:h-24"
        />
        <p className="mt-6 font-mono text-[11px] uppercase tracking-[0.18em] text-[#8DCF6E] sm:text-xs sm:tracking-[0.3em]">
          Certificación en vivo · febrero 2027
        </p>
        <h1 className="mt-4 text-4xl font-black leading-[1.05] tracking-tight sm:text-6xl">
          ¿Quieres dominar Ghosty Studio y cobrar por ponerlo a trabajar en negocios?
        </h1>
        <p className="mt-5 max-w-2xl text-base text-[#F2F5F4]/75 sm:text-lg">
          Un entrenamiento en vivo con Héctorbliss y Brenda Ortega para aprender a usar Ghosty Studio de punta a punta, con casos
          de negocio reales. Al terminar te llevas tu certificado y la puerta al programa de partners de Ghosty:
          recomiendas Ghosty a tus clientes y ganas una comisión cada mes.
        </p>

        {count >= MIN_COUNT_SHOWN && (
          <motion.p
            key={count}
            initial={{ scale: 1.25, opacity: 0.4 }}
            animate={{ scale: 1, opacity: 1 }}
            transition={{ type: "spring", stiffness: 380, damping: 16 }}
            className="mt-6 rounded-full border border-[#85DDCB]/40 bg-[#85DDCB]/10 px-4 py-1.5 text-sm"
          >
            <span className="font-bold text-[#85DDCB]">{count}</span> personas ya se apuntaron
          </motion.p>
        )}

        {done ? (
          <div role="status" className="mt-10 flex w-full flex-col items-center">
            <h2 className="text-4xl font-black tracking-tight text-[#8DCF6E] sm:text-6xl">¡Estás dentro!</h2>
            <div className="mt-5 w-full max-w-md rounded-2xl border border-[#85DDCB]/40 bg-[#85DDCB]/10 px-5 py-4 text-sm sm:text-base">
              <span className="font-mono text-[#85DDCB]">{submittedEmail}</span>
              <br />
              En enero te escribimos con las fechas y el precio de lanzamiento, antes que a nadie.
            </div>
          </div>
        ) : (
          <fetcher.Form
            method="post"
            onSubmit={() => setSubmittedEmail(inputRef.current?.value ?? "")}
            className="mt-10 flex w-full max-w-xl flex-col gap-4"
          >
            {trap}
            <fieldset className="flex flex-wrap justify-center gap-2">
              <legend className="sr-only">¿Qué te describe mejor? (opcional)</legend>
              {PROFILES.map((p) => (
                <label
                  key={p.id}
                  className="cursor-pointer rounded-full border border-[#F2F5F4]/15 px-4 py-2 text-sm text-[#F2F5F4]/80 transition has-[:checked]:border-[#85DDCB] has-[:checked]:bg-[#85DDCB]/15 has-[:checked]:text-[#F2F5F4]"
                >
                  <input type="radio" name="profile" value={p.id} className="sr-only" />
                  {p.label}
                </label>
              ))}
            </fieldset>
            <div className="flex flex-col gap-3 sm:flex-row">
              <label htmlFor="email" className="sr-only">
                Correo
              </label>
              <input
                ref={inputRef}
                id="email"
                name="email"
                type="email"
                required
                autoComplete="email"
                placeholder="tu@correo.com"
                aria-invalid={!!error}
                className="h-12 w-full flex-1 rounded-xl border border-[#F2F5F4]/15 bg-[#F2F5F4]/5 px-4 text-base text-[#F2F5F4] placeholder:text-[#F2F5F4]/35 focus:border-[#85DDCB] focus:outline-none focus:ring-2 focus:ring-[#85DDCB]/40"
              />
              <button
                type="submit"
                disabled={isLoading}
                className="h-12 shrink-0 rounded-xl bg-[#85DDCB] px-6 text-base font-bold text-[#0E1317] transition hover:brightness-110 disabled:opacity-60"
              >
                {isLoading ? "Enviando…" : "Quiero certificarme"}
              </button>
            </div>
            {error && (
              <p role="alert" className="text-sm text-[#8DCF6E]">
                {error}
              </p>
            )}
          </fetcher.Form>
        )}

        <div className="mt-14 w-full text-left">
          <p className="text-center font-mono text-xs uppercase tracking-[0.3em] text-[#7C8A8E]">
            Lo que aprendes a usar
          </p>
          <ul className="mt-5 grid gap-3 sm:grid-cols-2">
            {MODULES.map((m) => (
              <li key={m.name} className="flex gap-4 rounded-2xl border border-[#F2F5F4]/10 bg-[#F2F5F4]/[0.04] px-5 py-4">
                <span className="grid h-11 w-11 shrink-0 place-items-center rounded-xl bg-[#85DDCB]/15 text-[#85DDCB]">
                  <m.Icon className="h-5 w-5" aria-hidden />
                </span>
                <div>
                  <p className="font-bold text-[#85DDCB]">{m.name}</p>
                  <p className="mt-1 text-sm text-[#F2F5F4]/70">{m.what}</p>
                </div>
              </li>
            ))}
            <li className="flex gap-4 rounded-2xl border border-[#8DCF6E]/30 bg-[#8DCF6E]/10 px-5 py-4">
              <span className="grid h-11 w-11 shrink-0 place-items-center rounded-xl bg-[#8DCF6E]/20 text-[#8DCF6E]">
                <FiAward className="h-5 w-5" aria-hidden />
              </span>
              <div>
                <p className="font-bold text-[#8DCF6E]">Certificado + partners</p>
                <p className="mt-1 text-sm text-[#F2F5F4]/70">
                  tu certificado de FixterGeek y la entrada al programa de partners de Ghosty
                </p>
              </div>
            </li>
          </ul>
        </div>
      </section>

      <footer className="relative z-10 mt-16 text-xs text-[#F2F5F4]/45">
        Por{" "}
        <a
          href="https://www.hectorbliss.com"
          target="_blank"
          rel="noopener"
          className="underline decoration-[#F2F5F4]/25 underline-offset-4 hover:text-[#F2F5F4]"
        >
          Héctorbliss
        </a>{" "}
        y Brenda Ortega · FixterGeek
      </footer>
    </main>
  );
}

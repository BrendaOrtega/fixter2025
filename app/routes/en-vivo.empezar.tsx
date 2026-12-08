// `/en-vivo/empezar`: el panel de quien pagó un plan de `/en-vivo`. Tres pasos y nada más:
// nombre y color de la sala → conectar YouTube → abrir la sala. Stripe regresa aquí con
// `?session_id=`; si el webhook todavía no llegó, el espacio se crea en este mismo request.
import { useEffect, useRef, useState } from "react";
import { Form, data, redirect, useActionData, useLoaderData, useNavigation, useRevalidator, type ActionFunctionArgs, type LoaderFunctionArgs } from "react-router";
import { ClubVideo } from "~/components/community/ClubVideo";
import { db } from "~/.server/db";
import { getUserOrNull } from "~/.server/dbGetters";
import { disconnectDestination, liveStatus, setYouTubePrivacy } from "~/.server/services/club-live.server";
import { deleteRecording, listRecordings, storageUsedMinutes } from "~/.server/services/club-recording.server";
import {
  createLiveBillingPortal,
  hasLivePlan,
  isLiveActive,
  isTrial,
  liveSpaceOf,
  airQuota,
  passState,
  passWindow,
  schedulePass,
  skinFromAccent,
  speakerKey,
  syncLiveFromSessionId,
  trialAir,
} from "~/.server/services/live-plan.server";
import { PASS_LEAD_MIN, PASS_SCHEDULE_DAYS, TRIAL_MINUTES, livePlanOf, livePlans, storageOf } from "~/lib/live-plans";

export const meta = () => [{ title: "Tu sala en vivo | FixterGeek" }, { name: "robots", content: "noindex" }];

const DEFAULT_ACCENT = "#85DDCB";

async function guard(request: Request) {
  const user = await getUserOrNull(request);
  if (!user) throw redirect("/login?next=/en-vivo/empezar");
  return user;
}

export const loader = async ({ request }: LoaderFunctionArgs) => {
  const user = await guard(request);
  const url = new URL(request.url);
  const sessionId = url.searchParams.get("session_id");
  let space = await liveSpaceOf(user.id);
  if (sessionId && !hasLivePlan(space)) {
    await syncLiveFromSessionId(sessionId, user.id);
    space = await liveSpaceOf(user.id);
  }
  if (!space) throw redirect("/en-vivo#precios");
  const plan = livePlanOf(space.livePlan);
  // Plan sin grabación en el panel: no se listan (el video vive en el canal del cliente). Lo que la caja
  // haya subido NO se borra aquí: quien bajó de un plan con grabación conserva las suyas si vuelve a subir.
  const [live, recordings, usedMinutes] = await Promise.all([
    liveStatus(space.id),
    plan.keepsRecording ? listRecordings(space.id, true) : [],
    plan.keepsRecording ? storageUsedMinutes(space.id) : 0,
  ]);
  const pass = passState(space);
  const skin = space.callSkin as { colors?: { accent?: string }; logoUrl?: string } | null;
  const origin = process.env.BASE_URL || url.origin;
  return data({
    space: {
      slug: space.slug,
      name: space.name,
      accent: skin?.colors?.accent ?? DEFAULT_ACCENT,
      branded: !!skin?.colors?.accent,
      canBrand: plan.brand,
      keepsRecording: plan.keepsRecording,
      height: plan.height,
      speakers: plan.speakers,
      viewers: plan.viewers,
      monthly: plan.billing === "month",
      // Tope mensual del plan (Indi): cuántas transmisiones lleva y cuántas le quedan en su periodo.
      airs: (() => {
        const q = airQuota(space.livePlan, space.liveAirDates, space.livePeriodEnd);
        return q ? { limit: q.limit, left: q.left } : null;
      })(),
      // Pase por llamada: en qué va y, si ya tiene hora, cuándo es y cuándo abre la sala.
      pass,
      startsAt: pass && space.liveStartsAt ? space.liveStartsAt.toISOString() : null,
      opensAt: pass && space.liveStartsAt ? passWindow(space.liveStartsAt).opensAt.toISOString() : null,
      // Pase sin hora: hasta cuándo se puede programar.
      scheduleBy: pass === "unscheduled" && space.livePeriodEnd ? space.livePeriodEnd.toISOString() : null,
      // Se pinta por la ruta relativa: en local la URL absoluta apunta a producción.
      logo: skin?.logoUrl ? `/en-vivo/logo/${space.slug}?v=${new URL(skin.logoUrl).searchParams.get("v") ?? ""}` : null,
      plan: plan.name,
      // Prueba gratis: si ya gastó sus minutos al aire y hasta cuándo abre su sala.
      trial: isTrial(space) ? { air: trialAir(space.liveTrialUsedAt).state, roomUntil: space.livePeriodEnd?.toISOString() ?? null } : null,
      active: isLiveActive(space),
      pastDue: space.liveStatus === "past_due",
      periodEnd: space.livePeriodEnd?.toISOString() ?? null,
    },
    youtube: live.youtube,
    storage: storageOf(plan, usedMinutes),
    recordings: recordings.map((r) => ({ id: r.id, title: r.title, status: r.status, endedAt: r.endedAt, minutes: r.minutes, poster: r.poster })),
    youtubeConfigured: live.configured,
    guestLink: `${origin}/en-vivo/sala/${space.slug}`,
    speakerLink: `${origin}/en-vivo/sala/${space.slug}?k=${speakerKey(space.slug)}`,
    // Regreso del permiso de Google: `ok`, `cancelled` o `error` (+ `detail`).
    connect: { result: url.searchParams.get("live"), detail: url.searchParams.get("detail") },
  });
};

export const action = async ({ request }: ActionFunctionArgs) => {
  const user = await guard(request);
  const space = await liveSpaceOf(user.id);
  if (!space) throw redirect("/en-vivo#precios");
  const form = await request.formData();
  const intent = String(form.get("intent") ?? "");

  if (intent === "brand") {
    const name = String(form.get("name") ?? "").trim().slice(0, 60);
    if (!name) return data({ error: "Escribe el nombre de tu sala." }, { status: 400 });
    // Sin marca propia en el plan sólo se guarda el nombre.
    if (!livePlanOf(space.livePlan).brand) {
      await db.community.update({ where: { id: space.id }, data: { name } });
      return { ok: "El nombre de tu sala quedó guardado." };
    }
    const skin = skinFromAccent(String(form.get("accent") ?? ""), space.callSkin);
    if (!skin) return data({ error: "Elige un color válido." }, { status: 400 });
    await db.community.update({ where: { id: space.id }, data: { name, callSkin: skin } });
    return { ok: "Tu marca quedó guardada." };
  }
  if (intent === "schedule") {
    // El navegador manda la hora ya convertida a ISO (UTC) desde el huso de quien la eligió.
    const problem = await schedulePass(space, new Date(String(form.get("startsAt") ?? "")));
    return problem ? data({ error: problem }, { status: 400 }) : { ok: "Tu transmisión quedó programada." };
  }
  if (intent === "privacy") {
    const saved = await setYouTubePrivacy(space.id, form.get("privacy"));
    return saved ? { ok: "Listo: así saldrá tu próxima transmisión." } : data({ error: "Primero conecta tu canal." }, { status: 400 });
  }
  if (intent === "disconnect") {
    await disconnectDestination(space.id, "youtube");
    return { ok: "Canal desconectado. El permiso se revocó en Google." };
  }
  if (intent === "delete-recording") {
    const r = await deleteRecording(space.id, String(form.get("id") ?? ""));
    return r.ok ? { ok: "Grabación borrada: ese espacio ya quedó libre." } : data({ error: r.error }, { status: 400 });
  }
  if (intent === "billing") {
    if (!space.liveCustomerId) return data({ error: "No encontré tu suscripción." }, { status: 404 });
    throw redirect(await createLiveBillingPortal(space.liveCustomerId));
  }
  return data({ error: "Acción desconocida." }, { status: 400 });
};

const panel = "rounded-2xl border border-[#232D33] bg-[#141B20] p-5 sm:p-7";
const input =
  "h-11 w-full rounded-xl border border-[#232D33] bg-background px-4 text-[#F2F5F4] placeholder:text-[#7C8A8E] focus:border-brand-500 focus:outline-none";
const btn =
  "inline-flex h-11 items-center justify-center rounded-full bg-brand-500 px-6 text-sm font-semibold text-background transition hover:bg-brand-100 disabled:opacity-60";
const btnGhost =
  "inline-flex h-11 items-center justify-center rounded-full border border-[#232D33] px-5 text-sm font-semibold text-[#F2F5F4] transition hover:bg-[#1C252B]";

function Step({ n, title, done, children }: { n: number; title: string; done: boolean; children: React.ReactNode }) {
  return (
    <section className={panel}>
      <div className="flex items-center gap-3">
        <span
          className={`flex h-8 w-8 shrink-0 items-center justify-center rounded-full text-sm font-bold ${done ? "bg-brand-500 text-background" : "bg-[#17302C] text-brand-500"}`}
        >
          {done ? "✓" : n}
        </span>
        <h2 className="text-lg font-semibold text-[#F2F5F4]">{title}</h2>
      </div>
      <div className="mt-5">{children}</div>
    </section>
  );
}

function CopyField({ label, value }: { label: string; value: string }) {
  return (
    <label className="grid gap-1.5 text-sm text-[#7C8A8E]">
      {label}
      <input readOnly value={value} onFocus={(e) => e.currentTarget.select()} className={`${input} text-[13px]`} />
    </label>
  );
}

/** Fecha y hora en el huso de quien mira. En el servidor sale en hora del centro de México. */
function LocalDate({ iso }: { iso: string }) {
  const [text, setText] = useState(() => new Date(iso).toLocaleString("es-MX", { dateStyle: "long", timeStyle: "short", timeZone: "America/Mexico_City" }));
  useEffect(() => setText(new Date(iso).toLocaleString("es-MX", { dateStyle: "long", timeStyle: "short" })), [iso]);
  return <>{text}</>;
}

/** Pase por llamada: elegir (o mover) el día y la hora de la transmisión. */
function PassSchedule({ state, startsAt, opensAt, scheduleBy, busy }: { state: string; startsAt: string | null; opensAt: string | null; scheduleBy: string | null; busy: boolean }) {
  // `datetime-local` no trae huso: se convierte aquí, en el navegador de quien elige, y viaja en ISO.
  const [local, setLocal] = useState("");
  const iso = local && !Number.isNaN(new Date(local).getTime()) ? new Date(local).toISOString() : "";
  return (
    <section className={panel}>
      <h2 className="text-lg font-semibold text-[#F2F5F4]">{state === "unscheduled" ? "Elige cuándo transmites" : "Tu transmisión"}</h2>
      {startsAt && opensAt && (
        <p className="mt-3 text-[15px] text-[#D9E0DE]">
          {state === "open" ? "Tu sala ya está abierta. " : ""}
          Transmites el <b className="text-[#F2F5F4]"><LocalDate iso={startsAt} /></b>. La sala abre {PASS_LEAD_MIN} minutos antes para que pruebes.
        </p>
      )}
      {state === "unscheduled" && (
        <p className="mt-3 text-[15px] text-[#B7B9BA]">
          Tu pago ya quedó. Elige el día y la hora de tu evento: la sala abre {PASS_LEAD_MIN} minutos antes para que pruebes.
          {scheduleBy && (
            <>
              {" "}Tienes hasta el <b className="text-[#F2F5F4]"><LocalDate iso={scheduleBy} /></b> para programarla.
            </>
          )}
        </p>
      )}
      {state !== "open" && (
        <Form method="post" className="mt-4 flex flex-wrap items-end gap-3">
          <input type="hidden" name="intent" value="schedule" />
          <input type="hidden" name="startsAt" value={iso} />
          <label className="grid gap-1.5 text-sm text-[#7C8A8E]">
            {state === "unscheduled" ? "Día y hora" : "Cambiar día y hora"}
            <input type="datetime-local" value={local} onChange={(e) => setLocal(e.target.value)} required className={`${input} w-64`} />
          </label>
          <button disabled={busy || !iso} className={btn}>
            {state === "unscheduled" ? "Programar" : "Mover"}
          </button>
        </Form>
      )}
    </section>
  );
}

type LogoAnswer = { putUrl?: string; ok?: string; error?: string };

/** Logo de la sala: PNG o JPG, directo a Tigris con liga firmada (mismo flujo que las portadas del podcast). */
function LogoField({ slug, logo }: { slug: string; logo: string | null }) {
  const input = useRef<HTMLInputElement>(null);
  const [message, setMessage] = useState<{ tone: "ok" | "bad"; text: string } | null>(null);
  const [working, setWorking] = useState(false);
  const { revalidate } = useRevalidator();
  const call = async (intent: string): Promise<LogoAnswer> => {
    const body = new FormData();
    body.set("intent", intent);
    const res = await fetch(`/en-vivo/logo/${slug}`, { method: "POST", body });
    return (await res.json().catch(() => ({ error: "No hubo respuesta del servidor." }))) as LogoAnswer;
  };
  const finish = (answer: LogoAnswer) => {
    setMessage(answer.ok ? { tone: "ok", text: answer.ok } : { tone: "bad", text: answer.error ?? "No se pudo guardar el logo." });
    setWorking(false);
    if (answer.ok) revalidate();
  };
  const upload = async (file: File) => {
    setMessage(null);
    if (!/^image\/(png|jpeg)$/.test(file.type)) return setMessage({ tone: "bad", text: "El logo tiene que ser PNG o JPG." });
    if (file.size > 1_000_000) return setMessage({ tone: "bad", text: "El logo pesa más de 1 MB. Súbelo más ligero." });
    setWorking(true);
    const signed = await call("upload-url");
    if (!signed.putUrl) return finish(signed);
    const put = await fetch(signed.putUrl, { method: "PUT", headers: { "Content-Type": file.type }, body: file }).catch(() => null);
    if (!put?.ok) return finish({ error: "La subida falló. Revisa tu conexión y vuelve a intentarlo." });
    finish(await call("upload-done"));
  };
  return (
    <div className="grid gap-2 text-sm text-[#7C8A8E]">
      Tu logo (PNG o JPG, hasta 1 MB)
      <div className="flex flex-wrap items-center gap-3">
        {logo && <img src={logo} alt="Logo de tu sala" className="h-11 max-w-[160px] rounded-lg border border-[#232D33] bg-background object-contain p-1" />}
        <input
          ref={input}
          type="file"
          accept="image/png,image/jpeg"
          className="hidden"
          onChange={(e) => {
            const file = e.currentTarget.files?.[0];
            e.currentTarget.value = "";
            if (file) upload(file);
          }}
        />
        <button type="button" disabled={working} onClick={() => input.current?.click()} className={btnGhost}>
          {working ? "Subiendo…" : logo ? "Cambiar logo" : "Subir logo"}
        </button>
        {logo && (
          <button
            type="button"
            disabled={working}
            onClick={async () => {
              setWorking(true);
              finish(await call("remove"));
            }}
            className="text-xs underline underline-offset-2 hover:text-[#F2F5F4]"
          >
            Quitar
          </button>
        )}
      </div>
      {message && <p className={message.tone === "ok" ? "text-brand-500" : "text-[#F08A80]"}>{message.text}</p>}
    </div>
  );
}

const RECORDING_STATUS: Record<string, string> = {
  recording: "Grabando ahora",
  uploading: "Procesando el video",
  failed: "No se pudo procesar: escríbenos",
};

type RecordingRow = { id: string; title: string; status: string; endedAt: string; minutes: number | null; poster: string | null };

type Storage = { limitHours: number; usedHours: number; full: boolean } | null;

function Recordings({ slug, recordings, storage }: { slug: string; recordings: RecordingRow[]; storage: Storage }) {
  const [open, setOpen] = useState<string | null>(null);
  return (
    <section className={panel}>
      <div className="flex flex-wrap items-baseline justify-between gap-2">
        <h2 className="text-lg font-semibold text-[#F2F5F4]">Tus grabaciones</h2>
        {storage && (
          <span className={`text-sm ${storage.full ? "font-semibold text-[#F08A80]" : "text-[#7C8A8E]"}`}>
            {storage.usedHours} h de {storage.limitHours} h
          </span>
        )}
      </div>
      {storage && (
        <div className="mt-3 h-2 overflow-hidden rounded-full bg-[#232D33]" aria-hidden>
          <div
            className={`h-full rounded-full ${storage.full ? "bg-[#C4544E]" : "bg-brand-500"}`}
            style={{ width: `${Math.min(100, (storage.usedHours / storage.limitHours) * 100)}%` }}
          />
        </div>
      )}
      {storage?.full && (
        <p className="mt-3 text-sm text-[#F08A80]">
          Tu almacenamiento está lleno: tus transmisiones salen a YouTube pero ya no se guardan aquí. Borra alguna grabación o{" "}
          <a href="/en-vivo#precios" className="font-semibold underline">cámbiate al plan Taller</a>.
        </p>
      )}
      {recordings.length === 0 ? (
        <p className="mt-3 text-[15px] text-[#B7B9BA]">Cada vez que das «Grabar» en tu sala, el video aparece aquí al terminar.</p>
      ) : (
        <ul className="mt-4 grid gap-3">
          {recordings.map((r) => (
            <li key={r.id} className="rounded-xl border border-[#232D33] p-4">
              <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
                <span className="font-medium text-[#F2F5F4]">{r.title}</span>
                <span className="text-sm text-[#7C8A8E]">
                  {new Date(r.endedAt).toLocaleDateString("es-MX", { day: "numeric", month: "short", year: "numeric", timeZone: "America/Mexico_City" })}
                  {r.minutes ? ` · ${r.minutes} min` : ""}
                </span>
                {r.status === "ready" ? (
                  <button type="button" onClick={() => setOpen(open === r.id ? null : r.id)} className="ml-auto text-sm font-semibold text-brand-500">
                    {open === r.id ? "Cerrar" : "Ver"}
                  </button>
                ) : (
                  <span className="ml-auto text-sm text-[#7C8A8E]">{RECORDING_STATUS[r.status] ?? r.status}</span>
                )}
                {r.status !== "recording" && (
                  <Form
                    method="post"
                    onSubmit={(e) => {
                      if (!window.confirm(`¿Borrar «${r.title}»? Ya no se podrá recuperar.`)) e.preventDefault();
                    }}
                  >
                    <input type="hidden" name="intent" value="delete-recording" />
                    <input type="hidden" name="id" value={r.id} />
                    <button className="text-sm text-[#7C8A8E] hover:text-[#F08A80]">Borrar</button>
                  </Form>
                )}
              </div>
              {open === r.id && (
                <div className="mt-3 overflow-hidden rounded-lg">
                  <ClubVideo srcUrl={`/comunidad/${slug}/grabacion/${r.id}`} poster={r.poster} />
                </div>
              )}
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}

/** Aviso de la prueba gratis: qué incluye, o que ya se usó, con la salida a los planes. */
function TrialNotice({ air, roomUntil, active }: { air: "ready" | "running" | "used"; roomUntil: string | null; active: boolean }) {
  const until = roomUntil ? new Date(roomUntil).toLocaleDateString("es-MX", { day: "numeric", month: "long", timeZone: "America/Mexico_City" }) : null;
  const done = air === "used" || !active;
  return (
    <div className="rounded-2xl border border-brand-500/40 bg-[#17302C] px-5 py-4 text-[15px] text-[#D9E0DE]">
      {done ? (
        <p>
          {air === "used" ? `Ya usaste los ${TRIAL_MINUTES} minutos de tu prueba.` : "Tu prueba terminó."} Tu primera transmisión completa cuesta $
          {livePlans[0].priceMxn} MXN.
        </p>
      ) : (
        <ul className="grid gap-1.5">
          <li>
            <strong className="text-[#F2F5F4]">{TRIAL_MINUTES} minutos al aire</strong> en tu canal de YouTube, en modo oculto.
          </li>
          <li>Conecta tu canal, abre tu sala y da clic en «Grabar» con «En vivo» encendido.</li>
          {until && <li>Tu sala de prueba abre hasta el {until}; sin canal conectado también puedes entrar a probar cámara y pantalla.</li>}
        </ul>
      )}
      <a href="/en-vivo#precios" className={`${btn} mt-4`}>
        {done ? "Elegir un plan" : "Ver planes"}
      </a>
    </div>
  );
}

export default function LiveStart() {
  const { space, youtube, recordings, storage, youtubeConfigured, guestLink, speakerLink, connect } = useLoaderData<typeof loader>();
  const result = useActionData<typeof action>() as { ok?: string; error?: string } | undefined;
  const busy = useNavigation().state !== "idle";
  return (
    <main className="min-h-screen bg-background pb-20 pt-28 text-[#D9E0DE]">
      <div className="mx-auto grid w-full max-w-[720px] gap-4 px-5">
        <header className="mb-2">
          <p className="text-sm text-[#7C8A8E]">{space.trial ? "Prueba gratis" : `Plan ${space.plan}`}</p>
          <h1 className="mt-1 text-3xl font-bold tracking-tight text-[#F2F5F4]">Tu sala en vivo</h1>
        </header>

        {space.airs && space.active && (
          <p className={`mb-3 rounded-xl border px-4 py-3 text-sm ${space.airs.left === 0 ? "border-[#C4544E]/50 bg-[#C4544E]/10 text-[#F08A80]" : "border-[#232D33] bg-[#141B20] text-[#D9E0DE]"}`}>
            {space.airs.left === 0 ? (
              <>
                Ya usaste tus {space.airs.limit} transmisiones de este mes. Con el plan Pro son ilimitadas:{" "}
                <a href="/en-vivo#precios" className="font-semibold underline">ver planes</a>.
              </>
            ) : (
              <>
                Te {space.airs.left === 1 ? "queda" : "quedan"} <b className="text-[#F2F5F4]">{space.airs.left} de {space.airs.limit}</b>{" "}
                {space.airs.left === 1 ? "transmisión" : "transmisiones"} este mes.
              </>
            )}
          </p>
        )}
        {space.trial && <TrialNotice air={space.trial.air} roomUntil={space.trial.roomUntil} active={space.active} />}
        {!space.active && !space.pass && !space.trial && (
          <p className="rounded-xl border border-[#C4544E]/50 bg-[#C4544E]/10 px-4 py-3 text-sm text-[#F08A80]">
            Tu plan ya no está activo: la sala no abre.{" "}
            <a href="/en-vivo#precios" className="font-semibold underline">
              Vuelve a activarlo
            </a>
            .
          </p>
        )}
        {space.pass === "used" && (
          <p className="rounded-xl border border-[#232D33] bg-[#141B20] px-4 py-3 text-sm text-[#D9E0DE]">
            Tu transmisión ya pasó.{" "}
            <a href="/en-vivo#precios" className="font-semibold text-brand-500 underline">
              Compra otra o pásate a un plan mensual
            </a>
            .
          </p>
        )}
        {space.pass === "expired" && (
          <p className="rounded-xl border border-[#232D33] bg-[#141B20] px-4 py-3 text-sm text-[#D9E0DE]">
            Tu pase venció sin programarse: había {PASS_SCHEDULE_DAYS} días para elegir la fecha.{" "}
            <a href="/en-vivo#precios" className="font-semibold text-brand-500 underline">
              Compra otra transmisión o pásate a un plan mensual
            </a>
            .
          </p>
        )}
        {space.pass && space.pass !== "used" && space.pass !== "expired" && (
          <PassSchedule state={space.pass} startsAt={space.startsAt} opensAt={space.opensAt} scheduleBy={space.scheduleBy} busy={busy} />
        )}
        {space.pastDue && (
          <p className="rounded-xl border border-[#C4544E]/50 bg-[#C4544E]/10 px-4 py-3 text-sm text-[#F08A80]">
            No pudimos cobrar tu último mes. Actualiza tu tarjeta abajo para no perder la sala.
          </p>
        )}
        {connect.result === "ok" && <p className="rounded-xl bg-[#17302C] px-4 py-3 text-sm text-brand-500">Tu canal de YouTube quedó conectado.</p>}
        {connect.result === "error" && (
          <p className="rounded-xl border border-[#C4544E]/50 px-4 py-3 text-sm text-[#F08A80]">
            No se pudo conectar el canal{connect.detail ? `: ${connect.detail}` : ""}.
          </p>
        )}
        {result?.ok && <p className="rounded-xl bg-[#17302C] px-4 py-3 text-sm text-brand-500">{result.ok}</p>}
        {result?.error && <p className="rounded-xl border border-[#C4544E]/50 px-4 py-3 text-sm text-[#F08A80]">{result.error}</p>}

        <Step n={1} title={space.canBrand ? "Pon tu marca" : "Ponle nombre a tu sala"} done={space.canBrand ? space.branded : false}>
          <Form method="post" className="grid gap-4">
            <input type="hidden" name="intent" value="brand" />
            <label className="grid gap-1.5 text-sm text-[#7C8A8E]">
              Nombre de tu sala
              <input name="name" defaultValue={space.name} maxLength={60} required className={input} />
            </label>
            {space.canBrand && (
              <label className="grid gap-1.5 text-sm text-[#7C8A8E]">
                Tu color
                <input type="color" name="accent" defaultValue={space.accent} className="h-11 w-24 cursor-pointer rounded-xl border border-[#232D33] bg-background p-1" />
              </label>
            )}
            <div>
              <button disabled={busy} className={btn}>
                Guardar
              </button>
            </div>
          </Form>
          {space.canBrand ? (
            <div className="mt-5 border-t border-[#232D33] pt-5">
              <LogoField slug={space.slug} logo={space.logo} />
            </div>
          ) : (
            <p className="mt-5 border-t border-[#232D33] pt-5 text-sm text-[#7C8A8E]">
              Tu color y tu logo en la sala vienen desde el plan Pro.{" "}
              <a href="/en-vivo#precios" className="text-[#D9E0DE] underline underline-offset-2">
                Ver planes
              </a>
            </p>
          )}
        </Step>

        <Step n={2} title="Conecta tu canal de YouTube" done={!!youtube}>
          {youtube ? (
            <div className="grid gap-4">
              <p className="text-[15px] text-[#F2F5F4]">
                Canal conectado:{" "}
                <a href={youtube.channelUrl} target="_blank" rel="noopener" className="underline">
                  {youtube.account}
                </a>
              </p>
              {youtube.liveReady === false && (
                <p className="rounded-xl border border-[#C4544E]/50 px-4 py-3 text-sm text-[#F08A80]">
                  Tu canal todavía no tiene activadas las transmisiones en vivo.{" "}
                  <a href="https://www.youtube.com/features" target="_blank" rel="noopener" className="font-semibold underline">
                    Actívalas en YouTube
                  </a>{" "}
                  (tarda hasta 24 horas) y vuelve a esta página.
                </p>
              )}
              {space.trial && <p className="text-sm text-[#7C8A8E]">En la prueba tu transmisión sale oculta: sólo la ve quien tenga la liga.</p>}
              <Form method="post" className={space.trial ? "hidden" : "flex flex-wrap items-end gap-3"}>
                <input type="hidden" name="intent" value="privacy" />
                <label className="grid gap-1.5 text-sm text-[#7C8A8E]">
                  Tus transmisiones salen como
                  <select name="privacy" defaultValue={youtube.privacy} className={`${input} w-56`}>
                    <option value="public">Públicas</option>
                    <option value="unlisted">Ocultas (sólo con la liga)</option>
                  </select>
                </label>
                <button disabled={busy} className={btnGhost}>
                  Guardar
                </button>
              </Form>
              <Form method="post">
                <input type="hidden" name="intent" value="disconnect" />
                <button className="text-xs text-[#7C8A8E] underline underline-offset-2 hover:text-[#F2F5F4]">Desconectar el canal</button>
              </Form>
            </div>
          ) : youtubeConfigured ? (
            <div className="grid gap-3">
              <p className="text-[15px] text-[#B7B9BA]">
                Das permiso con tu cuenta de Google y tu canal queda ligado a tu sala. Hazlo un día antes de tu evento si tu canal nunca ha
                transmitido.
              </p>
              <div>
                <a href={`/comunidad/${space.slug}/transmision`} className={btn}>
                  Conectar YouTube
                </a>
              </div>
            </div>
          ) : (
            <p className="text-sm text-[#F08A80]">La conexión con YouTube no está disponible en este momento. Escríbenos a brenda@fixter.org.</p>
          )}
        </Step>

        <Step n={3} title="Abre tu sala" done={false}>
          <div className="grid gap-4">
            <p className="text-[15px] text-[#B7B9BA]">
              Entras como anfitrión. Dentro de la sala, el botón «Grabar» con «En vivo» encendido manda la transmisión a tu canal.
            </p>
            <div>
              {space.active ? (
                <a href={`/en-vivo/sala/${space.slug}`} className={btn}>
                  Abrir mi sala
                </a>
              ) : (
                <span className={`${btn} pointer-events-none opacity-60`}>Abrir mi sala</span>
              )}
            </div>
            {space.viewers > 0 && <CopyField label={`Liga para tu público: hasta ${space.viewers} personas ven y escriben en el chat`} value={guestLink} />}
            <CopyField
              label={`Invitación para participantes: hasta ${space.speakers} contigo, hablan y comparten pantalla`}
              value={speakerLink}
            />
            {space.viewers === 0 && <p className="text-sm text-[#7C8A8E]">Tu público ve la transmisión en tu canal de YouTube.</p>}
            {space.height < 1080 && (
              <p className="rounded-xl border border-[#232D33] bg-background px-4 py-3 text-sm text-[#D9E0DE]">
                Tu plan transmite en {space.height}p.{" "}
                <a href="/en-vivo#precios" className="font-semibold text-brand-500 underline underline-offset-2">
                  Pásate a 1080p Full HD
                </a>
              </p>
            )}
          </div>
        </Step>

        {space.keepsRecording ? (
          <Recordings slug={space.slug} recordings={recordings} storage={storage} />
        ) : (
          <section className={panel}>
            <h2 className="text-lg font-semibold text-[#F2F5F4]">Tu grabación</h2>
            <p className="mt-3 text-[15px] text-[#B7B9BA]">
              Al terminar, el video completo queda en tu canal de YouTube. Para verlo y descargarlo también aquí, pásate al plan Pro.
            </p>
          </section>
        )}

        <section className={`${panel} flex flex-wrap items-center gap-3`}>
          {space.monthly && (
            <Form method="post">
              <input type="hidden" name="intent" value="billing" />
              <button className={btnGhost}>Tarjeta y cancelación</button>
            </Form>
          )}
          <a href="mailto:brenda@fixter.org" className="text-sm text-[#7C8A8E] underline underline-offset-2">
            Ayuda
          </a>
        </section>
      </div>
    </main>
  );
}

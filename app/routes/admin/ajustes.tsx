import type { ActionFunctionArgs, LoaderFunctionArgs } from "react-router";
import {
  Form,
  data,
  useActionData,
  useLoaderData,
  useNavigation,
} from "react-router";
import { getAdminOrRedirect } from "~/.server/dbGetters";
import {
  isSettingKey,
  listSettings,
  setSetting,
} from "~/.server/config/settings.server";
import {
  keepSpareTransmitter,
  listTransmittersForAdmin,
  saveTransmitter,
} from "~/.server/services/live-transmitters.server";
import {
  boxStep,
  lastBoxError,
  provisioning,
  setVaultSecret,
  TENANT_TOKEN_KEY,
  tenantConfigured,
} from "~/.server/services/call-boxes.server";
import {
  listRoomBoxesForAdmin,
  provisionRoomBox,
} from "~/.server/services/call-room-boxes.server";
import { AdminNav } from "~/components/admin/AdminNav";

/// Ajustes operativos en caliente (9-dic-2026): interruptores de la DB y el registro de
/// transmisores de /en-vivo. Nada de esto vive en envs; los secretos de cada caja se guardan
/// cifrados y aquí sólo se escriben (rotar), nunca se muestran.
export const loader = async ({ request }: LoaderFunctionArgs) => {
  await getAdminOrRedirect(request);
  const [settings, transmitters, roomBoxes, tenant, txBirth, roomBirth] =
    await Promise.all([
      listSettings(),
      listTransmittersForAdmin(),
      listRoomBoxesForAdmin(),
      tenantConfigured(),
      provisioning("tx"),
      provisioning("rooms"),
    ]);
  const errors = Object.fromEntries(
    [...lastBoxError].map(([k, v]) => [
      k,
      `${v.error} (${v.at.toISOString()})`,
    ]),
  );
  const steps = Object.fromEntries(
    [...boxStep].map(([k, v]) => [
      k,
      `${v.step} (desde ${v.at.toISOString().slice(11, 19)} UTC)`,
    ]),
  );
  return {
    settings,
    transmitters,
    roomBoxes,
    tenant,
    txBirth,
    roomBirth,
    errors,
    steps,
  };
};

export const action = async ({ request }: ActionFunctionArgs) => {
  const admin = await getAdminOrRedirect(request);
  const form = await request.formData();
  const intent = String(form.get("intent") ?? "");
  if (intent === "setting") {
    const key = String(form.get("key") ?? "");
    if (!isSettingKey(key))
      return data({ error: "Ajuste desconocido" }, { status: 400 });
    // Hoy todos los ajustes son interruptores; un tipo nuevo trae su propio control.
    const r = await setSetting(key, form.get("value") === "true", admin.email);
    return r.ok
      ? { ok: `Guardado: ${key}` }
      : data({ error: r.error }, { status: 400 });
  }
  if (intent === "transmitter") {
    const r = await saveTransmitter({
      id: String(form.get("id") ?? "") || undefined,
      name: String(form.get("name") ?? ""),
      url: String(form.get("url") ?? ""),
      token: String(form.get("token") ?? ""),
      secret: String(form.get("secret") ?? ""),
      trialOnly: form.get("trialOnly") === "on",
      enabled: form.get("enabled") === "on",
    });
    return r.ok
      ? { ok: "Transmisor guardado" }
      : data({ error: r.error }, { status: 400 });
  }
  if (intent === "tenant-token") {
    const token = String(form.get("token") ?? "").trim();
    if (token.length < 32)
      return data({ error: "Ese token es demasiado corto" }, { status: 400 });
    const r = await setVaultSecret(TENANT_TOKEN_KEY, token, admin.email);
    return r.ok
      ? { ok: "Token de cajas guardado" }
      : data({ error: r.error }, { status: 400 });
  }
  // Levantar a mano (para probar o adelantarse a un evento grande). Corre en segundo plano: ~1–2 min.
  if (intent === "spawn-tx") {
    void keepSpareTransmitter({ force: true });
    return {
      ok: "Levantando un transmisor nuevo; aparece aquí en 1–2 minutos.",
    };
  }
  if (intent === "spawn-rooms") {
    void provisionRoomBox();
    return {
      ok: "Levantando una caja de salas nueva; aparece aquí en 1–2 minutos.",
    };
  }
  return data({ error: "Acción desconocida" }, { status: 400 });
};

const fmt = (d: Date | string | null) =>
  d
    ? new Date(d).toLocaleString("es-MX", {
        dateStyle: "medium",
        timeStyle: "short",
        timeZone: "America/Mexico_City",
      })
    : "—";

export default function AdminAjustes() {
  const {
    settings,
    transmitters,
    roomBoxes,
    tenant,
    txBirth,
    roomBirth,
    errors,
    steps,
  } = useLoaderData<typeof loader>();
  const result = useActionData<typeof action>();
  const busy = useNavigation().state !== "idle";
  const input =
    "w-full rounded-lg border border-zinc-300 px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-zinc-400";
  const paid = transmitters.filter((t) => t.enabled && !t.trialOnly).length;
  const trial = transmitters.filter((t) => t.enabled && t.trialOnly).length;

  return (
    <main className="min-h-screen bg-gray-50 ml-48">
      <AdminNav />
      <div className="max-w-7xl mx-auto px-8 py-10 space-y-8">
        <header>
          <h1 className="text-2xl font-bold text-zinc-900">
            Ajustes de En vivo
          </h1>
          <p className="text-sm text-zinc-500 mt-1">
            Lo que cambies aquí se aplica solo en unos segundos.
          </p>
          {result && "ok" in result && (
            <p className="mt-3 rounded-lg bg-emerald-50 text-emerald-800 px-3 py-2 text-sm">
              {result.ok}
            </p>
          )}
          {result && "error" in result && (
            <p className="mt-3 rounded-lg bg-red-50 text-red-700 px-3 py-2 text-sm">
              {result.error}
            </p>
          )}
        </header>

        {/* Escritorio: a la izquierda los interruptores y las cajas de salas; a la derecha los transmisores. */}
        <div className="grid gap-8 lg:grid-cols-[minmax(0,5fr)_minmax(0,7fr)] items-start">
          <div className="space-y-6">
            {settings.map((s) => (
              <section
                key={s.key}
                className="rounded-2xl border border-zinc-200 bg-white p-5 shadow-sm"
              >
                <div className="flex items-start justify-between gap-4">
                  <div>
                    <p className="font-semibold text-zinc-900">{s.label}</p>
                    <p className="text-sm text-zinc-600 mt-1">
                      {s.value ? s.help.on : s.help.off}
                    </p>
                  </div>
                  <Form method="post">
                    <input type="hidden" name="intent" value="setting" />
                    <input type="hidden" name="key" value={s.key} />
                    <input
                      type="hidden"
                      name="value"
                      value={String(!s.value)}
                    />
                    <button
                      disabled={busy}
                      aria-label={s.value ? "Apagar" : "Encender"}
                      className={`relative h-7 w-12 shrink-0 rounded-full transition-colors ${s.value ? "bg-emerald-500" : "bg-zinc-300"}`}
                    >
                      <span
                        className={`absolute top-1 h-5 w-5 rounded-full bg-white shadow transition-all ${s.value ? "left-6" : "left-1"}`}
                      />
                    </button>
                  </Form>
                </div>
                {s.updatedBy && (
                  <p className="text-xs text-zinc-400 mt-3">
                    Último cambio:{" "}
                    {s.updatedBy === "migración env"
                      ? "configuración inicial"
                      : s.updatedBy}
                    , {fmt(s.updatedAt)}
                  </p>
                )}
              </section>
            ))}

            <section className="rounded-2xl border border-zinc-200 bg-white p-5 shadow-sm">
              <p className="font-semibold text-zinc-900">Cajas bajo demanda</p>
              <p className="text-sm text-zinc-600 mt-1">
                {tenant.configured
                  ? `Encendido: cuando no hay lugar, la caja que hace falta nace sola. Token guardado por ${tenant.updatedBy ?? "—"}, ${fmt(tenant.updatedAt)}.`
                  : "Apagado: falta el token de cajas. Sin él, cuando no hay lugar la llamada no arranca."}
              </p>
              <details className="mt-3">
                <summary className="cursor-pointer text-xs text-zinc-400 hover:text-zinc-600">
                  {tenant.configured
                    ? "Cambiar el token (técnico)"
                    : "Pegar el token (técnico)"}
                </summary>
                <Form method="post" className="mt-3 flex gap-3">
                  <input type="hidden" name="intent" value="tenant-token" />
                  <input
                    name="token"
                    type="password"
                    autoComplete="off"
                    placeholder="Token de inquilino de sandbox-host"
                    className={input}
                    required
                  />
                  <button
                    disabled={busy}
                    className="rounded-lg bg-zinc-900 text-white px-4 py-1.5 text-sm font-medium"
                  >
                    Guardar
                  </button>
                </Form>
              </details>
            </section>

            <section className="space-y-3">
              <div>
                <h2 className="font-semibold text-zinc-900">Cajas de salas</h2>
                <p className="text-sm text-zinc-600 mt-1">
                  La principal (llamadas.fixtergeek.com) recibe hasta 100
                  personas en 5 salas. Si una sala nueva no cabe, nace otra caja
                  y la sala se queda ahí todo el día. Las que nacieron solas se
                  borran tras 24 h sin salas.
                </p>
                <Form method="post" className="mt-2">
                  <input type="hidden" name="intent" value="spawn-rooms" />
                  <button
                    disabled={busy || roomBirth || !tenant.configured}
                    className="rounded-lg border border-zinc-300 bg-white px-3 py-1.5 text-sm text-zinc-700 disabled:opacity-50"
                  >
                    {roomBirth
                      ? "Naciendo una caja de salas…"
                      : "Levantar una ahora"}
                  </button>
                </Form>
                {steps.rooms && (
                  <p className="mt-2 text-xs text-sky-700">
                    Naciendo: {steps.rooms}
                  </p>
                )}
                {errors.rooms && (
                  <p className="mt-2 text-xs text-red-700">
                    La última no nació: {errors.rooms}
                  </p>
                )}
              </div>
              <div className="grid gap-3 sm:grid-cols-2">
                {roomBoxes.map((b) => (
                  <div
                    key={b.id}
                    className="rounded-2xl border border-zinc-200 bg-white p-4 shadow-sm text-sm"
                  >
                    <p className="font-semibold text-zinc-900">
                      {b.name}
                      {b.auto && (
                        <span className="ml-2 rounded-full bg-sky-50 px-2 py-0.5 text-xs font-normal text-sky-700">
                          nació sola
                        </span>
                      )}
                    </p>
                    <p className="text-zinc-600">
                      Última sala: {fmt(b.lastUsedAt)}
                    </p>
                  </div>
                ))}
              </div>
            </section>
          </div>

          <section className="space-y-3">
            <div>
              <h2 className="font-semibold text-zinc-900">Transmisores</h2>
              <p className="text-sm text-zinc-600 mt-1">
                Cada transmisor graba (y manda a YouTube){" "}
                <b>una llamada a la vez</b>. Hoy pueden grabar al mismo tiempo{" "}
                <b>
                  {paid} {paid === 1 ? "llamada" : "llamadas"} de clientes que
                  pagan
                </b>
                {trial
                  ? ` y ${trial} ${trial === 1 ? "prueba gratis" : "pruebas gratis"}`
                  : ""}
                . Si se ocupan todos, nace otro solo (1–2 min) y siempre queda
                uno libre; los que nacieron solos se borran tras 24 h sin uso.
              </p>
              <Form method="post" className="mt-2 flex items-center gap-3">
                <input type="hidden" name="intent" value="spawn-tx" />
                <button
                  disabled={busy || txBirth || !tenant.configured}
                  className="rounded-lg border border-zinc-300 bg-white px-3 py-1.5 text-sm text-zinc-700 disabled:opacity-50"
                >
                  {txBirth ? "Naciendo un transmisor…" : "Levantar uno ahora"}
                </button>
              </Form>
              {steps.tx && (
                <p className="mt-2 text-xs text-sky-700">
                  Naciendo: {steps.tx}
                </p>
              )}
              {errors.tx && (
                <p className="mt-2 text-xs text-red-700">
                  El último no nació: {errors.tx}
                </p>
              )}
            </div>
            <div className="grid gap-4 2xl:grid-cols-2">
              {transmitters.map((t) => (
                <div
                  key={t.id}
                  className="rounded-2xl border border-zinc-200 bg-white p-5 shadow-sm"
                >
                  <div className="flex items-center justify-between gap-4">
                    <div>
                      <p className="font-semibold text-zinc-900">
                        {t.name}
                        {t.auto && (
                          <span className="ml-2 rounded-full bg-sky-50 px-2 py-0.5 text-xs font-normal text-sky-700">
                            nació solo
                          </span>
                        )}
                      </p>
                      <p className="text-sm text-zinc-600">
                        {!t.enabled
                          ? "En pausa: no toma llamadas nuevas."
                          : t.trialOnly
                            ? "Sólo para pruebas gratis: así una prueba nunca le quita lugar a un cliente."
                            : "Para clientes que pagan y el club."}
                      </p>
                    </div>
                    <Form method="post">
                      <input type="hidden" name="intent" value="transmitter" />
                      <input type="hidden" name="id" value={t.id} />
                      <input type="hidden" name="name" value={t.name} />
                      <input type="hidden" name="url" value={t.url} />
                      {t.trialOnly && (
                        <input type="hidden" name="trialOnly" value="on" />
                      )}
                      {!t.enabled && (
                        <input type="hidden" name="enabled" value="on" />
                      )}
                      <button
                        disabled={busy}
                        className={`shrink-0 whitespace-nowrap rounded-full px-4 py-1.5 text-sm font-medium ${t.enabled ? "bg-emerald-50 text-emerald-700 hover:bg-emerald-100" : "bg-zinc-100 text-zinc-600 hover:bg-zinc-200"}`}
                      >
                        {t.enabled
                          ? "Disponible · pausar"
                          : "En pausa · reactivar"}
                      </button>
                    </Form>
                  </div>

                  <details className="mt-4 group">
                    <summary className="cursor-pointer text-xs text-zinc-400 hover:text-zinc-600">
                      Detalles técnicos
                    </summary>
                    <Form method="post" className="mt-3 space-y-3">
                      <input type="hidden" name="intent" value="transmitter" />
                      <input type="hidden" name="id" value={t.id} />
                      {t.enabled && (
                        <input type="hidden" name="enabled" value="on" />
                      )}
                      <label className="block text-xs text-zinc-500">
                        Nombre
                        <input
                          name="name"
                          defaultValue={t.name}
                          className={`${input} mt-1`}
                        />
                      </label>
                      <label className="block text-xs text-zinc-500">
                        Dirección de la caja
                        <input
                          name="url"
                          defaultValue={t.url}
                          className={`${input} mt-1`}
                        />
                      </label>
                      <p className="text-xs text-zinc-500">
                        Llaves de la caja (guardadas cifradas; déjalas vacías
                        para no cambiarlas):
                      </p>
                      <div className="grid grid-cols-2 gap-3">
                        <input
                          name="token"
                          type="password"
                          autoComplete="off"
                          placeholder="ADMIN_TOKEN nuevo"
                          className={input}
                        />
                        <input
                          name="secret"
                          type="password"
                          autoComplete="off"
                          placeholder="EVENT_TICKET_SECRET nuevo"
                          className={input}
                        />
                      </div>
                      <div className="flex items-center gap-4 text-sm text-zinc-700">
                        <label className="flex items-center gap-2">
                          <input
                            type="checkbox"
                            name="trialOnly"
                            defaultChecked={t.trialOnly}
                          />{" "}
                          Sólo pruebas gratis
                        </label>
                        <button
                          disabled={busy}
                          className="ml-auto rounded-lg bg-zinc-900 text-white px-4 py-1.5 text-sm font-medium"
                        >
                          Guardar
                        </button>
                      </div>
                    </Form>
                  </details>
                </div>
              ))}
            </div>

            <details className="rounded-2xl border border-dashed border-zinc-300 bg-white p-5">
              <summary className="cursor-pointer text-sm font-medium text-zinc-700">
                Agregar un transmisor (técnico)
              </summary>
              <p className="text-xs text-zinc-500 mt-2">
                Primero se crea la caja en el servidor; aquí sólo se registra
                con su dirección y sus llaves.
              </p>
              <Form method="post" className="mt-3 space-y-3">
                <input type="hidden" name="intent" value="transmitter" />
                <input type="hidden" name="enabled" value="on" />
                <div className="grid grid-cols-2 gap-3">
                  <input
                    name="name"
                    placeholder="Transmisor 4"
                    className={input}
                    required
                  />
                  <input
                    name="url"
                    placeholder="https://sb-…-8088.sandboxes.easybits.cloud"
                    className={input}
                    required
                  />
                  <input
                    name="token"
                    type="password"
                    autoComplete="off"
                    placeholder="ADMIN_TOKEN"
                    className={input}
                    required
                  />
                  <input
                    name="secret"
                    type="password"
                    autoComplete="off"
                    placeholder="EVENT_TICKET_SECRET"
                    className={input}
                    required
                  />
                </div>
                <div className="flex items-center gap-4 text-sm text-zinc-700">
                  <label className="flex items-center gap-2">
                    <input type="checkbox" name="trialOnly" /> Sólo pruebas
                    gratis
                  </label>
                  <button
                    disabled={busy}
                    className="ml-auto rounded-lg bg-zinc-900 text-white px-4 py-1.5 text-sm font-medium"
                  >
                    Agregar
                  </button>
                </div>
              </Form>
            </details>
          </section>
        </div>
      </div>
    </main>
  );
}

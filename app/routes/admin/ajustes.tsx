import type { ActionFunctionArgs, LoaderFunctionArgs } from "react-router";
import { Form, data, useActionData, useLoaderData, useNavigation } from "react-router";
import { getAdminOrRedirect } from "~/.server/dbGetters";
import { isSettingKey, listSettings, setSetting } from "~/.server/config/settings.server";
import { listTransmittersForAdmin, saveTransmitter } from "~/.server/services/live-transmitters.server";
import { AdminNav } from "~/components/admin/AdminNav";

/// Ajustes operativos en caliente (9-dic-2026): interruptores de la DB y el registro de
/// transmisores de /en-vivo. Nada de esto vive en envs; los secretos de cada caja se guardan
/// cifrados y aquí sólo se escriben (rotar), nunca se muestran.
export const loader = async ({ request }: LoaderFunctionArgs) => {
  await getAdminOrRedirect(request);
  const [settings, transmitters] = await Promise.all([listSettings(), listTransmittersForAdmin()]);
  return { settings, transmitters };
};

export const action = async ({ request }: ActionFunctionArgs) => {
  const admin = await getAdminOrRedirect(request);
  const form = await request.formData();
  const intent = String(form.get("intent") ?? "");
  if (intent === "setting") {
    const key = String(form.get("key") ?? "");
    if (!isSettingKey(key)) return data({ error: "Ajuste desconocido" }, { status: 400 });
    // Hoy todos los ajustes son interruptores; un tipo nuevo trae su propio control.
    const r = await setSetting(key, form.get("value") === "true", admin.email);
    return r.ok ? { ok: `Guardado: ${key}` } : data({ error: r.error }, { status: 400 });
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
    return r.ok ? { ok: "Transmisor guardado" } : data({ error: r.error }, { status: 400 });
  }
  return data({ error: "Acción desconocida" }, { status: 400 });
};

const fmt = (d: Date | string | null) =>
  d ? new Date(d).toLocaleString("es-MX", { dateStyle: "medium", timeStyle: "short", timeZone: "America/Mexico_City" }) : "—";

export default function AdminAjustes() {
  const { settings, transmitters } = useLoaderData<typeof loader>();
  const result = useActionData<typeof action>();
  const busy = useNavigation().state !== "idle";
  const input = "w-full rounded-lg border border-zinc-300 px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-zinc-400";

  return (
    <main className="min-h-screen bg-gray-50 ml-48">
      <AdminNav />
      <div className="max-w-3xl mx-auto px-6 py-10 space-y-10">
        <header>
          <h1 className="text-2xl font-bold text-zinc-900">Ajustes</h1>
          <p className="text-sm text-zinc-500 mt-1">Se aplican en ≤ 15 s, sin reiniciar la web. Los secretos de las cajas se guardan cifrados y no se muestran.</p>
          {result && "ok" in result && <p className="mt-3 rounded-lg bg-emerald-50 text-emerald-800 px-3 py-2 text-sm">{result.ok}</p>}
          {result && "error" in result && <p className="mt-3 rounded-lg bg-red-50 text-red-700 px-3 py-2 text-sm">{result.error}</p>}
        </header>

        <section className="space-y-3">
          <h2 className="text-sm font-semibold text-zinc-700 uppercase tracking-wide">Interruptores</h2>
          {settings.map((s) => (
            <div key={s.key} className="rounded-xl border border-zinc-200 bg-white p-4 shadow-sm flex items-start justify-between gap-4">
              <div>
                <p className="font-medium text-zinc-900">{s.label}</p>
                <p className="text-sm text-zinc-500 mt-0.5">{s.help}</p>
                <p className="text-xs text-zinc-400 mt-2">
                  <code>{s.key}</code> · {s.updatedBy ? `cambió ${s.updatedBy}, ${fmt(s.updatedAt)}` : "valor por defecto"}
                </p>
              </div>
              <Form method="post">
                <input type="hidden" name="intent" value="setting" />
                <input type="hidden" name="key" value={s.key} />
                <input type="hidden" name="value" value={String(!s.value)} />
                <button
                  disabled={busy}
                  className={`shrink-0 rounded-full px-4 py-1.5 text-sm font-medium ${s.value ? "bg-emerald-600 text-white" : "bg-zinc-200 text-zinc-700"}`}
                >
                  {s.value ? "Encendido" : "Apagado"}
                </button>
              </Form>
            </div>
          ))}
        </section>

        <section className="space-y-3">
          <h2 className="text-sm font-semibold text-zinc-700 uppercase tracking-wide">Transmisores de /en-vivo</h2>
          {transmitters.map((t) => (
            <Form key={t.id} method="post" className="rounded-xl border border-zinc-200 bg-white p-4 shadow-sm space-y-3">
              <input type="hidden" name="intent" value="transmitter" />
              <input type="hidden" name="id" value={t.id} />
              <div className="flex items-center justify-between gap-3">
                <input name="name" defaultValue={t.name} className={`${input} font-medium max-w-xs`} />
                <span className={`text-xs rounded-full px-2 py-0.5 ${t.state === null ? "bg-zinc-100 text-zinc-500" : t.state.recording ? "bg-red-50 text-red-700" : "bg-emerald-50 text-emerald-700"}`}>
                  {t.state === null ? "sin respuesta" : t.state.recording ? `grabando ${t.state.room ?? ""}` : "libre"}
                </span>
              </div>
              <input name="url" defaultValue={t.url} className={input} />
              <div className="grid grid-cols-2 gap-3">
                <input name="token" type="password" autoComplete="off" placeholder="Rotar ADMIN_TOKEN (vacío = igual)" className={input} />
                <input name="secret" type="password" autoComplete="off" placeholder="Rotar EVENT_TICKET_SECRET (vacío = igual)" className={input} />
              </div>
              <div className="flex items-center gap-5 text-sm text-zinc-700">
                <label className="flex items-center gap-2"><input type="checkbox" name="enabled" defaultChecked={t.enabled} /> Encendido</label>
                <label className="flex items-center gap-2"><input type="checkbox" name="trialOnly" defaultChecked={t.trialOnly} /> Sólo pruebas gratis</label>
                <button disabled={busy} className="ml-auto rounded-lg bg-zinc-900 text-white px-4 py-1.5 text-sm font-medium">Guardar</button>
              </div>
            </Form>
          ))}

          <Form method="post" className="rounded-xl border border-dashed border-zinc-300 bg-white p-4 space-y-3">
            <input type="hidden" name="intent" value="transmitter" />
            <p className="font-medium text-zinc-900">Agregar transmisor</p>
            <div className="grid grid-cols-2 gap-3">
              <input name="name" placeholder="Transmisor 4" className={input} required />
              <input name="url" placeholder="https://sb-…-8088.sandboxes.easybits.cloud" className={input} required />
              <input name="token" type="password" autoComplete="off" placeholder="ADMIN_TOKEN de la caja" className={input} required />
              <input name="secret" type="password" autoComplete="off" placeholder="EVENT_TICKET_SECRET de la caja" className={input} required />
            </div>
            <div className="flex items-center gap-5 text-sm text-zinc-700">
              <label className="flex items-center gap-2"><input type="checkbox" name="enabled" defaultChecked /> Encendido</label>
              <label className="flex items-center gap-2"><input type="checkbox" name="trialOnly" /> Sólo pruebas gratis</label>
              <button disabled={busy} className="ml-auto rounded-lg bg-zinc-900 text-white px-4 py-1.5 text-sm font-medium">Agregar</button>
            </div>
          </Form>
        </section>
      </div>
    </main>
  );
}

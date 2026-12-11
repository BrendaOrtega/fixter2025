// Solicitudes al Hackatón de videos con IA: quién aplicó, su «por qué» y aceptar/rechazar.
// Aceptar da el pase a la llamada del club ese día y manda «quedaste» (una sola vez).
import { data, useFetcher } from "react-router";
import type { Route } from "./+types/hackaton";
import { getAdminOrRedirect } from "~/.server/dbGetters";
import { AdminNav } from "~/components/admin/AdminNav";
import {
  decideHackatonApplication,
  listHackatonApplications,
} from "~/.server/services/hackaton-videos.server";
import { HACKATON_VIDEOS_TITLE } from "~/constants/hackaton-videos";

export const loader = async ({ request }: Route.LoaderArgs) => {
  await getAdminOrRedirect(request);
  return { apps: await listHackatonApplications() };
};

export const action = async ({ request }: Route.ActionArgs) => {
  await getAdminOrRedirect(request);
  const form = await request.formData();
  const email = String(form.get("email") ?? "").trim().toLowerCase();
  const status = form.get("status");
  if (!email || (status !== "accepted" && status !== "rejected")) return data({ ok: false }, { status: 400 });
  const ip = request.headers.get("x-forwarded-for")?.split(",")[0]?.trim() || "admin";
  return { ok: await decideHackatonApplication(email, status, ip) };
};

const STATUS_LABEL = { pending: "Pendiente", accepted: "Aceptado", rejected: "Rechazado" } as const;
const STATUS_CLASS = {
  pending: "bg-gray-700 text-gray-200",
  accepted: "bg-[#8DCF6E]/20 text-[#8DCF6E]",
  rejected: "bg-red-500/15 text-red-300",
} as const;

function Row({ app }: { app: Awaited<ReturnType<typeof listHackatonApplications>>[number] }) {
  const fetcher = useFetcher();
  // Optimista: se marca al instante.
  const status = (fetcher.formData?.get("status") as keyof typeof STATUS_LABEL | null) ?? app.status;
  const when = app.at
    ? new Date(app.at).toLocaleString("es-MX", { timeZone: "America/Mexico_City", dateStyle: "short", timeStyle: "short" })
    : "";
  return (
    <li className="rounded-xl border border-gray-800 bg-gray-950 p-4">
      <div className="flex flex-wrap items-center gap-3">
        <span className="font-semibold text-white">{app.name || "Sin nombre"}</span>
        <span className="font-mono text-sm text-[#85DDCB]">{app.email}</span>
        <span className="text-xs text-gray-500">{when}</span>
        <span className={`ml-auto rounded-full px-2.5 py-0.5 text-xs font-semibold ${STATUS_CLASS[status]}`}>
          {STATUS_LABEL[status]}
        </span>
      </div>
      <p className="mt-2 whitespace-pre-wrap text-sm text-gray-300">{app.reason || "— (aplicó antes de que existiera la pregunta)"}</p>
      <fetcher.Form method="post" className="mt-3 flex gap-2">
        <input type="hidden" name="email" value={app.email} />
        <button
          name="status"
          value="accepted"
          disabled={status === "accepted"}
          className="rounded-lg bg-[#85DDCB] px-4 py-1.5 text-sm font-bold text-[#0E1317] disabled:opacity-40"
        >
          Aceptar
        </button>
        <button
          name="status"
          value="rejected"
          disabled={status === "rejected"}
          className="rounded-lg border border-gray-700 px-4 py-1.5 text-sm text-gray-300 disabled:opacity-40"
        >
          Rechazar
        </button>
      </fetcher.Form>
    </li>
  );
}

export default function AdminHackaton({ loaderData }: Route.ComponentProps) {
  const { apps } = loaderData;
  const count = (s: string) => apps.filter((a) => a.status === s).length;
  return (
    <div className="min-h-screen bg-gray-900 ml-48">
      <AdminNav />
      <main className="mx-auto max-w-3xl px-6 py-8">
        <h1 className="text-2xl font-bold text-white">{HACKATON_VIDEOS_TITLE}</h1>
        <p className="mt-1 text-sm text-gray-400">
          {apps.length} solicitudes · {count("pending")} pendientes · {count("accepted")} aceptadas ·{" "}
          {count("rejected")} rechazadas. Aceptar manda «quedaste» y da el pase a la llamada.
        </p>
        <ul className="mt-6 flex flex-col gap-3">
          {apps.map((a) => (
            <Row key={a.email} app={a} />
          ))}
          {apps.length === 0 && <li className="text-gray-500">Todavía no hay solicitudes.</li>}
        </ul>
      </main>
    </div>
  );
}

// `/en-vivo/v/:id/:key`: liga pública de una grabación de un espacio de `/en-vivo`. Quien la tiene la ve
// sin cuenta, con el reproductor del panel (miniaturas en la barra y subtítulos). Ver `sharedRecording`.
import { data, useLoaderData, type LoaderFunctionArgs } from "react-router";
import { ClubVideo } from "~/components/community/ClubVideo";
import { sharedRecording, type SharedPage } from "~/.server/services/club-recording.server";

export const meta = ({ data: d }: { data?: { title: string; space: string } }) => [
  { title: d ? `${d.title} · ${d.space}` : "Grabación | FixterGeek" },
  { name: "robots", content: "noindex" },
];

export const loader = async ({ request, params }: LoaderFunctionArgs) => {
  const r = await sharedRecording(request, String(params.id), params.key);
  if (!r) throw data("Grabación no encontrada", { status: 404 });
  if ("response" in r) return r.response;
  return r.page;
};

export default function SharedRecording() {
  // El loader sólo regresa Response en `?json` / `?storyboard`, que no pintan la página.
  const r = useLoaderData() as SharedPage;
  const date = new Date(r.date).toLocaleDateString("es-MX", { day: "numeric", month: "long", year: "numeric", timeZone: "America/Mexico_City" });
  return (
    <main className="min-h-screen bg-background px-5 pb-16 pt-28 text-[#D9E0DE]">
      <div className="mx-auto w-full max-w-[960px]">
        <p className="text-sm text-[#7C8A8E]">{r.space}</p>
        <h1 className="mt-1 text-2xl font-bold tracking-tight text-[#F2F5F4] sm:text-3xl">{r.title}</h1>
        <p className="mt-1 text-sm text-[#7C8A8E]">
          {date}
          {r.minutes ? ` · ${r.minutes} min` : ""}
        </p>
        <div className="mt-6 overflow-hidden rounded-2xl border border-[#232D33]">
          <ClubVideo srcUrl={r.src} poster={r.poster} />
        </div>
        <p className="mt-6 text-sm text-[#7C8A8E]">
          Transmitido con{" "}
          <a href="/en-vivo" target="_blank" rel="noopener" className="font-semibold text-brand-500 underline underline-offset-2">
            FixterGeek En vivo
          </a>
          .
        </p>
      </div>
    </main>
  );
}

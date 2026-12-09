// `/en-vivo/embed/:id/:key`: la grabación de la liga pública, sola, para insertarla con un <iframe> en otro
// sitio (como el «Insertar» de YouTube). La navbar se esconde en `Layout.tsx`. Ver `sharedRecording`.
import { data, useLoaderData, type HeadersFunction, type LoaderFunctionArgs } from "react-router";
import { ClubVideo } from "~/components/community/ClubVideo";
import { sharedRecording, type SharedPage } from "~/.server/services/club-recording.server";

export const meta = ({ data: d }: { data?: { title: string } }) => [
  { title: d ? d.title : "Grabación | FixterGeek" },
  { name: "robots", content: "noindex" },
];

// Cualquier sitio puede meterlo en un iframe.
export const headers: HeadersFunction = () => ({ "Content-Security-Policy": "frame-ancestors *" });

export const loader = async ({ request, params }: LoaderFunctionArgs) => {
  const r = await sharedRecording(request, String(params.id), params.key);
  if (!r) throw data("Grabación no encontrada", { status: 404 });
  if ("response" in r) return r.response;
  return r.page;
};

export default function EmbeddedRecording() {
  // El loader sólo regresa Response en `?json` / `?storyboard`, que no pintan la página.
  const r = useLoaderData() as SharedPage;
  return (
    <main className="grid min-h-screen place-items-center bg-black">
      <div className="w-full">
        <ClubVideo srcUrl={r.src} poster={r.poster} />
      </div>
    </main>
  );
}

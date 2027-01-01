// `/geekstudio/cuenta?key=`: abre el portal de Stripe (cancelar, cambiar tarjeta). Sin clave válida, la pide.
import { data, redirect, useLoaderData, type LoaderFunctionArgs } from "react-router";
import { GeekStudioPanel, KeyForm } from "~/components/geekstudio/GeekStudioBlocks";
import { createGeekStudioPortal, findGeekStudioLicense } from "~/.server/services/geekstudio.server";

export const meta = () => [
  { title: "Administrar mi plan de Geek Studio | FixterGeek" },
  { name: "robots", content: "noindex" },
  { name: "referrer", content: "no-referrer" },
];

export const loader = async ({ request }: LoaderFunctionArgs) => {
  const key = new URL(request.url).searchParams.get("key");
  const license = await findGeekStudioLicense(key);
  if (!license) return data({ tried: !!key, down: false }, { status: key ? 404 : 200 });
  const url = await createGeekStudioPortal(license).catch((e) => {
    console.error("[geekstudio] portal:", e instanceof Error ? e.message : e);
    return null;
  });
  if (!url) return data({ tried: false, down: true }, { status: 502 });
  throw redirect(url);
};

export default function GeekStudioAccount() {
  const { tried, down } = useLoaderData<typeof loader>();
  return (
    <GeekStudioPanel title="Administrar mi plan de Geek Studio">
      {down ? (
        <p>No pudimos abrir tu plan. Vuelve a cargar esta página en un minuto o escríbenos a brenda@fixter.org y lo cancelamos por ti.</p>
      ) : (
        <KeyForm action="/geekstudio/cuenta" tried={tried} />
      )}
    </GeekStudioPanel>
  );
}

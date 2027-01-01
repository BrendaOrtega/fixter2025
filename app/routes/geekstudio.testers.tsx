// `/geekstudio/testers`: descarga con código. Es el mismo instalador que se vende; el código también activa la app.
import { data, Form, redirect, useActionData, type ActionFunctionArgs } from "react-router";
import { CodeInput } from "~/components/geekstudio/CodeInput";
import { geekStudioCta, geekStudioLink, GeekStudioPanel } from "~/components/geekstudio/GeekStudioBlocks";
import { isTesterCode } from "~/.server/services/geekstudio-testers.server";
import { getReadURL } from "~/.server/tigrs";
import { GEEKSTUDIO_VERSION, saleInstallerKey } from "~/lib/geekstudio";

export const meta = () => [
  { title: "Geek Studio para testers | FixterGeek" },
  { name: "robots", content: "noindex" },
];

export const action = async ({ request }: ActionFunctionArgs) => {
  const form = await request.formData();
  const typed = form.getAll("code").map(String);
  if (!(await isTesterCode(typed.join("")))) {
    return data({ error: "Ese código no es válido. Revisa cómo lo escribiste.", typed }, { status: 403 });
  }
  const url = await getReadURL(saleInstallerKey(GEEKSTUDIO_VERSION), 10 * 60).catch((e) => {
    console.error("[geekstudio] testers:", e instanceof Error ? e.message : e);
    return null;
  });
  if (!url) return data({ error: "No pudimos preparar la descarga. Intenta de nuevo en un minuto.", typed }, { status: 502 });
  throw redirect(url);
};

const steps = [
  "Abre el archivo descargado y arrastra Geek Studio a tu carpeta Aplicaciones. Si ya la tenías, elige «Reemplazar».",
  "Abre Geek Studio y confirma que quieres abrir una app descargada de internet.",
  "Escribe ahí el mismo código, con sus guiones, y da clic en «Activar».",
  "Dale permiso para grabar la pantalla cuando te lo pida y vuelve a abrirlo.",
];

export default function GeekStudioTesters() {
  const result = useActionData<typeof action>();
  const error = result?.error;
  return (
    <GeekStudioPanel title="Descarga Geek Studio para testers">
      <p>Escribe el código que te dimos y se descarga la app. Es la misma descarga para Mac con chip Apple o Intel, con macOS 15 (Sequoia) o posterior. Pasar tu voz a texto necesita un chip Apple.</p>
      <Form method="post" reloadDocument className="flex flex-col gap-4">
        <CodeInput initial={result?.typed} errorId={error ? "code-error" : undefined} />
        {error && (
          <p id="code-error" role="alert" className="text-sm font-semibold text-[#FFB4A8]">
            {error}
          </p>
        )}
        <button className={geekStudioCta}>Descargar para Mac</button>
      </Form>
      <p>
        ¿No tienes código?{" "}
        <a className={geekStudioLink} href="mailto:brenda@fixter.org?subject=Quiero%20probar%20la%20beta%20de%20Geek%20Studio">
          Pídelo por correo a brenda@fixter.org
        </a>
        .
      </p>
      <h2 className="pt-4 text-xl font-semibold text-[#F2F5F4]">Cómo instalarla</h2>
      <ol className="list-decimal space-y-2 pl-5">
        {steps.map((s) => (
          <li key={s}>{s}</li>
        ))}
      </ol>
      <p>
        ¿Algo falló o te gustó? Cuéntanos en{" "}
        <a className={geekStudioLink} href="mailto:brenda@fixter.org?subject=Prueba%20de%20Geek%20Studio">
          brenda@fixter.org
        </a>
        .
      </p>
    </GeekStudioPanel>
  );
}

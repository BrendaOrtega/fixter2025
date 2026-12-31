// `/geekstudio/testers`: descarga con código mientras Geek Studio no está a la venta.
import { data, Form, redirect, useActionData, type ActionFunctionArgs } from "react-router";
import { geekStudioCta, geekStudioLink, GeekStudioPanel } from "~/components/geekstudio/GeekStudioBlocks";
import { isTesterCode, testerInstallerUrl } from "~/.server/services/geekstudio-testers.server";

export const meta = () => [
  { title: "Geek Studio para testers | FixterGeek" },
  { name: "robots", content: "noindex" },
];

export const action = async ({ request }: ActionFunctionArgs) => {
  const form = await request.formData();
  if (!(await isTesterCode(form.get("code")))) {
    return data({ error: "Ese código no es válido. Cópialo completo, con sus guiones." }, { status: 403 });
  }
  const url = await testerInstallerUrl().catch((e) => {
    console.error("[geekstudio] testers:", e instanceof Error ? e.message : e);
    return null;
  });
  if (!url) return data({ error: "No pudimos preparar la descarga. Intenta de nuevo en un minuto." }, { status: 502 });
  throw redirect(url);
};

const steps = [
  "Abre el archivo descargado y arrastra Geek Studio a tu carpeta Aplicaciones.",
  "Abre Geek Studio y confirma que quieres abrir una app descargada de internet.",
  "Dale permiso para grabar la pantalla cuando te lo pida y vuelve a abrirlo.",
];

export default function GeekStudioTesters() {
  const error = useActionData<typeof action>()?.error;
  return (
    <GeekStudioPanel title="Descarga Geek Studio para testers">
      <p>Escribe el código que te dimos y se descarga la app. Necesitas una Mac con chip Apple (M1 o posterior) y macOS 15 o posterior.</p>
      <Form method="post" reloadDocument className="flex flex-col gap-3">
        <label htmlFor="code" className="text-sm font-semibold text-[#F2F5F4]">
          Tu código
        </label>
        <input
          id="code"
          name="code"
          required
          autoComplete="off"
          autoCapitalize="characters"
          spellCheck={false}
          placeholder="TEST-XXXX-XXXX"
          aria-invalid={!!error}
          aria-describedby={error ? "code-error" : undefined}
          className="h-12 rounded-xl border border-[#2C3944] bg-[#141B20] px-4 text-[#F2F5F4] placeholder:text-[#7C8A8E] focus:border-brand-500 focus:ring-brand-500"
        />
        {error && (
          <p id="code-error" role="alert" className="text-sm font-semibold text-[#FFB4A8]">
            {error}
          </p>
        )}
        <button className={geekStudioCta}>Descargar para Mac</button>
      </Form>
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

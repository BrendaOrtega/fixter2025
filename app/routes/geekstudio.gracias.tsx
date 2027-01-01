// `/geekstudio/gracias?session_id=`: regreso de Stripe. Si el webhook no ha llegado, la licencia se crea aquí.
import { data, useLoaderData, type LoaderFunctionArgs } from "react-router";
import { useState } from "react";
import { geekStudioCta, geekStudioCtaQuiet, geekStudioLink, GeekStudioPanel } from "~/components/geekstudio/GeekStudioBlocks";
import { GEEKSTUDIO_DOWNLOAD_URL, geekStudioLicenseFromSession } from "~/.server/services/geekstudio.server";

export const meta = () => [
  { title: "Tu clave de Geek Studio | FixterGeek" },
  { name: "robots", content: "noindex" },
  { name: "referrer", content: "no-referrer" },
];

export const loader = async ({ request }: LoaderFunctionArgs) => {
  const license = await geekStudioLicenseFromSession(new URL(request.url).searchParams.get("session_id"));
  return data(license ? { key: license.key, email: license.email, download: GEEKSTUDIO_DOWNLOAD_URL } : null, {
    status: license ? 200 : 404,
    headers: { "cache-control": "no-store" },
  });
};

export default function GeekStudioThanks() {
  const license = useLoaderData<typeof loader>();
  const [copied, setCopied] = useState(false);
  if (!license) {
    return (
      <GeekStudioPanel title="Todavía no vemos tu pago">
        <p>
          Si acabas de pagar, <a href="" className={geekStudioLink}>vuelve a cargar esta página</a> en un minuto. Tu clave también te llega por correo.
        </p>
        <p>
          Si ya pasaron 10 minutos, escríbenos a{" "}
          <a className={geekStudioLink} href="mailto:brenda@fixter.org?subject=Mi%20compra%20de%20Geek%20Studio">
            brenda@fixter.org
          </a>
          .
        </p>
      </GeekStudioPanel>
    );
  }
  const copy = () => navigator.clipboard.writeText(license.key).then(() => setCopied(true), () => {});
  return (
    <GeekStudioPanel title="Gracias por comprar Geek Studio">
      <p>Ésta es tu clave. También la mandamos a {license.email}.</p>
      <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-brand-500/50 bg-[#17302C] p-5">
        <code className="font-sans text-lg font-bold tabular-nums text-[#F2F5F4] [overflow-wrap:anywhere] sm:text-xl">{license.key}</code>
        <button type="button" onClick={copy} className={geekStudioLink}>
          {copied ? "Clave copiada" : "Copiar clave"}
        </button>
      </div>
      <ol className="list-decimal space-y-2 pl-6 marker:font-semibold marker:text-brand-500">
        <li>Descarga Geek Studio y arrástralo a tu carpeta Aplicaciones.</li>
        <li>Abre Geek Studio una vez.</li>
        <li>Regresa aquí y da clic en «Activar», o pega tu clave en la app.</li>
      </ol>
      <div className="flex flex-col gap-3 sm:flex-row">
        {license.download && (
          <a href={license.download} className={geekStudioCta}>
            Descargar Geek Studio
          </a>
        )}
        <a href={`geekstudio://activate?key=${license.key}`} className={geekStudioCtaQuiet}>
          Activar
        </a>
      </div>
      {!license.download && <p>La descarga todavía no está lista. Escríbenos a brenda@fixter.org y te la mandamos.</p>}
      <p className="text-base text-[#B7B9BA]">
        Para cancelar o cambiar tu tarjeta entra a{" "}
        <a href={`/geekstudio/cuenta?key=${license.key}`} className={geekStudioLink}>
          Administrar mi plan
        </a>
        .
      </p>
    </GeekStudioPanel>
  );
}

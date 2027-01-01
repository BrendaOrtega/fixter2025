// `/geekstudio/oferta?key=`: confirmar el paso a 12 meses por $900. El GET sólo muestra; el POST cobra.
import { data, Form, useActionData, useLoaderData, useNavigation, type ActionFunctionArgs, type LoaderFunctionArgs } from "react-router";
import { geekStudioCta, geekStudioLink, GeekStudioPanel, KeyForm } from "~/components/geekstudio/GeekStudioBlocks";
import { acceptAnnualOffer, findGeekStudioLicense } from "~/.server/services/geekstudio.server";
import { addMonths, GEEKSTUDIO_OFFER, GEEKSTUDIO_PRICE, longDate, mxn, openOffer } from "~/lib/geekstudio";

export const meta = () => [
  { title: "12 meses de Geek Studio | FixterGeek" },
  { name: "robots", content: "noindex" },
  { name: "referrer", content: "no-referrer" },
];

const keyOf = (request: Request) => new URL(request.url).searchParams.get("key");

export const loader = async ({ request }: LoaderFunctionArgs) => {
  const key = keyOf(request);
  const license = await findGeekStudioLicense(key);
  if (!license) return data({ view: "no-key" as const, tried: !!key }, { status: key ? 404 : 200 });
  const now = new Date();
  if (license.plan === "year") return data({ view: "annual" as const, key: license.key, until: longDate(license.periodEnd) });
  const offer = openOffer(license, now);
  if (!offer) return data({ view: "closed" as const, key: license.key });
  return data({ view: "offer" as const, key: license.key, renewsOn: longDate(addMonths(now, 12)), endsAt: longDate(offer.endsAt) });
};

export const action = async ({ request }: ActionFunctionArgs) => {
  const license = await findGeekStudioLicense(keyOf(request));
  if (!license) return data({ ok: false as const, error: "No encontramos esa clave. No se cobró nada." }, { status: 404 });
  if ((await request.formData()).get("accept") !== "on") {
    return data({ ok: false as const, error: "Marca la casilla que autoriza el cobro para continuar." }, { status: 400 });
  }
  try {
    const result = await acceptAnnualOffer(license);
    return result.ok ? data({ ok: true as const, until: longDate(result.until) }) : data(result, { status: 409 });
  } catch (e) {
    console.error("[geekstudio] oferta:", e instanceof Error ? e.message : e);
    return data({ ok: false as const, error: "No pudimos preparar el cobro. No se cobró nada. Intenta de nuevo en un minuto." }, { status: 502 });
  }
};

export default function GeekStudioOffer() {
  const page = useLoaderData<typeof loader>();
  const result = useActionData<typeof action>();
  const busy = useNavigation().state !== "idle";

  if (page.view === "no-key") {
    return (
      <GeekStudioPanel title="12 meses de Geek Studio">
        <KeyForm action="/geekstudio/oferta" tried={page.tried} />
      </GeekStudioPanel>
    );
  }
  const account = (
    <a href={`/geekstudio/cuenta?key=${page.key}`} className={geekStudioLink}>
      Administrar mi plan
    </a>
  );
  const until = result?.ok ? result.until : page.view === "annual" ? page.until : null;
  if (until) {
    return (
      <GeekStudioPanel title="Ya tienes 12 meses de Geek Studio">
        <p>
          Tu plan anual está activo hasta el {until}. Ese día se renueva por {mxn(GEEKSTUDIO_PRICE.year)} y te avisamos 7 días antes.
        </p>
        <p>{account}</p>
      </GeekStudioPanel>
    );
  }
  const error = result && !result.ok ? result.error : null;
  if (page.view !== "offer") {
    return (
      <GeekStudioPanel title="La oferta de 12 meses está cerrada">
        {error && <p role="alert">{error}</p>}
        <p>Aparece en tu primer mes y luego cada 6 meses, para planes mensuales activos.</p>
        <p>{account}</p>
      </GeekStudioPanel>
    );
  }
  return (
    <GeekStudioPanel title={`Paga ${mxn(GEEKSTUDIO_OFFER)} y tienes 12 meses completos`}>
      <p>Revisa lo que se va a cobrar a la tarjeta de tu plan mensual. La oferta termina el {page.endsAt}.</p>
      <dl className="divide-y divide-[#232D33] rounded-2xl border border-[#232D33] bg-[#141B20] px-5">
        {[
          ["Se cobra hoy", mxn(GEEKSTUDIO_OFFER)],
          ["Fecha de renovación", page.renewsOn],
          ["Se renueva solo cada año por", mxn(GEEKSTUDIO_PRICE.year)],
        ].map(([k, v]) => (
          <div key={k} className="flex justify-between gap-4 py-3.5 text-base">
            <dt className="text-[#B7B9BA]">{k}</dt>
            <dd className="shrink-0 text-right font-semibold text-[#F2F5F4]">{v}</dd>
          </div>
        ))}
      </dl>
      <p className="text-base text-[#B7B9BA]">
        Los 12 meses empiezan hoy y reemplazan tu plan mensual: ya no se cobran los {mxn(GEEKSTUDIO_PRICE.month)}. Te avisamos por correo 7
        días antes de renovar y puedes cancelar cuando quieras. Lo pagado no se devuelve.
      </p>
      <Form method="post" className="space-y-5">
        <label className="flex cursor-pointer gap-3 text-base">
          <input type="checkbox" name="accept" required className="mt-1.5 h-4 w-4 shrink-0 rounded border-[#7C8A8E] bg-transparent text-[#37AB93] focus:ring-2 focus:ring-brand-500 focus:ring-offset-0" />
          <span>
            Autorizo el cobro de {mxn(GEEKSTUDIO_OFFER)} hoy y de {mxn(GEEKSTUDIO_PRICE.year)} cada año a mi tarjeta, hasta que cancele.
          </span>
        </label>
        {error && (
          <p role="alert" className="rounded-xl bg-[#3A1F1E] px-4 py-3 text-base text-[#F4C7C4]">
            {error}
          </p>
        )}
        <button className={`${geekStudioCta} w-full`} disabled={busy}>
          {busy ? "Cobrando…" : `Pagar ${mxn(GEEKSTUDIO_OFFER)}`}
        </button>
      </Form>
      <p className="text-base">Si prefieres seguir pagando por mes, no hagas nada. {account}</p>
    </GeekStudioPanel>
  );
}

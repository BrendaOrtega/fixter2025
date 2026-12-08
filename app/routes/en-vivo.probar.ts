// `/en-vivo/probar`: abre la prueba gratis (sala propia y 10 minutos al aire en YouTube, en oculto)
// y manda al panel. Una por cuenta; quien ya tiene un espacio de En vivo llega a su panel de siempre.
import { redirect, type LoaderFunctionArgs } from "react-router";
import { getUserOrNull } from "~/.server/dbGetters";
import { startLiveTrial } from "~/.server/services/live-plan.server";

export const loader = async ({ request }: LoaderFunctionArgs) => {
  const user = await getUserOrNull(request);
  if (!user) throw redirect("/login?next=/en-vivo/probar");
  const made = await startLiveTrial(user.id);
  throw redirect(made === "created" ? "/en-vivo/empezar?prueba=1" : "/en-vivo/empezar");
};

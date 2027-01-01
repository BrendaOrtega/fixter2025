// `/geekstudio/descargar`: el instalador que se vende (`GEEKSTUDIO_VERSION`). Es público porque sin clave no graba; sale por una liga que vence.
import { redirect } from "react-router";
import { geekStudioOnSale } from "~/.server/services/geekstudio.server";
import { getReadURL } from "~/.server/tigrs";
import { GEEKSTUDIO_VERSION, saleInstallerKey } from "~/lib/geekstudio";

const headers = { "cache-control": "no-store" };

export const loader = async () => {
  if (!(await geekStudioOnSale())) throw redirect("/geekstudio", { headers });
  throw redirect(await getReadURL(saleInstallerKey(GEEKSTUDIO_VERSION), 10 * 60), { headers });
};

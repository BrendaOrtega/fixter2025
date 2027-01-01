// `/geekstudio/descargar`: el instalador que se vende. Es público porque sin clave no graba; sale por una liga que vence.
// Apunta aquí `GEEKSTUDIO_DOWNLOAD_URL`. La versión es `GEEKSTUDIO_LATEST_VERSION`, la misma que se le avisa a la app.
import { redirect } from "react-router";
import { getReadURL } from "~/.server/tigrs";
import { saleInstallerKey } from "~/lib/geekstudio";

export const loader = async () => {
  const key = saleInstallerKey(process.env.GEEKSTUDIO_LATEST_VERSION);
  if (!key) throw redirect("/geekstudio");
  throw redirect(await getReadURL(key, 10 * 60), { headers: { "cache-control": "no-store" } });
};

// Descarga de Geek Studio para testers, con código. El instalador vive en el almacén privado y sale por una liga que vence.
import { scrypt, timingSafeEqual } from "node:crypto";
import { promisify } from "node:util";
import { getReadURL } from "~/.server/tigrs";

const INSTALLER = "geekstudio/testers/oficial/GeekStudio-0.8.2.dmg";
// El repo es público: aquí sólo va la huella (sal:scrypt). Para cambiar o retirar el código se cambia esta línea.
const CODE_HASH = "f906b0e97a34e472e9f2743feb94ce94:992e33498a81164401e78a9d240226943dcbcf606ba3157b7ece0fa9d300a909";

/** No distingue mayúsculas, espacios ni guiones. */
export async function isTesterCode(text: unknown, stored = CODE_HASH): Promise<boolean> {
  if (typeof text !== "string") return false;
  const code = text.toLowerCase().replace(/[\s-]/g, "");
  if (!/^[a-z0-9]{4,40}$/.test(code)) return false;
  const [salt, hash] = stored.split(":");
  return timingSafeEqual((await promisify(scrypt)(code, salt, 32)) as Buffer, Buffer.from(hash, "hex"));
}

export const testerInstallerUrl = () => getReadURL(INSTALLER, 10 * 60);

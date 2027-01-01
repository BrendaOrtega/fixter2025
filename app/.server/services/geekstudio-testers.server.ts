// Descarga de Geek Studio para testers, con código. El instalador vive en el almacén privado y sale por una liga que vence.
import { scrypt, timingSafeEqual } from "node:crypto";
import { promisify } from "node:util";
import { getReadURL } from "~/.server/tigrs";

const INSTALLER = "geekstudio/testers/oficial/GeekStudio-0.8.2.dmg";
// El repo es público: aquí sólo va la huella (sal:scrypt). Para cambiar o retirar el código se cambia esta línea.
const CODE_HASH = "a5720a6f561df25671c6c33e9a1058b7:37abc44658b0efe1b3f16c50d309b1c2f82f2fc16fdd4a9a73f3448756135a9f";

/** No distingue mayúsculas, espacios ni guiones. */
export async function isTesterCode(text: unknown, stored = CODE_HASH): Promise<boolean> {
  if (typeof text !== "string") return false;
  const code = text.toLowerCase().replace(/[\s-]/g, "");
  if (!/^[a-z0-9]{4,40}$/.test(code)) return false;
  const [salt, hash] = stored.split(":");
  return timingSafeEqual((await promisify(scrypt)(code, salt, 32)) as Buffer, Buffer.from(hash, "hex"));
}

export const testerInstallerUrl = () => getReadURL(INSTALLER, 10 * 60);

// Descarga de Geek Studio para testers, con código. El instalador vive en el almacén privado y sale por una liga que vence.
import { scrypt, timingSafeEqual } from "node:crypto";
import { promisify } from "node:util";
import { getReadURL } from "~/.server/tigrs";

const INSTALLER = "geekstudio/testers/oficial/GeekStudio-0.7.0.dmg";
// El repo es público: aquí sólo va la huella (sal:scrypt). Para cambiar o retirar el código se cambia esta línea.
const CODE_HASH = "9a03b2d0e65b63b2ba3156c1e409d78f:df7649bd0e2cff4cca18c659566d11dae0c9d3f7a850d0e160244c26e245d802";

/** No distingue mayúsculas, espacios ni guiones. */
export async function isTesterCode(text: unknown, stored = CODE_HASH): Promise<boolean> {
  if (typeof text !== "string") return false;
  const code = text.toLowerCase().replace(/[\s-]/g, "");
  if (!/^[a-z0-9]{4,40}$/.test(code)) return false;
  const [salt, hash] = stored.split(":");
  return timingSafeEqual((await promisify(scrypt)(code, salt, 32)) as Buffer, Buffer.from(hash, "hex"));
}

export const testerInstallerUrl = () => getReadURL(INSTALLER, 10 * 60);

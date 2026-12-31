// Descarga de Geek Studio para testers, con código. El instalador vive en el almacén privado y sale por una liga que vence.
import { scrypt, timingSafeEqual } from "node:crypto";
import { promisify } from "node:util";
import { getReadURL } from "~/.server/tigrs";

const INSTALLER = "geekstudio/testers/oficial/GeekStudio-0.7.0.dmg";
// El repo es público: aquí sólo va la huella (sal:scrypt). Para cambiar o retirar el código se cambia esta línea.
const CODE_HASH = "f881ebe3beb432f29cc255f39572f6fc:d65fc9acab2b43bd84a5d921c3bd4a88a751c9d0349f425a1c31c41f7ba62054";

/** Acepta el código en minúsculas o con espacios alrededor. */
export async function isTesterCode(text: unknown, stored = CODE_HASH): Promise<boolean> {
  if (typeof text !== "string") return false;
  const code = text.trim().toUpperCase();
  if (!/^TEST-[0-9A-Z]{4}-[0-9A-Z]{4}$/.test(code)) return false;
  const [salt, hash] = stored.split(":");
  return timingSafeEqual((await promisify(scrypt)(code, salt, 32)) as Buffer, Buffer.from(hash, "hex"));
}

export const testerInstallerUrl = () => getReadURL(INSTALLER, 10 * 60);

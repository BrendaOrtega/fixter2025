// Código de testers de Geek Studio: abre la descarga en `/geekstudio/testers` y activa la app como si fuera una clave.
import { scrypt, timingSafeEqual } from "node:crypto";
import { promisify } from "node:util";

// El repo es público: aquí sólo va la huella (sal:scrypt). Para cambiar o retirar el código se cambia esta línea;
// las apps activadas con el código retirado dejan de grabar la siguiente vez que preguntan.
const CODE_HASH = "86fde6b13ce2bd0a895c88d4a3c74546:b07ba329b77c12820da06e09de71b26317ba466b9d7bf10e67a4575995aa94dd";

/** No distingue mayúsculas, espacios ni guiones. */
export async function isTesterCode(text: unknown, stored = CODE_HASH): Promise<boolean> {
  if (typeof text !== "string") return false;
  const code = text.toLowerCase().replace(/[\s-]/g, "");
  if (!/^[a-z0-9]{4,40}$/.test(code)) return false;
  const [salt, hash] = stored.split(":");
  return timingSafeEqual((await promisify(scrypt)(code, salt, 32)) as Buffer, Buffer.from(hash, "hex"));
}

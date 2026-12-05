// `?lang=en` en la URL fija el idioma de las pantallas de transmisión y lo recuerda una cookie, para
// que siga en inglés al cambiar de pestaña, volver de Meta o entrar a la llamada. `?lang=es` lo regresa.
import { createCookie } from "react-router";
import { pickLang, type Lang } from "~/lib/lang";

const langCookie = createCookie("fx_lang", { path: "/", sameSite: "lax", httpOnly: true, maxAge: 60 * 60 * 24 * 365 });

/** El idioma de la petición y, si vino en la URL, el `Set-Cookie` para recordarlo. */
export async function resolveLang(request: Request): Promise<{ lang: Lang; headers: HeadersInit }> {
  const asked = new URL(request.url).searchParams.get("lang");
  if (asked === "en" || asked === "es") return { lang: asked, headers: { "Set-Cookie": await langCookie.serialize(asked) } };
  const saved = await langCookie.parse(request.headers.get("Cookie")).catch(() => null);
  return { lang: pickLang(saved), headers: {} };
}

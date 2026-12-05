import { useEffect } from "react";
import { Form, Link, useSearchParams } from "react-router";
import { btnGhost, card as panel } from "~/components/community/v2/ui";
import { tr, type Lang } from "~/lib/lang";

// Pestaña «Transmisión» del panel del anfitrión: conectar el canal de YouTube y la página de
// Facebook de la comunidad. Al grabar una llamada con «En vivo» encendido, sale también a ellos.

type Live = {
  configured: boolean;
  facebookConfigured: boolean;
  /** Destinos fijos de la caja de llamadas: toda transmisión sale también por ellos. */
  fixedTargets?: string[];
  fixedTargetsKnown?: boolean;
  facebook: { account: string; pageUrl: string; lastWatchUrl: string | null; lastPreparedAt: string | null } | null;
  youtube: { account: string; channelUrl: string; privacy: "public" | "unlisted"; liveReady?: boolean | null; lastWatchUrl: string | null; lastPreparedAt: string | null } | null;
};

/** Ícono oficial de YouTube (botón rojo de reproducir), como lo pide su guía de marca para «conectar con YouTube». */
function YouTubeIcon({ className = "h-7 w-10" }: { className?: string }) {
  return (
    <svg viewBox="0 0 28 20" className={className} aria-hidden="true">
      <path fill="#FF0000" d="M27.4 3.1A3.5 3.5 0 0 0 24.9.6C22.7 0 14 0 14 0S5.3 0 3.1.6A3.5 3.5 0 0 0 .6 3.1C0 5.3 0 10 0 10s0 4.7.6 6.9a3.5 3.5 0 0 0 2.5 2.5C5.3 20 14 20 14 20s8.7 0 10.9-.6a3.5 3.5 0 0 0 2.5-2.5C28 14.7 28 10 28 10s0-4.7-.6-6.9Z" />
      <path fill="#FFFFFF" d="m11.2 14.3 7.3-4.3-7.3-4.3v8.6Z" />
    </svg>
  );
}

/** «f» de Facebook en blanco, sobre el cuadro azul de su marca. */
function FacebookIcon({ className = "h-7 w-7" }: { className?: string }) {
  return (
    <svg viewBox="0 0 24 24" className={className} aria-hidden="true">
      <path fill="#FFFFFF" d="M13.5 21v-7.5h2.6l.4-3h-3V8.6c0-.9.3-1.5 1.5-1.5h1.6V4.4c-.3 0-1.2-.1-2.3-.1-2.3 0-3.9 1.4-3.9 4v2.2H7.8v3h2.6V21h3.1Z" />
    </svg>
  );
}

// Rojo de YouTube sólo en lo que es de YouTube (ícono, botón de conectar, testigo «en vivo»).
const ytBtn = "inline-flex items-center gap-2 rounded-lg bg-[#FF0000] px-4 py-2 text-sm font-semibold text-white transition-colors hover:bg-[#CC0000]";

const fbBtn = "inline-flex items-center gap-2 rounded-lg bg-[#1877F2] px-4 py-2 text-sm font-semibold text-white transition-colors hover:bg-[#1465CC]";

const NOTICE: Record<Lang, Record<string, string>> = {
  es: {
    ok: "Listo, conectado.",
    cancelled: "No se conectó: cerraste la ventana o no diste el permiso.",
    error: "No se pudo conectar.",
  },
  en: {
    ok: "Done, connected.",
    cancelled: "Not connected: the window was closed or permission was not granted.",
    error: "Could not connect.",
  },
};

export function LiveAdmin({ slug, live, result, detail, lang = "es" }: { slug: string; live: Live; result: string | null; detail: string | null; lang?: Lang }) {
  const t = (es: string, en: string) => tr(lang, es, en);
  const yt = live.youtube;
  const fb = live.facebook;
  const connect = `/comunidad/${slug}/transmision`;
  // `?hl=en` en el panel: la pantalla de permiso de Google sale en inglés.
  const [params] = useSearchParams();
  const ytConnect = params.get("hl") === "en" || lang === "en" ? `${connect}?hl=en` : connect;

  // Confeti una sola vez al conectar; se quita `live=ok` de la URL para que no se repita al recargar
  useEffect(() => {
    if (result !== "ok") return;
    try {
      const url = new URL(window.location.href);
      if (url.searchParams.get("live") !== "ok") return;
      url.searchParams.delete("live");
      window.history.replaceState(window.history.state, "", url.pathname + url.search + url.hash);
    } catch {}
    import("@easybits.cloud/confetti").then(({ confetti }) => {
      confetti({ colors: ["#85DDCB", "#8DCF6E", "#F2F5F4"], outline: "#0E1317" });
    });
  }, [result]);
  return (
    <section className="grid gap-3">
      <div>
        <h2 className="text-[15px] font-semibold text-[#F2F5F4]">{t("Transmisión en vivo", "Live streaming")}</h2>
        <p className="mt-1 text-[13px] text-[#7C8A8E]">
          {t(
            "Conecta tus destinos y, al grabar una llamada con «En vivo» encendido, sale también a YouTube y Facebook. El evento se crea solo al empezar y se cierra al detener.",
            "Connect your destinations. When you record a club call with “Live” turned on, it is also broadcast to YouTube and Facebook. The live video is created when you start and ended when you stop."
          )}
        </p>
      </div>
      {result && NOTICE[lang][result] && (
        <p className={`rounded-lg border px-3 py-2 text-[13px] ${result === "ok" ? "border-[#2A4A44] bg-[#17302C] text-[#85DDCB]" : "border-[#4A2F2C] bg-[#2A1B1A] text-[#F08A80]"}`}>
          {NOTICE[lang][result]} {detail ?? ""}
        </p>
      )}
      <div className={`${panel} grid gap-3 border-l-4 border-l-[#FF0000] p-4 lg:p-5`}>
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex min-w-0 items-center gap-3">
            <span className="grid h-12 w-12 shrink-0 place-items-center rounded-xl bg-white">
              <YouTubeIcon />
            </span>
            <div className="min-w-0">
              <b className="block text-[15px] font-semibold text-[#F2F5F4]">YouTube Live</b>
              {yt ? (
                <a href={yt.channelUrl} target="_blank" rel="noopener" className="flex items-center gap-1.5 truncate text-[13px] text-[#D9E0DE] hover:underline">
                  <span className="h-2 w-2 shrink-0 rounded-full bg-[#FF0000]" aria-hidden="true" />
                  {t("Canal:", "Channel:")} <b className="font-semibold text-[#F2F5F4]">{yt.account}</b>
                </a>
              ) : (
                <span className="block text-[13px] text-[#7C8A8E]">
                  {live.configured ? t("Transmite tus llamadas en tu canal.", "Broadcast your calls on your channel.") : t("Falta configurar la transmisión en el servidor.", "Streaming is not configured on the server yet.")}
                </span>
              )}
            </div>
          </div>
          {live.configured && (
            <a href={ytConnect} className={yt ? btnGhost : ytBtn}>
              {!yt && <YouTubeIcon className="h-4 w-6 [&>path:first-child]:fill-white [&>path:last-child]:fill-[#FF0000]" />}
              {yt ? t("Cambiar de canal", "Change channel") : t("Conectar con YouTube", "Connect with YouTube")}
            </a>
          )}
        </div>
        <p className="text-[13px] text-[#7C8A8E]">
          {t(
            "El permiso de YouTube sólo se usa para crear en tu canal la transmisión de tus llamadas. No leemos tus videos, comentarios ni estadísticas, y «Desconectar» borra y revoca el acceso al instante.",
            "The YouTube permission is only used to create the live broadcast of your calls on your channel. We do not read your videos, comments or analytics, and “Disconnect” deletes and revokes access instantly."
          )}{" "}
          <Link to="/aviso-de-privacidad#google" className="text-[#D9E0DE] underline">
            {t("Cómo tratamos los datos de Google", "How we handle Google data")}
          </Link>
        </p>
        {yt?.liveReady === false && (
          <div className="rounded-lg border border-[#4A3F2C] bg-[#2A241A] px-3 py-2 text-[13px] text-[#E8C27A]">
            <b className="font-semibold">{t("A tu canal le falta activar el en vivo.", "Your channel has not enabled live streaming yet.")}</b>{" "}
            {t("YouTube lo pide una sola vez por canal y sólo lo puede hacer el dueño: entra a", "YouTube requires it once per channel and only the owner can do it: go to")}{" "}
            <a href="https://www.youtube.com/features" target="_blank" rel="noopener" className="underline">
              youtube.com/features
            </a>
            {t(
              ", verifica tu teléfono y activa «Transmisiones en vivo». YouTube tarda hasta 24 h en habilitarlo; este aviso se quita solo cuando quede listo.",
              ", verify your phone and enable “Live streaming”. YouTube takes up to 24 h to enable it; this notice disappears once it is ready."
            )}
          </div>
        )}
        {yt && (
          <>
            <div className="flex flex-wrap items-center justify-between gap-3 border-t border-[#232D33] pt-3 text-[13px]">
              {yt.lastWatchUrl ? (
                <a href={yt.lastWatchUrl} target="_blank" rel="noopener" className="inline-flex items-center gap-1.5 font-medium text-[#F2F5F4] hover:underline">
                  <YouTubeIcon className="h-3.5 w-5" /> {t("Ver la última transmisión", "View the latest live video")}
                </a>
              ) : (
                <span className="text-[#7C8A8E]">{t("Aún no has transmitido desde aquí.", "You have not broadcast from here yet.")}</span>
              )}
              <Form method="post">
                <input type="hidden" name="intent" value="live-disconnect" />
                <input type="hidden" name="provider" value="youtube" />
                <button className="text-[13px] text-[#7C8A8E] hover:text-[#F08A80]">{t("Desconectar", "Disconnect")}</button>
              </Form>
            </div>
          </>
        )}
      </div>
      <div className={`${panel} grid gap-3 border-l-4 border-l-[#1877F2] p-4 lg:p-5`}>
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex min-w-0 items-center gap-3">
            <span className="grid h-12 w-12 shrink-0 place-items-center rounded-xl bg-[#1877F2]">
              <FacebookIcon />
            </span>
            <div className="min-w-0">
              <b className="block text-[15px] font-semibold text-[#F2F5F4]">Facebook Live</b>
              {fb ? (
                <a href={fb.pageUrl} target="_blank" rel="noopener" className="flex items-center gap-1.5 truncate text-[13px] text-[#D9E0DE] hover:underline">
                  <span className="h-2 w-2 shrink-0 rounded-full bg-[#1877F2]" aria-hidden="true" />
                  {t("Página:", "Page:")} <b className="font-semibold text-[#F2F5F4]">{fb.account}</b>
                </a>
              ) : (
                <span className="block text-[13px] text-[#7C8A8E]">
                  {live.facebookConfigured ? t("Transmite tus llamadas en tu página.", "Broadcast your calls on your Facebook Page.") : t("Falta configurar Facebook en el servidor.", "Facebook is not configured on the server yet.")}
                </span>
              )}
            </div>
          </div>
          {live.facebookConfigured && (
            <a
              href={`${connect}?provider=facebook`}
              className={fb ? btnGhost : fbBtn}
              title={t("Abre el inicio de sesión de Facebook para elegir la página y dar permiso", "Opens Facebook Login so you can choose the Page and grant permission")}
            >
              {!fb && <FacebookIcon className="h-4 w-4" />}
              {fb ? t("Cambiar de página", "Change Page") : t("Conectar con Facebook", "Connect with Facebook")}
            </a>
          )}
        </div>
        <p className="text-[13px] text-[#7C8A8E]">
          {t(
            "Los permisos de Facebook sólo se usan para crear en la página que elijas el video en vivo de tu llamada, con el título y la descripción que escribes en la sala al dar «Grabar» con «En vivo», y para terminarlo al dar «Detener». Nunca publicamos nada más.",
            "Facebook permissions are only used to create a live video on the Page you choose, with the title and description you type in the call room, when you press “Record” with “Live” on, and to end it when you press “Stop”. We never publish anything else."
          )}
        </p>
        {fb && (
          <div className="flex flex-wrap items-center justify-between gap-3 border-t border-[#232D33] pt-3 text-[13px]">
            {fb.lastWatchUrl ? (
              <a href={fb.lastWatchUrl} target="_blank" rel="noopener" className="font-medium text-[#F2F5F4] hover:underline">
                {t("Ver la última transmisión en Facebook", "View the latest live video on Facebook")}
              </a>
            ) : (
              <span className="text-[#7C8A8E]">{t("Aún no has transmitido desde aquí.", "You have not broadcast from here yet.")}</span>
            )}
            <Form method="post">
              <input type="hidden" name="intent" value="live-disconnect" />
              <input type="hidden" name="provider" value="facebook" />
              <button className="text-[13px] text-[#7C8A8E] hover:text-[#F08A80]">{t("Desconectar", "Disconnect")}</button>
            </Form>
          </div>
        )}
      </div>
      {!!live.fixedTargets?.length && (
        <p className="rounded-lg border border-[#4A3F2C] bg-[#2A241A] px-3 py-2 text-[13px] text-[#E8C27A]">
          {t("Aviso: la sala tiene destinos fijos de la plataforma", "Note: the room has fixed platform destinations")} ({live.fixedTargets.join(", ")}).{" "}
          {t("Toda transmisión «En vivo» sale también por ellos.", "Every “Live” broadcast also goes out through them.")}
        </p>
      )}
      <p className="text-[13px] text-[#7C8A8E]">
        {t(
          "✓ Tu canal debe tener habilitada la transmisión en vivo en YouTube Studio (la primera vez tarda hasta 24 h).",
          "✓ Your channel must have live streaming enabled in YouTube Studio (the first time takes up to 24 h)."
        )}
        {fb && t(" En Facebook, la transmisión sale sola en tu página al empezar y termina al detener.", " On Facebook, the live video appears on your Page when you start and ends when you stop.")}
      </p>
    </section>
  );
}

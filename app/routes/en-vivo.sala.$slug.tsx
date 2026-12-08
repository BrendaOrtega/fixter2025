// `/en-vivo/sala/:slug`: la puerta de la sala de un espacio de `/en-vivo`. El dueño entra como
// anfitrión; quien llega con la liga de ponente (`?k=`) habla y comparte pantalla; los demás ven y
// escriben en el chat. Pide sesión: el nombre de la sala sale de la cuenta y el cupo no se llena de bots.
// La sala misma es la de siempre (`/comunidad/:slug/llamada`), con su ticket de un solo uso.
import { Form, data, redirect, useActionData, useLoaderData, useNavigation, type ActionFunctionArgs, type LoaderFunctionArgs } from "react-router";
import { db } from "~/.server/db";
import { getUserOrNull } from "~/.server/dbGetters";
import { clubCallRoom, getCallLink, isCallHost, type CallSkin } from "~/.server/services/club-call.server";
import { isLiveActive, isRoomFull, isSpeakerKey, roomHeadcount } from "~/.server/services/live-plan.server";
import { isLiveSlug } from "~/lib/live-slug";

export const meta = () => [{ title: "Sala en vivo | FixterGeek" }, { name: "robots", content: "noindex" }];

async function load(request: Request, slug: string) {
  if (!isLiveSlug(slug)) throw data("Sala no encontrada", { status: 404 });
  const url = new URL(request.url);
  const user = await getUserOrNull(request);
  if (!user) throw redirect(`/login?next=${encodeURIComponent(url.pathname + url.search)}`);
  const space = await db.community.findFirst({ where: { slug, isActive: true, livePlan: { not: null } } });
  if (!space) throw data("Sala no encontrada", { status: 404 });
  const host = isCallHost(user, space);
  return { user, space, host, speaker: host || isSpeakerKey(slug, url.searchParams.get("k")) };
}

export const loader = async ({ request, params }: LoaderFunctionArgs) => {
  const { space, host, speaker } = await load(request, params.slug as string);
  const skin = space.callSkin as { colors?: { accent?: string } } | null;
  return data({ name: space.name, accent: skin?.colors?.accent ?? "#85DDCB", open: isLiveActive(space), host, speaker });
};

export const action = async ({ request, params }: ActionFunctionArgs) => {
  const { user, space, host, speaker } = await load(request, params.slug as string);
  if (!isLiveActive(space)) return data({ error: "Esta sala no está activa." }, { status: 403 });
  // Cupo del plan: el anfitrión entra siempre; los demás, mientras haya lugar.
  if (!host && isRoomFull(await roomHeadcount(clubCallRoom(new Date(), space.slug)), space.livePlan)) {
    return data({ error: "La sala está llena. Puedes ver el evento en YouTube." }, { status: 409 });
  }
  const link = await getCallLink(user, {
    host,
    speaker,
    slug: space.slug,
    title: `${space.name} · En vivo`,
    skin: (space.callSkin as CallSkin | null) ?? null,
  });
  if (!link) return data({ error: "No pude abrir la sala. Intenta de nuevo en un momento." }, { status: 502 });
  throw redirect(`/comunidad/${space.slug}/llamada?u=${encodeURIComponent(link)}`);
};

export default function LiveDoor() {
  const { name, accent, open, host, speaker } = useLoaderData<typeof loader>();
  const result = useActionData<typeof action>() as { error?: string } | undefined;
  const busy = useNavigation().state !== "idle";
  return (
    <main className="flex min-h-screen items-center justify-center bg-background px-5 py-28 text-[#D9E0DE]">
      <div className="w-full max-w-[440px] rounded-2xl border border-[#232D33] bg-[#141B20] p-7 text-center">
        <span className="mx-auto block h-12 w-12 rounded-xl" style={{ background: accent }} aria-hidden />
        <h1 className="mt-5 text-2xl font-bold tracking-tight text-[#F2F5F4]">{name}</h1>
        <p className="mt-2 text-[15px] text-[#B7B9BA]">
          {host
            ? "Entras como anfitrión: moderas, grabas y transmites."
            : speaker
              ? "Entras como ponente: puedes hablar y compartir tu pantalla."
              : "Entras como público: ves el evento y escribes en el chat."}
        </p>
        {open ? (
          <Form method="post" className="mt-6">
            <button disabled={busy} className="inline-flex h-12 w-full items-center justify-center rounded-full bg-brand-500 px-6 font-semibold text-background transition hover:bg-brand-100 disabled:opacity-60">
              {busy ? "Abriendo…" : "Entrar a la sala"}
            </button>
          </Form>
        ) : (
          <p className="mt-6 rounded-xl border border-[#232D33] px-4 py-3 text-sm text-[#7C8A8E]">Esta sala no está activa por ahora.</p>
        )}
        {result?.error && <p className="mt-4 text-sm text-[#F08A80]">{result.error}</p>}
        {host && (
          <a href="/en-vivo/empezar" className="mt-5 inline-block text-xs text-[#7C8A8E] underline underline-offset-2">
            Volver a mi panel
          </a>
        )}
      </div>
    </main>
  );
}

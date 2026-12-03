// `/comunidad/:slug/podcast/nuevo`: el anfitrión de una comunidad crea un videopodcast del club (puede
// tener varios). Se llega desde «Crea el podcast del club» en el panel; lo usa el dueño de la
// comunidad o un ADMIN, sin pedírnoslo.
import { Form, data, redirect, useActionData } from "react-router";
import type { Route } from "./+types/comunidad.$slug.podcast.nuevo";
import { db } from "~/.server/db";
import { getUserOrNull } from "~/.server/dbGetters";
import { canModerate } from "~/.server/services/wall.server";
import { feedUrl, showPath } from "~/.server/podcast.server";
import { podcastGuidFor } from "~/lib/podcast/guid";

export const meta = () => [{ title: "Crear podcast | FixterGeek" }, { name: "robots", content: "noindex" }];

const SLUG = /^[a-z0-9]+(?:-[a-z0-9]+)*$/;

async function guard(request: Request, slug: string) {
  const user = await getUserOrNull(request);
  if (!user) throw redirect(`/login?next=${encodeURIComponent(`/comunidad/${slug}/podcast/nuevo`)}`);
  const community = await db.community.findFirst({ where: { slug, isActive: true }, select: { id: true, slug: true, name: true, ownerId: true } });
  if (!community) throw data("Comunidad no encontrada", { status: 404 });
  if (!canModerate(user, community)) throw data("Sólo el anfitrión de la comunidad crea su podcast.", { status: 403 });
  return { user, community };
}

export const loader = async ({ request, params }: Route.LoaderArgs) => {
  const { community } = await guard(request, params.slug);
  const shows = await db.podcastShow.findMany({ where: { communityId: community.id }, select: { slug: true, title: true } });
  return {
    community: { slug: community.slug, name: community.name },
    shows: shows.map((s) => ({ ...s, path: showPath({ club: community.slug, slug: s.slug }) })),
  };
};

export const action = async ({ request, params }: Route.ActionArgs) => {
  const { user, community } = await guard(request, params.slug);
  const form = await request.formData();
  const title = String(form.get("title") ?? "").trim();
  const slug = String(form.get("slug") ?? "").trim().toLowerCase();
  const description = String(form.get("description") ?? "").trim();
  if (!title || !description) return { error: "El podcast necesita título y descripción." };
  if (!SLUG.test(slug) || slug === "nuevo") return { error: "La URL sólo lleva minúsculas, números y guiones." };
  // El slug es único en todo el sitio: así las URLs viejas `/podcast/:show` saben a qué club ir.
  if (await db.podcastShow.findUnique({ where: { slug } })) return { error: "Esa URL ya la usa otro podcast." };
  const ref = { club: community.slug, slug };
  await db.podcastShow.create({
    data: {
      slug,
      title,
      description,
      author: community.name,
      ownerEmail: user.email,
      ownerId: user.id,
      communityId: community.id,
      podcastGuid: podcastGuidFor(feedUrl(ref)),
    },
  });
  throw redirect(`${showPath(ref)}/admin`);
};

const field = "mt-1 w-full rounded-lg border border-[#232D33] bg-[#0E1317] px-3 py-2 text-sm text-[#F2F5F4] outline-none focus:border-[#85DDCB]";

export default function NewPodcast({ loaderData }: Route.ComponentProps) {
  const { community, shows } = loaderData;
  const result = useActionData<{ error?: string }>();
  return (
    <main className="mx-auto max-w-2xl px-4 pb-20 pt-32 md:pt-40">
      <h1 className="text-3xl font-bold text-[#F2F5F4]">Crea el videopodcast de {community.name}</h1>
      <p className="mt-3 text-[#9AA7AA]">
        FixterGeek aloja tus episodios en video y les da un feed RSS que Apple Podcasts y Spotify leen directo.
      </p>
      {shows.length > 0 && (
        <p className="mt-4 text-sm text-[#7C8A8E]">
          Tu comunidad ya tiene:{" "}
          {shows.map((s) => (
            <a key={s.slug} href={`${s.path}/admin`} className="mr-2 text-[#85DDCB] hover:underline">
              {s.title}
            </a>
          ))}
        </p>
      )}
      {result?.error && <p className="mt-4 rounded-lg border border-[#232D33] px-3.5 py-2 text-sm text-[#F08A80]">{result.error}</p>}
      <Form method="post" className="mt-8 grid gap-4 rounded-2xl border border-[#232D33] bg-[#141B20] p-6">
        <label className="text-sm text-[#9AA7AA]">
          Título del podcast
          <input name="title" required className={field} />
        </label>
        <label className="text-sm text-[#9AA7AA]">
          URL (fixtergeek.com/comunidad/{community.slug}/podcast/…)
          <input name="slug" required pattern="[a-z0-9]+(-[a-z0-9]+)*" className={field} />
        </label>
        <label className="text-sm text-[#9AA7AA]">
          Descripción
          <textarea name="description" required rows={4} className={field} />
        </label>
        <button className="justify-self-start rounded-full bg-[#85DDCB] px-5 py-2 text-sm font-semibold text-[#0E1317] hover:bg-[#8DCF6E]">
          Crea el podcast
        </button>
      </Form>
    </main>
  );
}

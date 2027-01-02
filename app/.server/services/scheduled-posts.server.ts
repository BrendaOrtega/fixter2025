import { db } from "~/.server/db";

/**
 * Publica los posts cuya hora (`publishAt`) ya llegó y devuelve sus slugs.
 * `createdAt` pasa a ser la hora de salida: el blog ordena y fecha por ese campo.
 * Repetirlo no hace nada: al publicarse, `publishAt` queda vacío.
 */
export async function publishDuePosts(now = new Date()): Promise<string[]> {
  const due = await db.post.findMany({
    where: { published: false, publishAt: { lte: now } },
    select: { id: true, slug: true, publishAt: true },
  });
  for (const post of due) {
    await db.post.update({
      where: { id: post.id },
      data: { published: true, createdAt: post.publishAt ?? now, publishAt: null },
    });
  }
  return due.map((post) => post.slug);
}

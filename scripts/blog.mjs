#!/usr/bin/env node
// Posts del blog desde la terminal: borradores, fecha de salida y publicación. Ayuda: npm run blog
// Escribe en la base de producción. Un post con fecha lo publica el cron `publish_due_posts` (app/.server/agenda.ts).
import { existsSync, readFileSync } from "node:fs";
import { resolve } from "node:path";
import { pathToFileURL } from "node:url";
import { parseArgs } from "node:util";

const HELP = `npm run blog -- <comando>

  ls                          Borradores y programados, y los últimos publicados
  add <archivo.md> --slug S --title "T" [--at "2027-01-04 09:45"]
      [--image URL] [--desc "…"] [--tags ai,agentes]
                              Guarda el borrador; con --at queda programado. Repetirlo lo actualiza
  at <slug> "2027-01-04 09:45"  Programa o cambia la fecha (hora de México)
  cancel <slug>               Le quita la fecha: se queda como borrador
  now <slug>                  Lo publica en este momento
  rm <slug>                   Borra un borrador; nunca uno publicado`;

/** «2027-01-04 09:45» es hora de México (UTC-6 todo el año). Con zona explícita (Z o -05:00) se respeta. */
export function parseWhen(text, now = new Date()) {
  const m = /^(\d{4}-\d{2}-\d{2})[ T](\d{2}:\d{2})(?::\d{2})?(Z|[+-]\d{2}:\d{2})?$/.exec(text ?? "");
  const date = m && new Date(`${m[1]}T${m[2]}:00${m[3] ?? "-06:00"}`);
  // Un día que no existe (30 de febrero) se recorre solo: se rechaza en vez de publicar otro día
  const day = m && new Date(`${m[1]}T00:00:00Z`);
  if (!date || isNaN(date) || isNaN(day) || day.toISOString().slice(0, 10) !== m[1]) throw new Error('Fecha inválida. Ejemplo: "2027-01-04 09:45"');
  if (date <= now) throw new Error("Esa hora ya pasó. Para publicarlo ya: now <slug>");
  return date;
}

const show = (d) => new Date(d).toLocaleString("es-MX", { timeZone: "America/Mexico_City", dateStyle: "medium", timeStyle: "short" });

async function main() {
  const { values: o, positionals: [cmd, arg, when] } = parseArgs({
    allowPositionals: true,
    options: Object.fromEntries(["slug", "title", "at", "image", "desc", "tags"].map((k) => [k, { type: "string" }])),
  });
  if (!["ls", "add", "at", "cancel", "now", "rm"].includes(cmd)) return console.log(HELP);
  if (cmd !== "ls" && !arg) throw new Error(HELP);

  if (!process.env.DATABASE_URL && existsSync(".env")) process.loadEnvFile(".env");
  const { PrismaClient } = await import("@prisma/client");
  const db = new PrismaClient();
  const draft = async (slug) => {
    const post = await db.post.findUnique({ where: { slug } });
    if (!post) throw new Error(`No existe «${slug}»`);
    if (post.published) throw new Error(`«${slug}» ya está publicado: este comando no lo toca`);
    return post;
  };
  const url = (slug) => `https://www.fixtergeek.com/blog/${slug}`;

  try {
    if (cmd === "ls") {
      const select = { slug: true, publishAt: true, createdAt: true };
      const [drafts, live] = await Promise.all([
        db.post.findMany({ where: { published: false }, select, orderBy: { createdAt: "desc" } }),
        db.post.findMany({ where: { published: true }, select, orderBy: { createdAt: "desc" }, take: 5 }),
      ]);
      for (const p of drafts) console.log(p.publishAt ? `programado  ${show(p.publishAt)}` : "borrador    sin fecha", "·", p.slug);
      for (const p of live) console.log(`publicado   ${show(p.createdAt)} · ${p.slug}`);
    } else if (cmd === "add") {
      if (!o.slug || !o.title) throw new Error("Faltan --slug y --title");
      const body = readFileSync(arg, "utf8").trim();
      if (!body) throw new Error("El archivo está vacío");
      const publishAt = o.at ? parseWhen(o.at) : undefined;
      if (await db.post.findUnique({ where: { slug: o.slug } })) await draft(o.slug);
      const tags = o.tags?.split(",").map((t) => t.trim()).filter(Boolean);
      // Lo que no se manda se queda como estaba
      const data = { title: o.title, body, contentFormat: "markdown", publishAt, coverImage: o.image, metaImage: o.image, metaDescription: o.desc, tags, mainTag: tags?.[0] };
      const author = { authorName: "Héctorbliss", authorAt: "@hectorbliss", photoUrl: "https://i.imgur.com/TaDTihr.png", authorAtLink: "https://www.hectorbliss.com" };
      const post = await db.post.upsert({ where: { slug: o.slug }, create: { slug: o.slug, published: false, ...author, ...data }, update: data });
      console.log(post.publishAt ? `Programado: ${show(post.publishAt)} → ${url(post.slug)}` : `Borrador guardado: ${post.slug}`);
    } else if (cmd === "at") {
      const publishAt = parseWhen(when);
      await draft(arg);
      await db.post.update({ where: { slug: arg }, data: { publishAt } });
      console.log(`Programado: ${show(publishAt)} → ${url(arg)}`);
    } else if (cmd === "cancel") {
      await draft(arg);
      await db.post.update({ where: { slug: arg }, data: { publishAt: null } });
      console.log(`Sin fecha: «${arg}» se queda como borrador`);
    } else if (cmd === "now") {
      await draft(arg);
      await db.post.update({ where: { slug: arg }, data: { published: true, createdAt: new Date(), publishAt: null } });
      console.log(`Publicado → ${url(arg)}`);
    } else {
      await draft(arg);
      await db.post.delete({ where: { slug: arg } });
      console.log(`Borrado: ${arg}`);
    }
  } finally {
    await db.$disconnect();
  }
}

if (process.argv[1] && import.meta.url === pathToFileURL(resolve(process.argv[1])).href)
  main().catch((e) => { console.error(e.message); process.exit(1); });

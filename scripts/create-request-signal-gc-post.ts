import { PrismaClient } from "@prisma/client";
import { readFileSync } from "fs";

// Sin bandera lo guarda como borrador; con --publish lo publica.
const published = process.argv.includes("--publish");
const db = new PrismaClient();

const raw = readFileSync("docs/blog/request-signal-recolector-de-basura.md", "utf-8");
// El frontmatter del borrador no va al cuerpo: alimenta los campos del modelo.
const body = raw.replace(/^---[\s\S]*?---\s*/, "").trim();

// Absoluta: los crawlers no resuelven una ruta relativa. Existe hasta que se despliegue public/.
const cover = "https://www.fixtergeek.com/covers/sondeos-huerfanos-cover.png";

const data = {
  title: "La base estaba sana: request.signal dejó de avisar y los sondeos siguieron vivos",
  slug: "request-signal-recolector-de-basura-sse",
  body,
  contentFormat: "markdown",
  authorName: "Héctorbliss",
  authorAt: "@hectorbliss",
  photoUrl: "https://i.imgur.com/TaDTihr.png",
  authorAtLink: "https://www.hectorbliss.com",
  mainTag: "node",
  tags: ["node", "react-router", "javascript", "performance", "tutorial"],
  metaDescription:
    "Con 19 conexiones abiertas había unos 106 sondeos vivos. Cómo el recolector de basura desconecta request.signal en Node, cómo reproducirlo y por qué cerrar tus recursos en cancel().",
  coverImage: cover,
  metaImage: cover,
  published,
};

async function main() {
  const post = await db.post.upsert({ where: { slug: data.slug }, create: data, update: data });
  console.log("listo →", post.slug, "| published:", post.published);
}

main()
  .catch((e) => {
    console.error(e);
    process.exitCode = 1;
  })
  .finally(() => db.$disconnect());

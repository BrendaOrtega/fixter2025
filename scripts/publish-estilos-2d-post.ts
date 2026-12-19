// Publica la compilación de estilos de animación 2D. El texto vive en app/content/blog/.
// Uso: npx tsx scripts/publish-estilos-2d-post.ts
import fs from "node:fs";
import { PrismaClient } from "@prisma/client";

const db = new PrismaClient();
const slug = "estilos-de-animacion-2d-2026";
const data = {
  title: "12 estilos de animación 2D de 2026, con sus videos y autores",
  body: fs.readFileSync(process.argv[2] || `app/content/blog/${slug}.md`, "utf-8"),
  metaDescription:
    "Compilación de 12 estilos de animación con video y autor, 9 técnicas para mezclar 2D y 3D, un glosario y los números de 9 canales animados de YouTube.",
  metaImage: "https://www.fixtergeek.com/covers/estilos-2d/portada.jpg",
  published: true,
};
const post = await db.post.upsert({
  where: { slug },
  update: data,
  create: {
    ...data,
    slug,
    contentFormat: "markdown",
    authorName: "Héctorbliss",
    authorAt: "@hectorbliss",
    photoUrl: "https://i.imgur.com/TaDTihr.png",
    authorAtLink: "https://www.hectorbliss.com",
    mainTag: "ai",
    tags: ["ai"],
  },
});
console.log(`/blog/${post.slug}`);
await db.$disconnect();

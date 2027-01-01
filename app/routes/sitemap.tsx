import type { LoaderFunctionArgs } from "react-router";
import { db } from "~/.server/db";
import { escapeXml } from "~/lib/podcast/feed";
import { clubSlugsFor, coverUrl, episodeUrl, mediaUrl, ogImageUrl, showUrl, visibleEpisodes } from "~/.server/podcast.server";
import { metaDescription } from "~/lib/podcast/seo";

// Helper para formatear fecha ISO correctamente
const formatDate = (date: Date | null | undefined): string => {
  if (!date) return new Date().toISOString().split("T")[0];
  return new Date(date).toISOString().split("T")[0];
};

export const loader = async ({ request }: LoaderFunctionArgs) => {
  const url = new URL(request.url);
  const baseUrl = "https://www.fixtergeek.com";

  const allPosts = await db.post.findMany({
    where: { published: true },
  });

  const courses = await db.course.findMany({
    where: { published: true },
  });

  // Cursos dinámicos - URL corregida: /cursos/{slug}/detalle
  const courseItems = courses.map((course) => {
    return [
      `<url>`,
      `<loc>${baseUrl}/cursos/${course.slug}/detalle</loc>`,
      `<lastmod>${formatDate(course.updatedAt)}</lastmod>`,
      `<changefreq>monthly</changefreq>`,
      `<priority>0.8</priority>`,
      `</url>`,
    ].join("");
  });

  // Vídeos públicos de cada programa. Sin esto, las clases —que son el contenido con
  // más sustancia del sitio— no existían para los buscadores: sólo se listaba la
  // landing del curso. Se incluye el `video:video` de Google, que es lo que las mete a
  // los carruseles de vídeo.
  const videos = await db.video.findMany({
    where: {
      isPublic: true,
      courseIds: { hasSome: courses.map((c) => c.id) },
      OR: [{ accessLevel: "public" }, { accessLevel: "subscriber" }],
    },
    select: {
      slug: true,
      title: true,
      description: true,
      poster: true,
      duration: true,
      updatedAt: true,
      courseIds: true,
    },
  });

  const cursoPorId = new Map(courses.map((c) => [c.id, c.slug]));

  const videoItems = videos.flatMap((v) => {
    const cursoSlug = v.courseIds.map((id) => cursoPorId.get(id)).find(Boolean);
    if (!cursoSlug) return [];
    const loc = `${baseUrl}/cursos/${cursoSlug}/${v.slug}`;
    return [
      [
        `<url>`,
        `<loc>${escapeXml(loc)}</loc>`,
        `<lastmod>${formatDate(v.updatedAt)}</lastmod>`,
        `<changefreq>monthly</changefreq>`,
        `<priority>0.8</priority>`,
        `<video:video>`,
        `<video:thumbnail_loc>${escapeXml(v.poster || `${baseUrl}/cover.png`)}</video:thumbnail_loc>`,
        `<video:title>${escapeXml(v.title)}</video:title>`,
        `<video:description>${escapeXml((v.description || v.title).slice(0, 2000))}</video:description>`,
        `<video:player_loc>${escapeXml(loc)}</video:player_loc>`,
        ...(v.duration
          ? [`<video:duration>${Math.round(Number(v.duration) * 60)}</video:duration>`]
          : []),
        `<video:family_friendly>yes</video:family_friendly>`,
        `</video:video>`,
        `</url>`,
      ].join(""),
    ];
  });

  // Videopodcasts: cada show dentro de su comunidad, con su imagen, y cada episodio publicado con
  // su `video:video` (miniatura, MP4 y duración) para los resultados de video de Google.
  const shows = await db.podcastShow.findMany({ include: { episodes: true } });
  const clubs = await clubSlugsFor(shows);
  const podcastItems = shows.flatMap((show) => {
    const club = clubs.get(show.communityId);
    if (!club || club.unlisted) return [];
    const ref = { club: club.slug, slug: show.slug };
    const image = show.ogImageKey ? ogImageUrl(ref, show) : show.coverKey ? coverUrl(ref, show) : null;
    return [
      [
        `<url><loc>${escapeXml(showUrl(ref))}</loc><lastmod>${formatDate(show.updatedAt)}</lastmod><changefreq>weekly</changefreq><priority>0.8</priority>`,
        ...(image ? [`<image:image><image:loc>${escapeXml(image)}</image:loc></image:image>`] : []),
        `</url>`,
      ].join(""),
      ...visibleEpisodes(show.episodes).map((ep) => {
        const loc = episodeUrl(ref, ep.slug);
        const thumb = ep.thumbnailKey ? `${loc}/thumb.jpg` : image;
        return [
          `<url><loc>${escapeXml(loc)}</loc><lastmod>${formatDate(ep.publishAt)}</lastmod><changefreq>monthly</changefreq><priority>0.7</priority>`,
          ...(thumb ? [`<image:image><image:loc>${escapeXml(thumb)}</image:loc></image:image>`] : []),
          ...(thumb
            ? [
                `<video:video>`,
                `<video:thumbnail_loc>${escapeXml(thumb)}</video:thumbnail_loc>`,
                `<video:title>${escapeXml(ep.title)}</video:title>`,
                `<video:description>${escapeXml(metaDescription(ep.description, 2000))}</video:description>`,
                `<video:content_loc>${escapeXml(mediaUrl(ref, ep.slug))}</video:content_loc>`,
                ...(ep.durationSec ? [`<video:duration>${Math.round(ep.durationSec)}</video:duration>`] : []),
                `<video:publication_date>${ep.publishAt.toISOString()}</video:publication_date>`,
                `<video:family_friendly>${show.explicit ? "no" : "yes"}</video:family_friendly>`,
                `</video:video>`,
              ]
            : []),
          `</url>`,
        ].join("");
      }),
    ];
  });

  // Posts del blog
  const postItems = allPosts.map((post) => {
    return [
      `<url>`,
      `<loc>${baseUrl}/blog/${post.slug}</loc>`,
      `<lastmod>${formatDate(post.updatedAt || post.createdAt)}</lastmod>`,
      `<changefreq>monthly</changefreq>`,
      `<priority>0.7</priority>`,
      `</url>`,
    ].join("");
  });

  // Páginas estáticas incluyendo landing pages de talleres
  const staticPages = [
    { path: "", priority: "1.0", changefreq: "weekly" },
    { path: "/blog", priority: "0.9", changefreq: "daily" },
    { path: "/cursos", priority: "0.9", changefreq: "weekly" },
    // Landing pages de talleres (importantes para LLMs)
    { path: "/ai-sdk", priority: "0.9", changefreq: "weekly" },
    { path: "/claude", priority: "0.9", changefreq: "weekly" },
    { path: "/agentes", priority: "0.9", changefreq: "weekly" },
    // Libros
    { path: "/libros", priority: "0.8", changefreq: "monthly" },
    { path: "/libros/domina_claude_code", priority: "0.8", changefreq: "weekly" },
    { path: "/libros/llamaindex", priority: "0.8", changefreq: "weekly" },
    // Lo que de verdad se vende hoy y Google no veía: el taller activo, el
    // producto de secuencias, MentorIA y el libro que sí está a la venta.
    // Faltaban todos mientras el sitemap listaba dos placeholders.
    { path: "/yivi", priority: "0.8", changefreq: "monthly" },
    { path: "/sistemas-agenticos", priority: "0.9", changefreq: "weekly" },
    { path: "/secuencias", priority: "0.8", changefreq: "weekly" },
    { path: "/coach", priority: "0.8", changefreq: "weekly" },
    { path: "/libros/ai_sdk", priority: "0.8", changefreq: "weekly" },
    { path: "/code-mode", priority: "0.7", changefreq: "weekly" },
    { path: "/pong", priority: "0.6", changefreq: "monthly" },
    // Otras páginas
    { path: "/faq", priority: "0.5", changefreq: "monthly" },
    { path: "/podcast", priority: "0.7", changefreq: "weekly" },
    { path: "/guides/videopodcast", priority: "0.6", changefreq: "monthly" },
    { path: "/subscribe", priority: "0.4", changefreq: "yearly" },
  ];

  const today = new Date().toISOString().split("T")[0];

  const staticItems = staticPages.map(({ path, priority, changefreq }) =>
    [
      `<url>`,
      `<loc>${baseUrl}${path}</loc>`,
      `<lastmod>${today}</lastmod>`,
      `<changefreq>${changefreq}</changefreq>`,
      `<priority>${priority}</priority>`,
      `</url>`,
    ].join("")
  );

  const xml = [
    `<?xml version="1.0" encoding="UTF-8"?>`,
    `<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9" xmlns:video="http://www.google.com/schemas/sitemap-video/1.1" xmlns:image="http://www.google.com/schemas/sitemap-image/1.1">`,
    ...staticItems,
    ...postItems,
    ...courseItems,
    ...videoItems,
    ...podcastItems,
    `</urlset>`,
  ];

  return new Response(xml.join(""), {
    headers: {
      "Content-Type": "application/xml; charset=utf-8",
      "x-content-type-options": "nosniff",
      "Cache-Control": "max-age=300, s-maxage=3600",
    },
  });
};

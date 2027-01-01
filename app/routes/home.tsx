import { useEffect } from "react";
import { Link } from "react-router";
import {
  Benefits,
  BooksSection,
  CoachHighlight,
  HomeHero,
  SocialPlanet,
  Why,
} from "./home/components";
import {
  ClubHomeHero,
  CommunityDirectory,
  ClubIncludedSection,
  CommunityModelSection,
  ClubWallPreview,
  CreatorCommunitiesBand,
  PodcastHomeSection,
  type HomeClub,
  type HomePodcast,
} from "./home/club-sections";
import { WebinarBar } from "~/components/common/WebinarBar";
import { GeekStudioHomeHero } from "~/components/geekstudio/GeekStudioBlocks";
import { YiviBanner } from "~/components/yivi/YiviBanner";
import { LiveHomeSection } from "~/components/live/LiveBlocks";
import { SoftwareFactoryBand } from "~/components/common/SoftwareFactoryBand";
import { recordPageVisit } from "~/.server/page-visit.server";
import { getUserOrNull } from "~/.server/dbGetters";
import { geekStudioOnSale } from "~/.server/services/geekstudio.server";
import type { Route } from "./+types/home";
import getMetaTags from "~/utils/getMetaTags";
import { FaCog } from "react-icons/fa";

export const meta = () => {
  const baseMeta = getMetaTags({
    title: "FixterGeek | Cursos de IA, Claude Code y Programación en Español",
    description:
      "Plataforma educativa mexicana de cursos de inteligencia artificial, Claude Code, AI SDK y desarrollo web. Más de 2,000 estudiantes. Aprende con Héctor Bliss.",
    url: "https://www.fixtergeek.com",
    image: "https://www.fixtergeek.com/cover.png",
    keywords:
      "cursos programación, curso ia español, claude code, ai sdk, desarrollo web, fixtergeek, héctor bliss, cursos online méxico",
  });

  // Schema.org JSON-LD para GEO - Organization + WebSite
  const schemaOrg = {
    "@context": "https://schema.org",
    "@graph": [
      {
        "@type": "Organization",
        "@id": "https://www.fixtergeek.com/#organization",
        name: "FixterGeek",
        url: "https://www.fixtergeek.com",
        logo: {
          "@type": "ImageObject",
          url: "https://www.fixtergeek.com/logo.png",
          width: 512,
          height: 512,
        },
        description:
          "Plataforma educativa mexicana especializada en cursos de programación, inteligencia artificial y herramientas de desarrollo modernas. Fundada por Héctor Bliss con más de 8 años de experiencia.",
        foundingDate: "2016",
        founder: {
          "@type": "Person",
          name: "Héctor Bliss",
          url: "https://www.linkedin.com/in/hectorbliss/",
        },
        contactPoint: {
          "@type": "ContactPoint",
          email: "brenda@fixter.org",
          contactType: "customer service",
          availableLanguage: "Spanish",
        },
        sameAs: [
          "https://facebook.com/fixtergeek",
          "https://x.com/FixterGeek",
          "https://www.linkedin.com/company/fixtergeek",
          "https://youtube.com/@fixtergeek",
          "https://instagram.com/fixtergeek",
          "https://github.com/FixterGeek",
        ],
        areaServed: {
          "@type": "Country",
          name: "Mexico",
        },
        knowsLanguage: "es",
      },
      {
        "@type": "WebSite",
        "@id": "https://www.fixtergeek.com/#website",
        url: "https://www.fixtergeek.com",
        name: "FixterGeek",
        description:
          "Cursos de IA, Claude Code, AI SDK y programación en español",
        publisher: {
          "@id": "https://www.fixtergeek.com/#organization",
        },
        inLanguage: "es",
      },
      {
        "@type": "WebPage",
        "@id": "https://www.fixtergeek.com/#webpage",
        url: "https://www.fixtergeek.com",
        name: "FixterGeek | Cursos de IA y Programación",
        isPartOf: {
          "@id": "https://www.fixtergeek.com/#website",
        },
        about: {
          "@id": "https://www.fixtergeek.com/#organization",
        },
        description:
          "Aprende inteligencia artificial, Claude Code, AI SDK y desarrollo web con cursos prácticos en español. Más de 2,000 estudiantes formados.",
        inLanguage: "es",
      },
    ],
  };

  return [
    ...baseMeta,
    {
      "script:ld+json": schemaOrg,
    },
  ];
};

/** El club para las primeras secciones. Si algo falla, la home sale sin ellas. */
async function loadHomeClub(): Promise<HomeClub | null> {
  try {
    const { db } = await import("~/.server/db");
    const { getWall, getNextEvent } = await import("~/.server/services/wall.server");
    const community = await db.community.findUnique({
      where: { slug: "club-de-agentes" },
      select: { id: true, priceMxn: true },
    });
    if (!community) return null;
    const [memberCount, courseCount, wall, event] = await Promise.all([
      db.membership.count({ where: { communityId: community.id, status: { in: ["active", "past_due"] } } }),
      db.course.count({ where: { isFree: false, published: true } }),
      getWall({ communityId: community.id, isInside: false, canMod: false }),
      getNextEvent(community.id),
    ]);
    // Directorio: todas las comunidades activas (de pago y las gratuitas por correo).
    const all = await db.community.findMany({
      // Las `unlisted` (de prueba o privadas) no salen en el directorio; las filas viejas no traen el campo.
      where: { isActive: true, OR: [{ unlisted: false }, { unlisted: { isSet: false } }] },
      select: { id: true, slug: true, name: true, tagline: true, priceMxn: true, tag: true },
    });
    const directory = await Promise.all(
      all.map(async (c) => {
        const paid = c.priceMxn != null;
        const members = paid
          ? await db.membership.count({ where: { communityId: c.id, status: { in: ["active", "past_due"] } } })
          : await db.subscriber.count({ where: { confirmed: true, tags: { has: c.tag } } });
        return {
          slug: c.slug,
          name: c.name,
          tagline: c.tagline ?? "",
          href: paid ? `/comunidad/${c.slug}` : `/c/${c.slug}`,
          priceMxn: c.priceMxn ?? null,
          members,
          category: "Agentes de IA",
          live: paid,
        };
      })
    );
    directory.sort((a, b) => Number(b.live) - Number(a.live) || b.members - a.members);
    return {
      directory,
      memberCount,
      courseCount,
      priceMxn: community.priceMxn ?? 99,
      nextCall: event ? { title: event.title, startsAt: event.startsAt.toISOString() } : null,
      posts: wall.posts.slice(0, 3).map((p) => ({
        id: p.id,
        author: { name: p.author.name, photoURL: p.author.photoURL },
        body: p.body,
        createdAt: String(p.createdAt),
        link: p.link ? { url: p.link.url, title: p.link.title, image: p.link.image } : null,
      })),
    };
  } catch (e) {
    console.error("[home] club:", e);
    return null;
  }
}

/**
 * El videopodcast para la home: el show de una comunidad pública con el episodio publicado más
 * reciente (o, si ninguno ha salido, el próximo programado). `null` si todavía no hay shows.
 */
async function loadHomePodcast(): Promise<HomePodcast | null> {
  try {
    const { db } = await import("~/.server/db");
    const { clubSlugsFor, coverUrl, episodePath, showPath, thumbPath, visibleEpisodes } = await import(
      "~/.server/podcast.server"
    );
    const shows = await db.podcastShow.findMany({ include: { episodes: true } });
    const clubs = await clubSlugsFor(shows);
    const now = Date.now();
    const candidates = shows.flatMap((show) => {
      const club = clubs.get(show.communityId);
      if (!club || club.unlisted) return [];
      const latest = visibleEpisodes(show.episodes)[0];
      const next = show.episodes
        .filter((e) => e.status === "ready" && e.publishAt.getTime() > now)
        .sort((a, b) => a.publishAt.getTime() - b.publishAt.getTime())[0];
      const ep = latest ?? next;
      return ep ? [{ show, club, ep, published: ep === latest }] : [];
    });
    // Primero el que publicó más reciente; si ninguno ha publicado, el que sale antes.
    candidates.sort((a, b) =>
      a.published !== b.published
        ? Number(b.published) - Number(a.published)
        : a.published
          ? b.ep.publishAt.getTime() - a.ep.publishAt.getTime()
          : a.ep.publishAt.getTime() - b.ep.publishAt.getTime()
    );
    const pick = candidates[0];
    if (!pick) return null;
    const { show, club, ep, published } = pick;
    const ref = { club: club.slug, slug: show.slug };
    return {
      path: showPath(ref),
      title: show.title,
      club: club.name,
      description: show.description,
      cover: show.coverKey ? coverUrl(ref, show) : null,
      spotifyUrl: show.spotifyUrl,
      appleUrl: show.appleUrl,
      episode: {
        path: episodePath(ref, ep.slug),
        title: ep.title,
        publishAt: ep.publishAt.toISOString(),
        published,
        thumb: ep.thumbnailKey ? thumbPath(ref, ep.slug) : null,
      },
    };
  } catch (e) {
    console.error("[home] podcast:", e);
    return null;
  }
}

// esto es para prerender, si no: evitar.
export const loader = async ({ request }: Route.LoaderArgs) => {
  recordPageVisit(request); // analítica por UTM, sin cookies
  const user = await getUserOrNull(request);
  const isAdmin = user?.role === "ADMIN";

  const [club, podcast, geekStudioOpen] = await Promise.all([loadHomeClub(), loadHomePodcast(), geekStudioOnSale()]);
  return { isAdmin, club, podcast, geekStudioOpen };
};

export default function Page({ loaderData }: Route.ComponentProps) {
  const { isAdmin, club, podcast, geekStudioOpen } = loaderData || {};

  useEffect(() => {
    window.scrollTo({
      top: 0,
      left: 0,
      behavior: "smooth",
    });
  }, []);

  return (
    <main className="overflow-hidden">
      {/* Admin Quick Access - Solo visible para admins */}
      {isAdmin && (
        <div className="fixed bottom-6 right-6 z-50">
          <Link
            to="/admin"
            className="flex items-center gap-3 px-6 py-4 bg-gradient-to-r from-purple-600 to-indigo-600 hover:from-purple-700 hover:to-indigo-700 text-white rounded-2xl shadow-2xl hover:shadow-purple-500/25 transition-all duration-300 text-lg font-semibold"
          >
            <FaCog className="w-6 h-6" />
            <span>Admin Panel</span>
          </Link>
        </div>
      )}
      {/* Arriba de todo: es el CTA al que apuntan los shorts, que solo dicen
          "regístrate en fixtergeek.com". Se quita sola cuando ya no hay webinar. */}
      <WebinarBar />
      {/* La home no se sustituye: cada lanzamiento entra como hero en la posición principal y lo demás baja.
          Hero actual (31-dic-2026): Geek Studio; su landing es `/geekstudio`. */}
      <GeekStudioHomeHero onSale={!!geekStudioOpen} />
      {/* Reparto de la atención (1-ene-2027): un solo botón sólido arriba, el de Geek Studio. Yivi va después de su demostración,
          para quien no tiene nada que grabar. */}
      <section className="bg-background px-4 pb-20 md:px-[5%] xl:px-0">
        <div className="mx-auto max-w-[1080px]">
          <YiviBanner
            title="Yivi crea tu video desde cero"
            text="Es nuestra agente más avanzada. Le cuentas tu idea y te entrega la historia dibujada, con voz y música, desde $199 MXN."
          />
        </div>
      </section>
      {/* Transmisión a YouTube vendida sola (8-dic-2026), con cobro directo. No depende del club; el detalle largo vive en `/en-vivo`. */}
      <LiveHomeSection />
      {/* Pivote (10-nov-2026): el buscador de comunidades (como Skool) y luego la venta de la
          plataforma a creadores; el Club de Agentes es la comunidad piloto. Lo de antes, debajo. */}
      {club && (
        <>
          <CommunityDirectory club={club} lead={false} />
          <ClubHomeHero club={club} />
          <ClubIncludedSection />
          <CommunityModelSection />
          {podcast && <PodcastHomeSection podcast={podcast} />}
          <ClubWallPreview club={club} />
          <CreatorCommunitiesBand />
        </>
      )}
      <HomeHero />
      <SoftwareFactoryBand />
      <CoachHighlight />
      <BooksSection />
      <Why />
      <Benefits />
      <SocialPlanet />
    </main>
  );
}

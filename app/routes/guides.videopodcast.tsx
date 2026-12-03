// `/guides/videopodcast`: guía pública para publicar el videopodcast de un club en Apple y Spotify
// desde FixterGeek. Los pasos son los del panel real (`/podcast/:show/admin`).
import { Link } from "react-router";
import { Footer } from "~/components/Footer";
import getMetaTags from "~/utils/getMetaTags";

const URL = "https://www.fixtergeek.com/guides/videopodcast";

const STEPS: Array<{ title: string; body: string }> = [
  {
    title: "Crea el podcast desde el panel de tu club",
    body: "En el panel de tu comunidad elige «Crea el podcast del club». Escribe el título, la URL (por ejemplo, fixtergeek.com/podcast/mi-podcast) y una descripción que diga de qué trata el show y para quién es.",
  },
  {
    title: "Sube la portada",
    body: "Apple pide una imagen cuadrada de 1400 a 3000 píxeles, en JPG o PNG. El panel revisa las medidas en tu navegador antes de subirla, así que una portada equivocada no llega a Apple.",
  },
  {
    title: "Crea cada episodio y sube su video",
    body: "Cada episodio nace como borrador con su título, su URL y su descripción. El video MP4 sube directo al almacenamiento con una barra de progreso, y un archivo puede pesar hasta 5 GB. Si la descripción trae líneas como «03:04 Título», FixterGeek las convierte en capítulos que Apple y otras apps muestran.",
  },
  {
    title: "Programa la fecha de publicación",
    body: "Pon la fecha y la hora de CDMX y marca el episodio como «Listo para publicarse en su fecha». El episodio aparece en el feed, en la página del show y en las apps hasta que llega esa hora.",
  },
  {
    title: "Manda el feed a Apple Podcasts Connect",
    body: "Copia la liga del feed desde el panel. En podcastsconnect.apple.com entra con tu Apple ID, elige «Agregar un programa» y luego «Agregar un programa con un feed RSS», y pega la liga. Apple revisa el show entre uno y cinco días; cuando lo apruebe, pega en el panel la liga pública de Apple Podcasts para que aparezca el botón en tu página.",
  },
  {
    title: "Conecta el mismo feed en Spotify",
    body: "En creators.spotify.com elige «Tengo un podcast» y pega la misma liga del feed. Spotify toma los episodios en video desde FixterGeek, y cada episodio nuevo llega solo en su fecha.",
  },
  {
    title: "Mide las descargas",
    body: "El panel muestra las descargas de los últimos 30 días por episodio y por app. Cuenta una descarga por persona, episodio y día, como lo pide el estándar de IAB, y deja fuera a los bots.",
  },
];

export const meta = () => [
  ...getMetaTags({
    title: "Publica tu videopodcast en Apple y Spotify desde tu club | FixterGeek",
    description:
      "Guía paso a paso para alojar el videopodcast de tu comunidad en FixterGeek y llevarlo a Apple Podcasts y Spotify con un solo feed RSS.",
    url: URL,
  }),
  {
    "script:ld+json": {
      "@context": "https://schema.org",
      "@type": "HowTo",
      name: "Publica tu videopodcast en Apple y Spotify desde tu club",
      step: STEPS.map((s, i) => ({ "@type": "HowToStep", position: i + 1, name: s.title, text: s.body })),
    },
  },
];

export default function VideopodcastGuide() {
  return (
    <>
      <main className="mx-auto max-w-3xl px-4 pb-20 pt-32 md:pt-40">
        <p className="text-xs font-semibold uppercase tracking-widest text-[#85DDCB]">Guía</p>
        <h1 className="mt-2 text-4xl font-bold text-[#F2F5F4]">Publica tu videopodcast en Apple y Spotify desde tu club</h1>
        <p className="mt-4 text-lg text-[#9AA7AA]">
          FixterGeek aloja los episodios en video de tu comunidad, como lo hacen Omny o Acast, y le da a tu show un
          feed RSS que Apple Podcasts y Spotify leen directo. Estos son los pasos completos.
        </p>
        <ol className="mt-10 grid gap-5">
          {STEPS.map((s, i) => (
            <li key={s.title} className="rounded-2xl border border-[#232D33] bg-[#141B20] p-6">
              <p className="text-sm font-semibold text-[#8DCF6E]">Paso {i + 1}</p>
              <h2 className="mt-1 text-xl font-semibold text-[#F2F5F4]">{s.title}</h2>
              <p className="mt-2 text-[#9AA7AA]">{s.body}</p>
            </li>
          ))}
        </ol>
        <p className="mt-10 text-[#9AA7AA]">
          Mira un ejemplo publicado:{" "}
          <Link to="/podcast/usando-ghosty-ia" className="text-[#85DDCB] hover:underline">
            Usando Ghosty IA
          </Link>
          .
        </p>
      </main>
      <Footer />
    </>
  );
}

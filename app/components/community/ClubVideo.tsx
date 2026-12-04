import { useEffect, useState } from "react";
import { VideoPlayer } from "~/components/viewer/VideoPlayer";
import { useRecordingActivity } from "~/hooks/useClubActivity";

type Assets = { src: string; title?: string; captions?: string | null; storyboard?: string };

// Grabación del club con el reproductor oficial (el del visor de cursos): HLS, velocidades,
// subtítulos, miniaturas al pasar por la barra y retomar donde te quedaste. Pide las URLs
// firmadas al abrirse (sólo miembros). Sin `video.id` no hay analítica de cursos.
export function ClubVideo({ srcUrl, poster }: { srcUrl: string; poster?: string | null }) {
  const [assets, setAssets] = useState<Assets | null>(null);
  const [error, setError] = useState<string | null>(null);
  // Actividad del club: play real y segundos vistos, por latidos a `/comunidad/:slug/actividad`.
  const [, clubSlug = null, recordingId = null] = srcUrl.match(/^\/comunidad\/([^/]+)\/grabacion\/([a-f0-9]{24})$/) ?? [];
  const onVideoRef = useRecordingActivity(clubSlug, recordingId);

  useEffect(() => {
    let vivo = true;
    setAssets(null);
    fetch(srcUrl)
      .then((r) => (r.ok ? (r.json() as Promise<Assets>) : Promise.reject()))
      .then((a) => vivo && setAssets(a))
      .catch(() => vivo && setError("No pudimos abrir esta grabación."));
    return () => {
      vivo = false;
    };
  }, [srcUrl]);

  if (error) return <p className="px-4 py-6 text-sm text-[#F08A80]">{error}</p>;
  // Mientras llegan las URLs, el póster ocupa el lugar para que no brinque la página.
  if (!assets) {
    return (
      <div
        className="aspect-video w-full bg-black bg-cover bg-center"
        style={poster ? { backgroundImage: `url(${poster})` } : undefined}
      />
    );
  }
  // El slug sólo sirve para recordar dónde te quedaste (localStorage) en ESTA grabación.
  const slug = `grabacion-${srcUrl.split("/").pop()}`;
  return (
    <div className="bg-black">
      <VideoPlayer
        video={{ m3u8: assets.src, title: assets.title }}
        slug={slug}
        poster={poster ?? undefined}
        captionsUrl={assets.captions ?? undefined}
        storyboardUrl={assets.storyboard}
        onVideoRef={onVideoRef}
        embedded
      />
    </div>
  );
}

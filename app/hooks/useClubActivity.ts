// Latidos de actividad del club hacia `/comunidad/:slug/actividad`: reproducción de grabaciones
// (play real + segundos vistos) y permanencia en la llamada. Siempre con `fetch`/`sendBeacon`
// directo: nunca un `useFetcher`, para no revalidar la página ni tocar el de la sala.
import { useCallback, useEffect, useRef } from "react";

const RECORDING_BEAT_MS = 30_000;
const CALL_BEAT_MS = 60_000;

type Beat = { kind: "recording_play"; ref: string; hit?: boolean; seconds?: number } | { kind: "call_join"; hit?: boolean; seconds?: number };

/** Manda un latido. `last`: la página se va o el componente se desmonta, así que va por beacon. */
function send(slug: string, beat: Beat, last = false) {
  const url = `/comunidad/${slug}/actividad`;
  const body = JSON.stringify(beat);
  try {
    if (last && typeof navigator.sendBeacon === "function" && navigator.sendBeacon(url, body)) return;
    void fetch(url, { method: "POST", body, keepalive: true, headers: { "Content-Type": "text/plain" } }).catch(() => {});
  } catch {
    // La analítica nunca rompe el reproductor ni la sala.
  }
}

/**
 * Grabación: cuenta un play la primera vez que el video avanza de verdad y acumula los segundos
 * con el video corriendo (reloj de pared, no posición: adelantar la barra no suma). Devuelve el
 * callback que recibe el `<video>` (`onVideoRef` del reproductor).
 */
export function useRecordingActivity(slug: string | null, recordingId: string | null) {
  const el = useRef<HTMLVideoElement | null>(null);
  const state = useRef({ played: false, pending: 0, lastTick: 0 });

  const flush = useCallback(
    (last = false) => {
      if (!slug || !recordingId) return;
      const s = state.current;
      const seconds = Math.floor(s.pending);
      if (seconds < 1) return;
      s.pending -= seconds;
      send(slug, { kind: "recording_play", ref: recordingId, seconds }, last);
    },
    [slug, recordingId]
  );

  useEffect(() => {
    if (!slug || !recordingId) return;
    const s = state.current;
    s.played = false; s.pending = 0; s.lastTick = 0;
    // Cada segundo: si el video corre, suma lo que pasó desde el tic anterior (máx. 2 s por tic,
    // para que una pestaña dormida no regale tiempo).
    const tick = window.setInterval(() => {
      const v = el.current;
      const now = Date.now();
      const running = !!v && !v.paused && !v.ended && v.readyState > 2;
      if (running) {
        if (!s.played) {
          s.played = true;
          send(slug, { kind: "recording_play", ref: recordingId, hit: true });
        }
        if (s.lastTick) s.pending += Math.min(2, (now - s.lastTick) / 1000);
      }
      s.lastTick = running ? now : 0;
    }, 1000);
    const beat = window.setInterval(() => flush(), RECORDING_BEAT_MS);
    const onHide = () => { if (document.visibilityState === "hidden") flush(true); };
    const onPageHide = () => flush(true);
    document.addEventListener("visibilitychange", onHide);
    window.addEventListener("pagehide", onPageHide);
    return () => {
      window.clearInterval(tick);
      window.clearInterval(beat);
      document.removeEventListener("visibilitychange", onHide);
      window.removeEventListener("pagehide", onPageHide);
      flush(true);
    };
  }, [slug, recordingId, flush]);

  return useCallback((video: HTMLVideoElement | null) => {
    el.current = video;
  }, []);
}

/**
 * Llamada: `joined` pasa a true cuando la sala ya cargó. Cuenta la entrada una vez y late cada
 * minuto con el tiempo de reloj transcurrido mientras la sala siga montada.
 */
export function useCallActivity(slug: string, joined: boolean) {
  useEffect(() => {
    if (!joined) return;
    let last = Date.now();
    send(slug, { kind: "call_join", hit: true });
    const beat = (final = false) => {
      const now = Date.now();
      const seconds = Math.floor((now - last) / 1000);
      if (seconds < 1) return;
      last += seconds * 1000;
      send(slug, { kind: "call_join", seconds }, final);
    };
    const timer = window.setInterval(() => beat(), CALL_BEAT_MS);
    const onPageHide = () => beat(true);
    window.addEventListener("pagehide", onPageHide);
    return () => {
      window.clearInterval(timer);
      window.removeEventListener("pagehide", onPageHide);
      beat(true);
    };
  }, [slug, joined]);
}

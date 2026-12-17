// TURN/TLS de la caja principal de salas (9-dic-2026).
//
// Para quien está en una red que sólo deja salir por el 443 (corporativas, hoteles): el TURN
// embebido de LiveKit de la caja principal (`call-espera-prueba`) escucha en el 443 PÚBLICO del
// fierro B (`expose-raw` con `public_port: 443`; sólo una caja por fierro puede tenerlo).
// Dominio `turn.fixtergeek.com` → 51.91.75.231. El certificado lo emite y renueva acme.sh en el
// fierro A (DNS-01 en Route 53) y su `--reloadcmd` (`/root/fixter-turn-push.sh`) lo manda a
// `POST /api/call-turn`. Aquí se guarda cifrado y el job horario lo aplica a la caja SÓLO cuando
// está vacía (aplicarlo reinicia el SFU). Runbook: sandbox-host `templates/fixter-call-svc/DEPLOY.md`.
import crypto from "node:crypto";
import {
  api,
  exec,
  listBoxes,
  setVaultSecret,
  MAIN_ROOMS_BOX,
  TENANT_TOKEN_KEY,
  vaultSecret,
} from "./call-boxes.server";
import { mainRoomBox } from "./call-room-boxes.server";

export const TURN_DOMAIN = "turn.fixtergeek.com";
export const TURN_KEYS = {
  cert: "turn.cert",
  key: "turn.key",
  push: "turn.pushToken",
  applied: "turn.applied",
} as const;

export const certHash = (cert: string) =>
  crypto.createHash("sha256").update(cert.trim()).digest("hex");

/** El Bearer del push de acme.sh, comparado en tiempo constante. */
export async function pushAllowed(
  authorization: string | null,
): Promise<boolean> {
  const given = (authorization ?? "").replace(/^Bearer\s+/i, "").trim();
  const want = await vaultSecret(TURN_KEYS.push);
  if (!given || !want) return false;
  const a = crypto.createHash("sha256").update(given).digest();
  const b = crypto.createHash("sha256").update(want).digest();
  return crypto.timingSafeEqual(a, b);
}

const PEM_CERT = /-----BEGIN CERTIFICATE-----[\s\S]+-----END CERTIFICATE-----/;
const PEM_KEY =
  /-----BEGIN (EC |RSA )?PRIVATE KEY-----[\s\S]+-----END (EC |RSA )?PRIVATE KEY-----/;

export async function saveTurnCert(body: {
  domain?: string;
  cert?: string;
  key?: string;
}) {
  if (body.domain !== TURN_DOMAIN)
    return { ok: false as const, error: `dominio distinto de ${TURN_DOMAIN}` };
  if (
    !body.cert ||
    !PEM_CERT.test(body.cert) ||
    !body.key ||
    !PEM_KEY.test(body.key)
  )
    return { ok: false as const, error: "cert o key no son PEM" };
  const c = await setVaultSecret(
    TURN_KEYS.cert,
    body.cert,
    "acme.sh (fierro A)",
  );
  if (!c.ok) return c;
  const k = await setVaultSecret(TURN_KEYS.key, body.key, "acme.sh (fierro A)");
  if (!k.ok) return k;
  return { ok: true as const, hash: certHash(body.cert) };
}

/** Personas en la caja principal; `null` si no contestó (entonces no se toca). */
async function mainParticipants(): Promise<number | null> {
  const box = mainRoomBox();
  if (!box) return null;
  try {
    const r = await fetch(`${box.baseUrl}/limits`, {
      headers: { Authorization: `Bearer ${box.token}` },
      signal: AbortSignal.timeout(20_000),
    });
    const j = (await r.json()) as {
      usage?: { participants?: unknown };
      participants?: unknown;
    };
    const n = j.usage?.participants ?? j.participants;
    return typeof n === "number" ? n : null;
  } catch {
    return null;
  }
}

export type TurnDeps = {
  participants: () => Promise<number | null>;
  read: (key: string) => Promise<string | null>;
  write: (key: string, value: string) => Promise<unknown>;
  apply: (
    env: Record<string, string>,
  ) => Promise<{ ok: boolean; error?: string }>;
};

/**
 * Aplica el certificado guardado a la caja principal si es nuevo y la caja está vacía.
 * Contesta qué hizo; lo llama el job horario (`call_boxes_reap`).
 */
export async function applyMainTurn(
  deps: TurnDeps = realDeps(),
): Promise<string> {
  const [cert, key, applied] = await Promise.all([
    deps.read(TURN_KEYS.cert),
    deps.read(TURN_KEYS.key),
    deps.read(TURN_KEYS.applied),
  ]);
  if (!cert || !key) return "sin certificado";
  const hash = certHash(cert);
  if (applied === hash) return "ya aplicado";
  const n = await deps.participants();
  if (n === null) return "la caja no dijo cuánta gente hay";
  if (n > 0) return `hay ${n} personas: espero`;
  const r = await deps.apply({
    TURN_DOMAIN,
    TURN_CERT_B64: Buffer.from(cert.trim() + "\n").toString("base64"),
    TURN_KEY_B64: Buffer.from(key.trim() + "\n").toString("base64"),
  });
  if (!r.ok) return `no se aplicó: ${r.error ?? "?"}`;
  await deps.write(TURN_KEYS.applied, hash);
  return "aplicado";
}

function realDeps(): TurnDeps {
  return {
    participants: mainParticipants,
    read: vaultSecret,
    write: (k, v) => setVaultSecret(k, v, "job call_boxes_reap"),
    apply: applyToMainBox,
  };
}

/** Conserva el env de la caja tal cual, le suma el TURN, abre el 443 y reinicia el servicio. */
async function applyToMainBox(
  turn: Record<string, string>,
): Promise<{ ok: boolean; error?: string }> {
  const token = await vaultSecret(TENANT_TOKEN_KEY);
  if (!token) return { ok: false, error: "sin token de cajas" };
  const box = (await listBoxes(token)).find((b) => b.name === MAIN_ROOMS_BOX);
  if (!box) return { ok: false, error: `no encontré ${MAIN_ROOMS_BOX}` };
  const sid = box.sandboxId;
  if (box.status !== "running")
    await api(token, "POST", `/v1/sandbox/${sid}/resume`, undefined, 60_000);

  const env: Record<string, string> = {};
  for (const line of (
    await exec(token, sid, "cat /etc/livekit-runtime/.env")
  ).split("\n")) {
    const m = /^([A-Z_][A-Z0-9_]*)=(.*)$/.exec(line.trim());
    if (m) env[m[1]] = m[2];
  }
  if (!env.LK_API_SECRET || !env.ADMIN_TOKEN || !env.NODE_PORT)
    return { ok: false, error: "no pude leer el env de la caja" };

  const raw = await api(token, "POST", `/v1/sandbox/${sid}/expose-raw`, {
    port: 443,
    protocol: "tcp",
    public_port: 443,
  });
  if (!raw.ok)
    return {
      ok: false,
      error: `el 443 no se abrió (${raw.status}: ${String(raw.json?.error ?? "")})`,
    };

  const st = await api(
    token,
    "POST",
    `/v1/sandbox/${sid}/agent/start`,
    {
      unit: "livekit-runtime",
      envFile: "/etc/livekit-runtime/.env",
      port: 8088,
      healthPath: "/health",
      timeoutSeconds: 60,
      env: { ...env, ...turn },
    },
    90_000,
  );
  if (!st.ok) return { ok: false, error: `agent/start ${st.status}` };
  for (let i = 0; i < 12; i++) {
    await new Promise((r) => setTimeout(r, 5_000));
    if (
      (
        await exec(token, sid, "curl -s -m 5 http://127.0.0.1:8088/health")
      ).includes('"sfu":true')
    )
      return { ok: true };
  }
  return { ok: false, error: "el servidor no levantó tras aplicar el TURN" };
}

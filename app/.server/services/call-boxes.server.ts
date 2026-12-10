// Cajas de llamadas bajo demanda (9-dic-2026).
//
// FixterGeek levanta y tira SUS cajas (`fixter-call-svc`, dueño `fixter-calls`) por el router de
// sandbox-host con un token de INQUILINO: el router le fuerza el dueño, sólo le deja esa plantilla y
// le pone topes (ver sandbox-host `cmd/sandbox-router/tenant.go`). El token de plataforma nunca pasa
// por aquí. El token vive cifrado en `VaultSecret` (`boxes.tenantToken`) y se pega en /admin/ajustes.
//
// Una caja nueva es copia de una que ya funciona (la «fuente» de su tipo): se lee su env, se queda
// sólo lo de la lista blanca (plan, prefijo, llaves de subida HLS…) y se le generan secretos propios.
// Nunca hereda las llaves RTMP del club ni su dominio propio. Conectividad igual que el huddle de
// Ghosty Teams (`ghosty-studio/app/lib/runtime/huddle-box.server.ts`): UDP + respaldo ICE por TCP
// (7881, port-preserving) y `PUBLIC_WS_URL` explícito. Las automáticas no llevan TURN: el TURN
// embebido de LiveKit sólo sirve a su caja y el 443 del fierro B es uno solo. Lo tiene la principal
// (`call-turn.server.ts`).
//
// Mismos pasos que `sandbox-host/scripts/create_fixter_call_box.sh`, sin SSH:
//   create → esperar running → expose-raw 7882/udp (NODE_PORT) → expose 8088 y 7880 → agent/start → /health.
import crypto from "node:crypto";
import { db } from "~/.server/db";
import {
  decryptSecret,
  encryptSecret,
  vaultIsConfigured,
} from "~/.server/live/secret-vault.server";

export type BoxKind = "tx" | "rooms";

/**
 * API pública del router (Caddy del fierro A → :8079). La caja de la app no puede usar el bridge
 * (`172.20.0.1:8079`): el firewall de las cajas sólo les deja el 80/443 y el mesh.
 */
const ROUTER_URL = (
  process.env.SANDBOX_ROUTER_URL || "https://ns3140187.ip-54-38-94.eu"
).replace(/\/$/, "");

/** Último motivo por el que no nació una caja, por tipo (para el admin). */
export const lastBoxError = new Map<BoxKind, { at: Date; error: string }>();
/** En qué paso va la caja que está naciendo, por tipo (para el admin). */
export const boxStep = new Map<BoxKind, { at: Date; step: string }>();
const step = (kind: BoxKind, s: string) => {
  boxStep.set(kind, { at: new Date(), step: s });
  console.log(`[cajas] ${kind}: ${s}`);
};
const OWNER = "fixter-calls";
/** Nombre de la caja cuyo env se copia, por tipo. */
export const SOURCE: Record<BoxKind, string> = {
  tx: "call-tx-1",
  rooms: "call-espera-prueba",
};
/** Sólo esto viaja de la caja fuente a la nueva. Lo demás (RTMP, dominio, TURN, ids) es de cada caja. */
export const CLONE_ENV =
  /^(LK_API_KEY|BOX_(PLAN|MAX_[A-Z_]+|ALLOW_LIVE|ROOM_PREFIX|SKIN|STORE_PATH)|REC_DIR|REC_MIN_FREE_GB|LOCK_TOKEN|TZ|HLS_[A-Z_]+|STORAGE_[A-Z_]+|TIGRIS_[A-Z_]+|AWS_[A-Z_]+|WHISPER_[A-Z_]+|WAIT_MUSIC_PATH)$/;
const SIZE = { vcpus: 8, memoryMb: 8192, diskMb: 20480, idleSeconds: 300 };
/** Un candado más viejo que esto es de un intento que murió. */
const PROVISION_STALE_MS = 8 * 60_000;

// ── Secretos sueltos en la bóveda ─────────────────────────────────────────────
export const TENANT_TOKEN_KEY = "boxes.tenantToken";

export async function setVaultSecret(key: string, value: string, by: string) {
  if (!vaultIsConfigured())
    return {
      ok: false as const,
      error: "Falta STREAM_KEYS_MASTER: no hay con qué cifrar",
    };
  const valueEnc = new Uint8Array(encryptSecret(value.trim()));
  await db.vaultSecret.upsert({
    where: { key },
    create: { key, valueEnc, updatedBy: by },
    update: { valueEnc, updatedBy: by },
  });
  return { ok: true as const };
}

export async function vaultSecret(key: string): Promise<string | null> {
  const row = await db.vaultSecret
    .findUnique({ where: { key } })
    .catch(() => null);
  if (!row) return null;
  // Dejado en claro por un operador (sin la llave maestra a mano): se cifra ya y se borra el claro.
  if (row.valuePlain) {
    const plain = row.valuePlain;
    if (vaultIsConfigured()) {
      await db.vaultSecret
        .update({
          where: { key },
          data: {
            valueEnc: new Uint8Array(encryptSecret(plain)),
            valuePlain: null,
          },
        })
        .then(() => console.log(`[cajas] ${key} quedó cifrado en la bóveda`))
        .catch((e) =>
          console.error(
            `[cajas] no pude cifrar ${key}:`,
            e instanceof Error ? e.message : e,
          ),
        );
    }
    return plain;
  }
  if (!row.valueEnc) return null;
  try {
    return decryptSecret(row.valueEnc);
  } catch {
    console.error(`[cajas] no pude descifrar ${key}`);
    return null;
  }
}

export async function tenantConfigured(): Promise<{
  configured: boolean;
  updatedBy: string | null;
  updatedAt: Date | null;
}> {
  const row = await db.vaultSecret
    .findUnique({
      where: { key: TENANT_TOKEN_KEY },
      select: { updatedBy: true, updatedAt: true },
    })
    .catch(() => null);
  return {
    configured: !!row,
    updatedBy: row?.updatedBy ?? null,
    updatedAt: row?.updatedAt ?? null,
  };
}

// ── Cliente del router (token de inquilino) ───────────────────────────────────
type Api = {
  ok: boolean;
  status: number;
  json: Record<string, unknown> | null;
};
let lastApiError = "";

export async function api(
  token: string,
  method: string,
  path: string,
  body?: unknown,
  timeoutMs = 30_000,
): Promise<Api> {
  try {
    const res = await fetch(`${ROUTER_URL}${path}`, {
      method,
      headers: {
        Authorization: `Bearer ${token}`,
        "X-Easybits-Owner": OWNER,
        ...(body === undefined ? {} : { "Content-Type": "application/json" }),
      },
      ...(body === undefined ? {} : { body: JSON.stringify(body) }),
      signal: AbortSignal.timeout(timeoutMs),
    });
    const json = ((await res.json().catch(() => null)) ?? null) as Record<
      string,
      unknown
    > | null;
    return { ok: res.ok, status: res.status, json };
  } catch (e) {
    const cause =
      e instanceof Error && e.cause
        ? ` (${String((e.cause as Error).message ?? e.cause)})`
        : "";
    console.error(
      `[cajas] ${method} ${path} no contestó:`,
      e instanceof Error ? e.message + cause : e,
    );
    lastApiError = `${method} ${path}: ${e instanceof Error ? e.message + cause : String(e)}`;
    return { ok: false, status: 502, json: null };
  }
}

const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

export async function exec(
  token: string,
  sid: string,
  command: string,
): Promise<string> {
  const r = await api(
    token,
    "POST",
    `/v1/sandbox/${sid}/exec`,
    { command, timeoutSeconds: 40 },
    60_000,
  );
  return typeof r.json?.stdout === "string" ? r.json.stdout : "";
}

/** `KEY=valor` por renglón → objeto, quedándose sólo con lo que pasa `keep`. */
export function parseEnv(
  text: string,
  keep: RegExp = CLONE_ENV,
): Record<string, string> {
  const out: Record<string, string> = {};
  for (const line of text.split("\n")) {
    const m = /^([A-Z_][A-Z0-9_]*)=(.*)$/.exec(line.trim());
    if (m && keep.test(m[1])) out[m[1]] = m[2];
  }
  return out;
}

const rand = () => crypto.randomBytes(30).toString("base64url").slice(0, 40);

/** URL pública del puerto 8088 de una caja: `sb_<uuid>` → `https://sb-<uuid>-8088.sandboxes.easybits.cloud`. */
export const boxUrlOf = (sandboxId: string) =>
  `https://sb-${sandboxId.replace(/^sb_/, "")}-8088.sandboxes.easybits.cloud`;

type ListedBox = {
  sandboxId: string;
  name?: string;
  status?: string;
  template?: string;
};

export async function listBoxes(token: string): Promise<ListedBox[]> {
  const r = await api(token, "GET", "/v1/sandbox");
  const arr = Array.isArray(r.json)
    ? r.json
    : Array.isArray((r.json as { sandboxes?: unknown })?.sandboxes)
      ? (r.json as { sandboxes: unknown[] }).sandboxes
      : [];
  return (arr as ListedBox[]).filter((b) => typeof b?.sandboxId === "string");
}

export type NewBox = {
  sandboxId: string;
  url: string;
  adminToken: string;
  ticketSecret: string;
  name: string;
};

/**
 * Levanta una caja nueva del tipo pedido, copia de su fuente. Tarda ~1–2 min. Si algo sale mal la
 * tira (no deja cajas a medias) y contesta el motivo.
 */
export async function createCallBox(
  kind: BoxKind,
): Promise<{ ok: true; box: NewBox } | { ok: false; error: string }> {
  const r = await createCallBoxOnce(kind).catch((e) => ({
    ok: false as const,
    error: `excepción: ${e instanceof Error ? e.message : String(e)}`,
  }));
  boxStep.delete(kind);
  if (r.ok) lastBoxError.delete(kind);
  else lastBoxError.set(kind, { at: new Date(), error: r.error });
  return r;
}

async function createCallBoxOnce(
  kind: BoxKind,
): Promise<{ ok: true; box: NewBox } | { ok: false; error: string }> {
  const token = await vaultSecret(TENANT_TOKEN_KEY);
  if (!token)
    return { ok: false, error: "falta el token de cajas en /admin/ajustes" };

  step(kind, `preguntando al router (${ROUTER_URL})`);
  const listed = await api(token, "GET", "/v1/sandbox");
  if (!listed.ok)
    return {
      ok: false,
      error: `el router no contestó (${listed.status}: ${String(listed.json?.error ?? lastApiError)})`,
    };
  const source = (await listBoxes(token)).find((b) => b.name === SOURCE[kind]);
  if (!source)
    return { ok: false, error: `no encontré la caja fuente ${SOURCE[kind]}` };
  // Duerme casi siempre: se despierta para leerle el env (~0.2 s; si ya estaba despierta no pasa nada).
  step(kind, `leyendo la caja fuente ${SOURCE[kind]}`);
  if (source.status !== "running") {
    await api(
      token,
      "POST",
      `/v1/sandbox/${source.sandboxId}/resume`,
      undefined,
      60_000,
    );
    await sleep(3_000);
  }
  const base = parseEnv(
    await exec(token, source.sandboxId, "cat /etc/livekit-runtime/.env"),
  );
  if (!base.LK_API_KEY || !base.HLS_BUCKET)
    return { ok: false, error: `no pude leer el env de ${SOURCE[kind]}` };

  step(kind, "creando la caja");
  const name = `call-auto-${kind === "tx" ? "tx" : "salas"}-${crypto.randomBytes(3).toString("hex")}`;
  const created = await api(
    token,
    "POST",
    "/v1/sandbox",
    {
      template: "fixter-call-svc",
      name,
      vcpus: SIZE.vcpus,
      memoryMb: SIZE.memoryMb,
      diskMb: SIZE.diskMb,
      persistent: true,
      protected: false,
      suspendOnIdle: true,
      timeoutSeconds: SIZE.idleSeconds,
      // Las cajas de llamadas viven en el fierro B (preferencia, no obligación).
      metadata: { placement: "box-b", product: "fixtergeek", kind },
    },
    120_000,
  );
  const sid =
    typeof created.json?.sandboxId === "string" ? created.json.sandboxId : null;
  if (!sid)
    return {
      ok: false,
      error: `el router no creó la caja (${created.status}: ${String(created.json?.error ?? "")})`,
    };

  const fail = async (why: string) => {
    await api(token, "DELETE", `/v1/sandbox/${sid}`).catch(() => null);
    console.error(`[cajas] ${name} nació mal y se tiró: ${why}`);
    return { ok: false as const, error: why };
  };

  step(kind, `esperando a que arranque ${sid}`);
  for (let i = 0; i < 60; i++) {
    const st = await api(token, "GET", `/v1/sandbox/${sid}`);
    if (st.json?.status === "running") break;
    if (i === 59) return fail("la caja no arrancó");
    await sleep(2_000);
  }
  step(kind, "abriendo puertos");
  const raw = await api(token, "POST", `/v1/sandbox/${sid}/expose-raw`, {
    port: 7882,
    protocol: "udp",
  });
  const nodePort = raw.json?.hostPort;
  if (!nodePort) return fail("no se abrió el puerto de medios (udp)");
  // Respaldo ICE por TCP (quien tiene UDP bloqueado): port-preserving como el UDP.
  const tcp = await api(token, "POST", `/v1/sandbox/${sid}/expose-raw`, {
    port: 7881,
    protocol: "tcp",
  });
  const tcpPort = tcp.json?.hostPort;
  if (!tcpPort) return fail("no se abrió el puerto de respaldo (tcp)");
  for (const port of [8088, 7880])
    await api(token, "POST", `/v1/sandbox/${sid}/expose`, { port });

  const adminToken = rand(),
    ticketSecret = rand();
  const env = {
    ...base,
    LK_API_SECRET: rand(),
    ADMIN_TOKEN: adminToken,
    EVENT_TICKET_SECRET: ticketSecret,
    BOX_OWNER_KEY: rand(),
    NODE_PORT: String(nodePort),
    LK_TCP_PORT: String(tcpPort),
    // La URL del SFU la dice el servidor (ver `server.mjs`): explícita, no adivinada desde el host.
    PUBLIC_WS_URL: `wss://sb-${sid.replace(/^sb_/, "")}-7880.sandboxes.easybits.cloud`,
  };
  await api(
    token,
    "POST",
    `/v1/sandbox/${sid}/agent/start`,
    {
      unit: "livekit-runtime",
      envFile: "/etc/livekit-runtime/.env",
      port: 8088,
      healthPath: "/health",
      timeoutSeconds: 60,
      env,
    },
    90_000,
  );

  step(kind, "esperando a que levante el servidor de la sala");
  let healthy = false;
  for (let i = 0; i < 12 && !healthy; i++) {
    await sleep(5_000);
    healthy = (
      await exec(token, sid, "curl -s -m 5 http://127.0.0.1:8088/health")
    ).includes('"sfu":true');
  }
  if (!healthy) return fail("el servidor de la sala no levantó");
  console.log(`[cajas] ${name} (${sid}) lista`);
  return {
    ok: true,
    box: { sandboxId: sid, url: boxUrlOf(sid), adminToken, ticketSecret, name },
  };
}

/** Tira una caja que nació sola. Sólo cajas `call-auto-*`: las de siempre no se tocan. */
export async function destroyCallBox(sandboxId: string): Promise<boolean> {
  const token = await vaultSecret(TENANT_TOKEN_KEY);
  if (!token) return false;
  const box = await api(token, "GET", `/v1/sandbox/${sandboxId}`);
  if (!String(box.json?.name ?? "").startsWith("call-auto-")) {
    console.error(`[cajas] ${sandboxId} no es automática; no se tira`);
    return false;
  }
  const r = await api(token, "DELETE", `/v1/sandbox/${sandboxId}`);
  return r.ok || r.status === 404;
}

// ── Candado: una sola caja de cada tipo naciendo a la vez ─────────────────────
const inFlight = new Map<BoxKind, Promise<unknown>>();

/**
 * Corre `job` si nadie más está levantando una caja de este tipo (en esta instancia ni en otra).
 * Contesta `false` si ya había una naciendo: quien llama espera a que aparezca.
 */
export async function withProvisionLock(
  kind: BoxKind,
  job: () => Promise<void>,
): Promise<boolean> {
  if (inFlight.has(kind)) return false;
  const stale = new Date(Date.now() - PROVISION_STALE_MS);
  await db.callBoxProvision
    .deleteMany({ where: { kind, startedAt: { lt: stale } } })
    .catch(() => null);
  try {
    await db.callBoxProvision.create({ data: { kind } });
  } catch {
    return false; // otra instancia la está levantando
  }
  const p = job()
    .catch((e) =>
      console.error(
        `[cajas] falló levantar ${kind}:`,
        e instanceof Error ? e.message : e,
      ),
    )
    .finally(async () => {
      inFlight.delete(kind);
      await db.callBoxProvision
        .deleteMany({ where: { kind } })
        .catch(() => null);
    });
  inFlight.set(kind, p);
  return true;
}

/** Hay una caja de este tipo naciendo ahora (en cualquier instancia). */
export async function provisioning(kind: BoxKind): Promise<boolean> {
  const row = await db.callBoxProvision
    .findUnique({ where: { kind } })
    .catch(() => null);
  return !!row && Date.now() - row.startedAt.getTime() < PROVISION_STALE_MS;
}

/** Espera hasta `ms` a que termine la caja de este tipo que está naciendo. */
export async function waitProvision(kind: BoxKind, ms: number): Promise<void> {
  const until = Date.now() + ms;
  while (Date.now() < until && (await provisioning(kind))) await sleep(3_000);
}

export const encSecret = (plain: string) =>
  new Uint8Array(encryptSecret(plain));

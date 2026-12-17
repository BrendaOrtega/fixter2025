// Crea o refresca la golden box `call-golden` (17-dic-2026). Ver docs/cajas/call-golden.md.
//
//   npx tsx --env-file=.env --env-file=<con STREAM_KEYS_MASTER> scripts/cajas/golden-box.ts [--from call-espera-prueba]
//
// 1. Lee el env de la caja `--from` (mismo flujo que createCallBox: resume si duerme + cat del .env),
//    quedándose sólo con lo que pasa CLONE_ENV.
// 2. Si no existe `call-golden`, la crea chica y persistente; si existe, la despierta.
// 3. Le escribe ese env en /etc/livekit-runtime/.env y lo vuelve a leer para comprobarlo.
// 4. Guarda el env cifrado en la bóveda (`boxes.baseEnv`) y suspende `call-golden`.
// Nunca toca otra caja más que para leerle el env a `--from`.
import {
  api,
  BASE_ENV_KEY,
  exec,
  GOLDEN_BOX,
  listBoxes,
  parseEnv,
  setVaultSecret,
  TENANT_TOKEN_KEY,
  usableEnv,
  vaultSecret,
} from "~/.server/services/call-boxes.server";

const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));
const ENV_PATH = "/etc/livekit-runtime/.env";
// Lo mínimo razonable: la golden no atiende llamadas, sólo guarda su env.
const GOLDEN_SIZE = { vcpus: 1, memoryMb: 1024 };

async function readEnvOf(token: string, box: { sandboxId: string; status?: string }) {
  if (box.status !== "running") {
    await api(token, "POST", `/v1/sandbox/${box.sandboxId}/resume`, undefined, 60_000);
    await sleep(3_000);
  }
  return parseEnv(await exec(token, box.sandboxId, `cat ${ENV_PATH}`));
}

async function main() {
  const fromIdx = process.argv.indexOf("--from");
  const from = fromIdx > 0 ? process.argv[fromIdx + 1] : "call-espera-prueba";
  const token = await vaultSecret(TENANT_TOKEN_KEY);
  if (!token) throw new Error("falta boxes.tenantToken en la bóveda");

  const boxes = await listBoxes(token);
  const source = boxes.find((b) => b.name === from);
  if (!source) throw new Error(`no existe ${from}`);
  const env = await readEnvOf(token, source);
  if (!usableEnv(env)) throw new Error(`no pude leer el env de ${from}`);
  console.log(`env de ${from}: ${Object.keys(env).length} llaves (${Object.keys(env).sort().join(", ")})`);

  let golden = boxes.find((b) => b.name === GOLDEN_BOX);
  let sid = golden?.sandboxId;
  if (!sid) {
    const created = await api(
      token,
      "POST",
      "/v1/sandbox",
      {
        template: "fixter-call-svc",
        name: GOLDEN_BOX,
        vcpus: GOLDEN_SIZE.vcpus,
        memoryMb: GOLDEN_SIZE.memoryMb,
        persistent: true,
        // El router no deja a un inquilino crear cajas protegidas (tenant.go).
        protected: false,
        suspendOnIdle: true,
        timeoutSeconds: 300,
        metadata: { placement: "box-b", product: "fixtergeek", kind: "golden", note: "fuente de env de las cajas de llamadas: NO BORRAR" },
      },
      120_000,
    );
    sid = typeof created.json?.sandboxId === "string" ? created.json.sandboxId : undefined;
    if (!sid) throw new Error(`el router no creó la golden (${created.status}: ${String(created.json?.error ?? "")})`);
    console.log(`creada ${GOLDEN_BOX} = ${sid}`);
  } else if (golden?.status !== "running") {
    await api(token, "POST", `/v1/sandbox/${sid}/resume`, undefined, 60_000);
  }
  for (let i = 0; ; i++) {
    const st = await api(token, "GET", `/v1/sandbox/${sid}`);
    if (st.json?.status === "running") break;
    if (i === 60) throw new Error(`${GOLDEN_BOX} no arrancó`);
    await sleep(2_000);
  }

  const content = Object.entries(env).map(([k, v]) => `${k}=${v}`).join("\n") + "\n";
  const w = await api(token, "POST", `/v1/sandbox/${sid}/files/write`, { path: ENV_PATH, content });
  if (!w.ok) throw new Error(`no pude escribir el env (${w.status}: ${String(w.json?.error ?? "")})`);
  await exec(token, sid, `chmod 600 ${ENV_PATH}`);
  const back = parseEnv(await exec(token, sid, `cat ${ENV_PATH}`));
  if (JSON.stringify(back) !== JSON.stringify(env)) throw new Error("el env releído de la golden no coincide");
  console.log(`env escrito y comprobado en ${GOLDEN_BOX}`);

  const saved = await setVaultSecret(BASE_ENV_KEY, JSON.stringify({ env, from: GOLDEN_BOX, at: new Date().toISOString() }), "golden-box script");
  console.log(`bóveda ${BASE_ENV_KEY}: ${saved.ok ? "guardado" : saved.error}`);

  const s = await api(token, "POST", `/v1/sandbox/${sid}/suspend`, undefined, 60_000);
  console.log(`suspend ${GOLDEN_BOX}: ${s.status}`);
  const fin = await api(token, "GET", `/v1/sandbox/${sid}`);
  console.log(`${GOLDEN_BOX} ${sid}: ${String(fin.json?.status)}`);
}

main().then(
  () => process.exit(0),
  (e) => {
    console.error(e instanceof Error ? e.message : e);
    process.exit(1);
  },
);

import { describe, expect, it, vi } from "vitest";

vi.mock("~/.server/db", () => ({ db: {} }));

import {
  applyMainTurn,
  certHash,
  TURN_KEYS,
  type TurnDeps,
} from "../call-turn.server";
import { CLONE_ENV } from "../call-boxes.server";

const CERT = "-----BEGIN CERTIFICATE-----\nAAA\n-----END CERTIFICATE-----";
const KEY = "-----BEGIN EC PRIVATE KEY-----\nBBB\n-----END EC PRIVATE KEY-----";

function deps(
  over: Partial<TurnDeps> & { store?: Record<string, string> } = {},
) {
  const store: Record<string, string> = {
    [TURN_KEYS.cert]: CERT,
    [TURN_KEYS.key]: KEY,
    ...over.store,
  };
  const apply = vi.fn(async (_env: Record<string, string>) => ({ ok: true }));
  const d: TurnDeps = {
    participants: async () => 0,
    read: async (k) => store[k] ?? null,
    write: async (k, v) => void (store[k] = v),
    apply,
    ...over,
  };
  return { d, store, apply: (over.apply as typeof apply) ?? apply };
}

describe("applyMainTurn", () => {
  it("aplica un certificado nuevo con la caja vacía y recuerda cuál aplicó", async () => {
    const { d, store, apply } = deps();
    expect(await applyMainTurn(d)).toBe("aplicado");
    const env = apply.mock.calls[0][0] as Record<string, string>;
    expect(env.TURN_DOMAIN).toBe("turn.fixtergeek.com");
    expect(Buffer.from(env.TURN_CERT_B64, "base64").toString()).toContain(
      "BEGIN CERTIFICATE",
    );
    expect(store[TURN_KEYS.applied]).toBe(certHash(CERT));
  });

  it("no reinicia la caja con gente dentro", async () => {
    const { d, apply } = deps({ participants: async () => 3 });
    expect(await applyMainTurn(d)).toMatch(/3 personas/);
    expect(apply).not.toHaveBeenCalled();
  });

  it("no toca la caja si no dice cuánta gente hay", async () => {
    const { d, apply } = deps({ participants: async () => null });
    await applyMainTurn(d);
    expect(apply).not.toHaveBeenCalled();
  });

  it("no reaplica el mismo certificado", async () => {
    const { d, apply } = deps({
      store: { [TURN_KEYS.applied]: certHash(CERT) },
    });
    expect(await applyMainTurn(d)).toBe("ya aplicado");
    expect(apply).not.toHaveBeenCalled();
  });

  it("si falla, no lo marca como aplicado (se reintenta en la siguiente pasada)", async () => {
    const { d, store } = deps({
      apply: vi.fn(async (_env: Record<string, string>) => ({
        ok: false,
        error: "x",
      })),
    });
    expect(await applyMainTurn(d)).toMatch(/no se aplicó/);
    expect(store[TURN_KEYS.applied]).toBeUndefined();
  });

  it("las cajas automáticas nunca heredan el TURN", () => {
    for (const k of ["TURN_DOMAIN", "TURN_CERT_B64", "TURN_KEY_B64"])
      expect(CLONE_ENV.test(k)).toBe(false);
  });
});

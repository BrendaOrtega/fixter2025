// Ajustes operativos en la DB (9-dic-2026): interruptores y valores que se cambian en caliente desde
// /admin/ajustes, sin tocar `secrets.env` ni reiniciar la web. Las envs quedan sólo para secretos.
//
// Patrón: registro tipado en código (llave → esquema zod + valor por defecto + texto para el admin).
//   - Leer: `getSetting(key)` → fila de `AppSetting` validada; sin fila, el valor por defecto. Caché
//     en memoria de TTL corto: un cambio llega a todas las instancias en ≤ TTL.
//   - Escribir: `setSetting(key, value, by)` valida con el mismo esquema, guarda quién y limpia la caché.
//   - Un valor guardado que ya no pasa el esquema (cambió el tipo) no truena: se usa el de por defecto y se avisa.
//   - Migración desde una env vieja (`legacyEnv`): si no hay fila y la env existe, se adopta su valor
//     y se guarda una vez («migración env»). Después la env se borra de `secrets.env`.
import { z } from "zod";
import { db } from "~/.server/db";

type Def<S extends z.ZodTypeAny> = {
  schema: S;
  default: z.infer<S>;
  label: string;
  /** Lo que pasa hoy, en palabras de quien opera: con el interruptor encendido y apagado. */
  help: { on: string; off: string };
  legacyEnv?: () => z.infer<S> | undefined;
};
const def = <S extends z.ZodTypeAny>(d: Def<S>) => d;

export const SETTINGS = {
  "live.selfUpload": def({
    schema: z.boolean(),
    default: false,
    label: "Grabar cada llamada en su propio transmisor",
    help: {
      on: "Encendido: cada «Grabar» usa un transmisor libre y la grabación se guarda en la nube mientras se graba. Varias llamadas pueden grabarse al mismo tiempo.",
      off: "Apagado: la caja de Salas graba como antes, una sola llamada a la vez.",
    },
    legacyEnv: () => (process.env.LIVE_TX_UPLOAD === undefined ? undefined : process.env.LIVE_TX_UPLOAD === "1"),
  }),
  "geekstudio.onSale": def({
    schema: z.boolean(),
    default: false,
    label: "Vender Geek Studio",
    help: {
      on: "Encendido: cualquiera puede comprar Geek Studio y descargar el instalador que pide clave.",
      off: "Apagado: la página dice «Muy pronto», no se cobra y la descarga pública está cerrada. Quien ya compró conserva su plan.",
    },
  }),
} as const;

export type SettingKey = keyof typeof SETTINGS;
export type SettingValue<K extends SettingKey> = z.infer<(typeof SETTINGS)[K]["schema"]>;

const TTL_MS = 15_000;
const cache = new Map<SettingKey, { value: unknown; at: number }>();

export function isSettingKey(k: string): k is SettingKey {
  return Object.prototype.hasOwnProperty.call(SETTINGS, k);
}

export async function getSetting<K extends SettingKey>(key: K): Promise<SettingValue<K>> {
  const hit = cache.get(key);
  if (hit && Date.now() - hit.at < TTL_MS) return hit.value as SettingValue<K>;
  const d = SETTINGS[key] as Def<z.ZodTypeAny>;
  let value: unknown = d.default;
  try {
    const row = await db.appSetting.findUnique({ where: { key } });
    if (row) {
      const parsed = d.schema.safeParse(row.value);
      if (parsed.success) value = parsed.data;
      else console.error(`[ajustes] ${key} guardado no es válido; uso el de por defecto`, parsed.error.issues[0]?.message);
    } else {
      const legacy = d.legacyEnv?.();
      if (legacy !== undefined && d.schema.safeParse(legacy).success) {
        value = legacy;
        await db.appSetting.create({ data: { key, value: legacy as object, updatedBy: "migración env" } }).catch(() => null);
      }
    }
  } catch (e) {
    // Sin DB se sigue con lo último que se supo (o el de por defecto): un ajuste nunca tumba una petición.
    console.error(`[ajustes] no pude leer ${key}:`, e instanceof Error ? e.message : e);
    if (hit) return hit.value as SettingValue<K>;
  }
  cache.set(key, { value, at: Date.now() });
  return value as SettingValue<K>;
}

export async function setSetting<K extends SettingKey>(key: K, value: unknown, by: string): Promise<{ ok: true } | { ok: false; error: string }> {
  const parsed = (SETTINGS[key] as Def<z.ZodTypeAny>).schema.safeParse(value);
  if (!parsed.success) return { ok: false, error: parsed.error.issues[0]?.message ?? "valor inválido" };
  await db.appSetting.upsert({
    where: { key },
    create: { key, value: parsed.data as object, updatedBy: by },
    update: { value: parsed.data as object, updatedBy: by },
  });
  cache.delete(key);
  return { ok: true };
}

/** Para el admin: cada ajuste con su valor vigente y quién lo cambió. */
export async function listSettings() {
  const rows = await db.appSetting.findMany();
  return Promise.all(
    (Object.keys(SETTINGS) as SettingKey[]).map(async (key) => {
      const row = rows.find((r) => r.key === key);
      return { key, label: SETTINGS[key].label, help: SETTINGS[key].help, value: await getSetting(key), default: SETTINGS[key].default, updatedBy: row?.updatedBy ?? null, updatedAt: row?.updatedAt ?? null };
    })
  );
}

/** Sólo pruebas. */
export function clearSettingsCache() {
  cache.clear();
}

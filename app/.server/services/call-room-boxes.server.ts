// Varias cajas de salas, bajo demanda (9-dic-2026).
//
// La caja principal (`CLUB_CALL_BOX_URL`) aguanta un cupo fijo (hoy 100 personas y 5 salas). Cuando
// una sala NUEVA no cabe —contando la gente conectada y lo apartado para las salas recién asignadas—
// se levanta otra caja (`call-boxes.server.ts`) y la sala va ahí. Cada sala vive en una sola caja
// todo el día (`CallRoomAssignment`): ticket, roster, grabador y transmisores le hablan a ESA caja.
// Una caja automática sin salas en 24 h se tira sola.
import { db } from "~/.server/db";
import { decryptSecret } from "~/.server/live/secret-vault.server";
import { createCallBox, destroyCallBox, encSecret, waitProvision, withProvisionLock } from "~/.server/services/call-boxes.server";

export type RoomBox = { id: string | null; name: string; baseUrl: string; token: string; secret: string };

/** Lugares que se apartan para una sala de comunidad (las de En vivo apartan el cupo de su plan). */
export const COMMUNITY_ROOM_NEED = 30;
/** Lo apartado al asignar cuenta este tiempo, mientras la gente llega. */
const RESERVE_MS = 3 * 60 * 60_000;
const IDLE_REAP_MS = 24 * 60 * 60_000;
const TTL_MS = 15_000;

/** La principal, de las envs de siempre. `null` si no está configurada (entonces todo va por gs). */
export function mainRoomBox(env = process.env): RoomBox | null {
  const baseUrl = env.CLUB_CALL_BOX_URL?.trim().replace(/\/$/, "");
  const token = env.CLUB_CALL_BOX_ADMIN_TOKEN?.trim();
  const secret = env.CLUB_CALL_TICKET_SECRET?.trim();
  return baseUrl && token && secret ? { id: null, name: "Principal", baseUrl, token, secret } : null;
}

let cached: { at: number; boxes: RoomBox[] } | null = null;

/** Principal primero y luego las extra encendidas, más viejas primero. */
export async function roomBoxes(): Promise<RoomBox[]> {
  if (cached && Date.now() - cached.at < TTL_MS) return cached.boxes;
  const main = mainRoomBox();
  const rows = await (async () => db.callRoomBox.findMany({ where: { enabled: true }, orderBy: { createdAt: "asc" } }))().catch(() => []);
  const extra = rows.flatMap((r) => {
    try {
      return [{ id: r.id, name: r.name, baseUrl: r.url, token: decryptSecret(r.tokenEnc), secret: decryptSecret(r.secretEnc) }];
    } catch {
      console.error(`[salas] no pude descifrar la caja ${r.name}`);
      return [];
    }
  });
  cached = { at: Date.now(), boxes: [...(main ? [main] : []), ...extra] };
  return cached.boxes;
}

/** La caja donde vive `room` (sin asignar: la principal). No crea nada: para hablarle a una sala ya abierta. */
export async function boxForRoom(room: string): Promise<RoomBox | null> {
  const boxes = await roomBoxes();
  // Sin DB (o sin la tabla) se sigue con la principal: hablarle a una sala nunca truena por esto.
  const a = await (async () => db.callRoomAssignment.findUnique({ where: { room } }))().catch(() => null);
  if (a?.boxId) {
    const b = boxes.find((x) => x.id === a.boxId);
    if (b) return b;
    // Apagada o borrada: sus secretos siguen en la DB para poder hablarle mientras exista.
    const row = await db.callRoomBox.findUnique({ where: { id: a.boxId } }).catch(() => null);
    if (row) {
      try {
        return { id: row.id, name: row.name, baseUrl: row.url, token: decryptSecret(row.tokenEnc), secret: decryptSecret(row.secretEnc) };
      } catch {
        /* cae a la principal */
      }
    }
  }
  return boxes[0] ?? null;
}

type Limits = { maxParticipants: number | null; maxRooms: number | null };
type Usage = { participants: number; rooms: { room: string; participants: number }[] };

/** Lo que reporta la caja (`GET /admin/limits`); `null` si no contestó. */
async function limitsOf(box: RoomBox): Promise<{ limits: Limits; usage: Usage } | null> {
  try {
    const res = await fetch(`${box.baseUrl}/admin/limits`, { headers: { Authorization: `Bearer ${box.token}`, "Cache-Control": "no-store" }, signal: AbortSignal.timeout(8_000) });
    if (!res.ok) return null;
    const j = (await res.json()) as { limits?: Partial<Limits>; usage?: { probeOk?: boolean; participants?: number | null; rooms?: { room: string; participants: number }[] | null } };
    if (!j.usage?.probeOk) return null;
    return {
      limits: { maxParticipants: j.limits?.maxParticipants ?? null, maxRooms: j.limits?.maxRooms ?? null },
      usage: { participants: j.usage.participants ?? 0, rooms: j.usage.rooms ?? [] },
    };
  } catch {
    return null;
  }
}

/**
 * ¿Cabe una sala nueva que aparta `need` lugares? Cuenta la gente conectada y, de las salas recién
 * asignadas a la caja, lo que apartaron menos lo que ya llegó.
 */
export function fits(
  report: { limits: Limits; usage: Usage },
  reserved: { room: string; need: number }[],
  need: number
): boolean {
  const live = new Map(report.usage.rooms.map((r) => [r.room, r.participants]));
  const pending = reserved.reduce((n, r) => n + Math.max(0, r.need - (live.get(r.room) ?? 0)), 0);
  const rooms = new Set([...live.keys(), ...reserved.map((r) => r.room)]).size;
  const { maxParticipants, maxRooms } = report.limits;
  if (maxRooms != null && rooms + 1 > maxRooms) return false;
  if (maxParticipants != null && report.usage.participants + pending + need > maxParticipants) return false;
  return true;
}

async function reservedOn(boxId: string | null, now: number) {
  // `boxId` siempre se escribe (null = la principal), así que la igualdad basta.
  return db.callRoomAssignment
    .findMany({ where: { boxId, createdAt: { gt: new Date(now - RESERVE_MS) } }, select: { room: true, need: true } })
    .catch(() => [] as { room: string; need: number }[]);
}

/** Primera caja donde cabe la sala, o `null`. */
async function pickBox(need: number, now: number): Promise<RoomBox | null> {
  for (const box of await roomBoxes()) {
    const report = await limitsOf(box);
    // La principal que no contesta su ocupación se da por buena (ella cuida su cupo en la puerta):
    // un hipo de red no debe levantar cajas. Una extra que no contesta se salta.
    if (!report) {
      if (box.id === null) return box;
      continue;
    }
    if (fits(report, await reservedOn(box.id, now), need)) return box;
  }
  return null;
}

/**
 * La caja de `room`, asignándola si es su primer ticket. Si no cabe en ninguna, levanta otra y
 * espera a que nazca (~1–2 min). Sin cajas extra posibles, la principal (ella cuida su cupo).
 */
export async function assignRoom(room: string, need: number, now = Date.now()): Promise<RoomBox | null> {
  const existing = await db.callRoomAssignment.findUnique({ where: { room } }).catch(() => null);
  if (existing) return boxForRoom(room);

  let box = await pickBox(need, now);
  if (!box) {
    console.log(`[salas] ${room} (${need} lugares) no cabe en ninguna caja: levanto otra`);
    await provisionRoomBox();
    await waitProvision("rooms", 180_000);
    cached = null;
    box = await pickBox(need, Date.now());
  }
  box ??= (await roomBoxes())[0] ?? null;
  if (!box) return null;
  try {
    await db.callRoomAssignment.create({ data: { room, boxId: box.id, need } });
  } catch {
    return boxForRoom(room); // otra petición la asignó primero
  }
  if (box.id) await db.callRoomBox.update({ where: { id: box.id }, data: { lastUsedAt: new Date() } }).catch(() => null);
  // Si ya no queda lugar para otra sala de comunidad en ninguna caja, la siguiente nace desde ya.
  void (async () => {
    if (!(await pickBox(COMMUNITY_ROOM_NEED, Date.now()))) await provisionRoomBox();
  })().catch(() => null);
  return box;
}

/** Levanta una caja de salas en segundo plano (si no hay otra naciendo). */
export async function provisionRoomBox(): Promise<boolean> {
  return withProvisionLock("rooms", async () => {
    const made = await createCallBox("rooms");
    if (!made.ok) {
      console.error(`[salas] no pude levantar una caja: ${made.error}`);
      return;
    }
    const n = (await db.callRoomBox.count()) + 1;
    await db.callRoomBox.create({
      data: { name: `Salas ${n + 1} (auto)`, url: made.box.url, sandboxId: made.box.sandboxId, tokenEnc: encSecret(made.box.adminToken), secretEnc: encSecret(made.box.ticketSecret), auto: true, lastUsedAt: new Date() },
    });
    cached = null;
  });
}

/** Cajas automáticas sin sala asignada en 24 h: se tiran. Las asignaciones viejas se limpian. */
export async function reapIdleRoomBoxes(now = Date.now()): Promise<number> {
  await db.callRoomAssignment.deleteMany({ where: { createdAt: { lt: new Date(now - 3 * 24 * 60 * 60_000) } } }).catch(() => null);
  const rows = await db.callRoomBox.findMany({ where: { auto: true } });
  let n = 0;
  for (const r of rows) {
    const since = Math.max(r.createdAt.getTime(), r.lastUsedAt?.getTime() ?? 0);
    if (now - since < IDLE_REAP_MS) continue;
    const recent = await db.callRoomAssignment.count({ where: { boxId: r.id, createdAt: { gt: new Date(now - IDLE_REAP_MS) } } });
    if (recent) continue;
    if (r.sandboxId && !(await destroyCallBox(r.sandboxId))) continue;
    await db.callRoomAssignment.deleteMany({ where: { boxId: r.id } });
    await db.callRoomBox.delete({ where: { id: r.id } });
    n++;
  }
  if (n) {
    cached = null;
    console.log(`[salas] tiré ${n} caja(s) automática(s) sin uso`);
  }
  return n;
}

/** Para el admin: sin secretos. */
export function listRoomBoxesForAdmin() {
  return db.callRoomBox.findMany({ orderBy: { createdAt: "asc" }, select: { id: true, name: true, url: true, sandboxId: true, auto: true, enabled: true, lastUsedAt: true, createdAt: true } });
}

/**
 * Offline pass storage and the deterministic matrix renderer.
 *
 * No QR npm package is allowed, so the pass is a 21x21 bit grid derived from a
 * seeded hash of the reservation id. The id is printed under the matrix and is
 * the value staff type (or scan) at the door; the matrix is a visual pass, not
 * a standards-compliant QR code.
 */

export const OFFLINE_PASS_STORAGE_KEY = "resort.offlinePasses.v1";
export const PASS_GRID_SIZE = 21;

const MAX_STORED_PASSES = 25;

export type OfflinePass = {
  reservationId: string;
  title: string;
  propertyName: string;
  createdAt: string;
  /** Signed `hd1:` payload rendered as a real QR code. */
  passToken?: string | null;
  /** ISO expiry of the pass token (24 h after issue). */
  passExpiresAt?: string | null;
  /** Genuinely expired signed token, used only to preview the expired state. */
  expiredPassToken?: string | null;
  /** Rendered matrix seed; kept so older stored passes still render a fallback. */
  seed: string;
};

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null;
}

function safeStorage(): Storage | null {
  try {
    if (typeof window === "undefined") return null;
    return window.localStorage;
  } catch {
    // Private mode or disabled storage must not break the pass view.
    return null;
  }
}

function toOfflinePass(value: unknown): OfflinePass | null {
  if (!isRecord(value)) return null;
  const reservationId = value.reservationId;
  if (typeof reservationId !== "string" || reservationId.length === 0) return null;

  return {
    reservationId,
    title: typeof value.title === "string" && value.title.length > 0 ? value.title : "Reservation",
    propertyName:
      typeof value.propertyName === "string" && value.propertyName.length > 0
        ? value.propertyName
        : "Resort property",
    createdAt: typeof value.createdAt === "string" ? value.createdAt : new Date(0).toISOString(),
    seed:
      typeof value.seed === "string" && value.seed.length > 0 ? value.seed : reservationId,
    passToken: typeof value.passToken === "string" ? value.passToken : null,
    passExpiresAt: typeof value.passExpiresAt === "string" ? value.passExpiresAt : null,
    expiredPassToken: typeof value.expiredPassToken === "string" ? value.expiredPassToken : null,
  };
}

export function readOfflinePasses(): OfflinePass[] {
  const storage = safeStorage();
  if (!storage) return [];
  try {
    const raw = storage.getItem(OFFLINE_PASS_STORAGE_KEY);
    if (!raw) return [];
    const parsed: unknown = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    const entries: readonly unknown[] = parsed;
    return entries
      .map(toOfflinePass)
      .filter((pass): pass is OfflinePass => pass !== null)
      .slice(0, MAX_STORED_PASSES);
  } catch {
    return [];
  }
}

export function writeOfflinePasses(passes: readonly OfflinePass[]): void {
  const storage = safeStorage();
  if (!storage) return;
  try {
    storage.setItem(OFFLINE_PASS_STORAGE_KEY, JSON.stringify(passes.slice(0, MAX_STORED_PASSES)));
  } catch {
    // Quota or blocked storage: the in-memory list still renders this session.
  }
}

export function upsertOfflinePass(
  passes: readonly OfflinePass[],
  pass: OfflinePass,
): OfflinePass[] {
  const withoutDuplicate = passes.filter((entry) => entry.reservationId !== pass.reservationId);
  return [pass, ...withoutDuplicate].slice(0, MAX_STORED_PASSES);
}

export function removeOfflinePass(
  passes: readonly OfflinePass[],
  reservationId: string,
): OfflinePass[] {
  return passes.filter((entry) => entry.reservationId !== reservationId);
}

function fnv1a(value: string): number {
  let hash = 2_166_136_261;
  for (let index = 0; index < value.length; index += 1) {
    hash ^= value.charCodeAt(index);
    hash = Math.imul(hash, 16_777_619);
  }
  return hash >>> 0;
}

function mulberry32(seed: number): () => number {
  let state = seed >>> 0;
  return () => {
    state = (state + 0x6d2b79f5) >>> 0;
    let t = state;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4_294_967_296;
  };
}

const FINDER_ORIGINS: ReadonlyArray<readonly [number, number]> = [
  [0, 0],
  [PASS_GRID_SIZE - 7, 0],
  [0, PASS_GRID_SIZE - 7],
];

/** Deterministic 21x21 bit grid: same reservation id always renders the same pass. */
export function passMatrix(seed: string): boolean[] {
  const random = mulberry32(fnv1a(seed));
  const cells = Array.from({ length: PASS_GRID_SIZE * PASS_GRID_SIZE }, () => random() > 0.5);

  const set = (x: number, y: number, on: boolean): void => {
    if (x < 0 || y < 0 || x >= PASS_GRID_SIZE || y >= PASS_GRID_SIZE) return;
    cells[y * PASS_GRID_SIZE + x] = on;
  };

  for (const [originX, originY] of FINDER_ORIGINS) {
    for (let y = 0; y < 7; y += 1) {
      for (let x = 0; x < 7; x += 1) {
        const edge = x === 0 || x === 6 || y === 0 || y === 6;
        const core = x >= 2 && x <= 4 && y >= 2 && y <= 4;
        set(originX + x, originY + y, edge || core);
      }
    }
    // One-cell white separator keeps the finder shapes legible on the noise.
    for (let step = -1; step <= 7; step += 1) {
      set(originX + step, originY - 1, false);
      set(originX + step, originY + 7, false);
      set(originX - 1, originY + step, false);
      set(originX + 7, originY + step, false);
    }
  }

  for (let index = 8; index < PASS_GRID_SIZE - 8; index += 1) {
    set(index, 6, index % 2 === 0);
    set(6, index, index % 2 === 0);
  }

  return cells;
}

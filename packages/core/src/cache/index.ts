import { recordCache } from "@resort/observability";
import Redis from "ioredis";

/**
 * Read-through cache in front of Valkey.
 *
 * Design rules:
 * - **Fail open.** A cache outage must degrade to Postgres, never to a 5xx.
 *   Every command is wrapped; errors are counted and logged, then treated as
 *   a miss. The Redis client is created with the offline queue disabled so an
 *   unreachable server rejects immediately instead of buffering commands.
 * - **Versioned keys.** Callers build keys through `cacheKey`, so an
 *   incompatible payload change ships as `v2:` and old entries expire on TTL.
 * - **CDC invalidation.** Keys are grouped by tag prefix (`v1:shows:` etc.) and
 *   deleted by `apps/workers` consumers, never by blind TTL-only expiry.
 * - **JSON only.** Values are serialized, so `Date` fields come back as
 *   ISO strings. GraphQL's `DateTime` scalar rehydrates them; anything that
 *   needs `Date` methods must not read from this cache.
 */

export const CACHE_KEY_VERSION = "v1";

export type CacheMode = "hit" | "miss" | "error";

export type CacheLogEntry = {
  cache: CacheMode;
  key: string;
  ms: number;
  error?: string;
};

export type CacheLog = (entry: CacheLogEntry) => void;

export type CacheStats = {
  enabled: boolean;
  hits: number;
  misses: number;
  errors: number;
  sets: number;
  deletions: number;
};

export type CacheOptions = {
  /** Default true; a disabled cache never opens a socket and loads every read. */
  enabled?: boolean;
  /** Keep small so a dead Valkey cannot stall a request. */
  connectTimeoutMs?: number;
  log?: CacheLog;
};

export type Cache = {
  readonly enabled: boolean;
  getJson<T>(key: string): Promise<T | null>;
  setJson(key: string, value: unknown, ttlSeconds: number): Promise<boolean>;
  del(key: string): Promise<void>;
  withCache<T>(key: string, ttlSeconds: number, load: () => Promise<T>): Promise<T>;
  invalidatePattern(pattern: string): Promise<number>;
  ping(): Promise<boolean>;
  cacheStats(): CacheStats;
  close(): Promise<void>;
};

/** `cacheKey("shows", propertyId)` -> `v1:shows:<propertyId>`. */
export function cacheKey(...parts: ReadonlyArray<string | number>): string {
  return [CACHE_KEY_VERSION, ...parts.map((part) => String(part))].join(":");
}

function defaultLog(entry: CacheLogEntry): void {
  console.log(
    JSON.stringify({
      level: "info",
      cache: entry.cache,
      key: entry.key,
      ms: entry.ms,
      ...(entry.error === undefined ? {} : { error: entry.error }),
    }),
  );
}

function errorMessage(error: unknown): string {
  return error instanceof Error ? error.message : String(error);
}

/**
 * One cache handle per process/module. Commands are rejected immediately while
 * Valkey is down (`enableOfflineQueue: false`) and reconnection happens in the
 * background, so a late-starting Valkey heals without a BFF restart.
 */
export function createCache(url: string, options: CacheOptions = {}): Cache {
  const enabled = options.enabled ?? true;
  const log = options.log ?? defaultLog;
  const stats: CacheStats = {
    enabled,
    hits: 0,
    misses: 0,
    errors: 0,
    sets: 0,
    deletions: 0,
  };

  let client: Redis | null = null;
  const inflight = new Map<string, Promise<unknown>>();

  if (enabled) {
    client = new Redis(url, {
      connectTimeout: options.connectTimeoutMs ?? 1_000,
      enableOfflineQueue: false,
      maxRetriesPerRequest: 1,
      retryStrategy: (attempt) => Math.min(attempt * 250, 2_000),
    });
    // Node throws on an unhandled `error` event. Per-command failures are
    // already caught below; this listener only keeps the process alive while
    // ioredis retries in the background.
    client.on("error", () => undefined);
  }

  async function getJson<T>(key: string): Promise<T | null> {
    if (!client) return null;
    try {
      const raw = await client.get(key);
      if (raw === null) return null;
      return JSON.parse(raw) as T;
    } catch {
      stats.errors += 1;
      return null;
    }
  }

  async function setJson(key: string, value: unknown, ttlSeconds: number): Promise<boolean> {
    if (!client) return false;
    try {
      await client.set(key, JSON.stringify(value), "EX", Math.max(1, Math.floor(ttlSeconds)));
      stats.sets += 1;
      return true;
    } catch {
      stats.errors += 1;
      return false;
    }
  }

  async function del(key: string): Promise<void> {
    if (!client) return;
    try {
      const deleted = await client.unlink(key);
      stats.deletions += deleted;
    } catch {
      stats.errors += 1;
    }
  }

  async function invalidatePattern(pattern: string): Promise<number> {
    if (!client) return 0;
    const active = client;
    let cursor = "0";
    let deleted = 0;
    try {
      do {
        const [next, keys] = await active.scan(cursor, "MATCH", pattern, "COUNT", 200);
        cursor = next;
        if (keys.length > 0) deleted += await active.unlink(...keys);
      } while (cursor !== "0");
      stats.deletions += deleted;
    } catch {
      stats.errors += 1;
    }
    return deleted;
  }

  async function withCache<T>(key: string, ttlSeconds: number, load: () => Promise<T>): Promise<T> {
    if (!client) return load();

    const started = Date.now();
    const cached = await getJson<T>(key);
    if (cached !== null) {
      stats.hits += 1;
      recordCache("hit");
      log({ cache: "hit", key, ms: Date.now() - started });
      return cached;
    }

    stats.misses += 1;
    recordCache("miss");

    // In-process singleflight: concurrent misses on one key share one load, so
    // a burst of 50 catalog reads cannot stampede Postgres.
    const existing = inflight.get(key) as Promise<T> | undefined;
    if (existing) {
      try {
        const value = await existing;
        log({ cache: "miss", key, ms: Date.now() - started });
        return value;
      } catch (error) {
        log({ cache: "error", key, ms: Date.now() - started, error: errorMessage(error) });
        throw error;
      }
    }

    const pending = (async () => {
      const value = await load();
      // A failed write is a missed optimisation, not a failed read.
      await setJson(key, value, ttlSeconds);
      return value;
    })();
    inflight.set(key, pending);

    try {
      const value = await pending;
      log({ cache: "miss", key, ms: Date.now() - started });
      return value;
    } catch (error) {
      stats.errors += 1;
      log({ cache: "error", key, ms: Date.now() - started, error: errorMessage(error) });
      throw error;
    } finally {
      inflight.delete(key);
    }
  }

  async function ping(): Promise<boolean> {
    if (!client) return false;
    try {
      return (await client.ping()) === "PONG";
    } catch {
      return false;
    }
  }

  function cacheStats(): CacheStats {
    return { ...stats };
  }

  async function close(): Promise<void> {
    const active = client;
    client = null;
    inflight.clear();
    if (!active) return;
    try {
      await active.quit();
    } catch {
      active.disconnect();
    }
  }

  return {
    enabled,
    getJson,
    setJson,
    del,
    withCache,
    invalidatePattern,
    ping,
    cacheStats,
    close,
  };
}

let shared: Cache | null = null;

/**
 * Process-wide cache for callers that do not own a config object. The BFF
 * passes its parsed `AppConfig` to `createCache` instead so the flag and URL
 * come from one validated source.
 */
export function getCache(): Cache {
  if (!shared) {
    const enabled =
      process.env.CACHE_ENABLED === "false"
        ? false
        : process.env.CACHE_ENABLED === "true"
          ? true
          : process.env.NODE_ENV !== "test";
    shared = createCache(process.env.VALKEY_URL ?? "redis://localhost:6379", { enabled });
  }
  return shared;
}

/** Test/shutdown helper for the shared cache created by `getCache`. */
export async function closeCache(): Promise<void> {
  const active = shared;
  shared = null;
  await active?.close();
}

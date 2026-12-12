import { randomUUID } from "node:crypto";

import { afterAll, describe, expect, it } from "vitest";

import { loadConfig } from "../config.js";
import { cacheKey, createCache } from "./index.js";
import type { Cache } from "./index.js";

const DEAD_URL = "redis://127.0.0.1:1";
const VALKEY_URL = process.env.VALKEY_URL ?? "redis://localhost:6379";

const opened: Cache[] = [];

function track(cache: Cache): Cache {
  opened.push(cache);
  return cache;
}

async function waitForValkey(cache: Cache): Promise<boolean> {
  for (let attempt = 0; attempt < 60; attempt += 1) {
    if (await cache.ping()) return true;
    await new Promise((resolve) => setTimeout(resolve, 25));
  }
  return false;
}

afterAll(async () => {
  await Promise.all(opened.map((cache) => cache.close()));
});

describe("CACHE_ENABLED", () => {
  it("defaults on outside tests, off in tests, and honours the explicit flag", () => {
    expect(loadConfig({ NODE_ENV: "development" }).CACHE_ENABLED).toBe(true);
    expect(loadConfig({ NODE_ENV: "test" }).CACHE_ENABLED).toBe(false);
    expect(loadConfig({ NODE_ENV: "test", CACHE_ENABLED: "true" }).CACHE_ENABLED).toBe(true);
    expect(loadConfig({ NODE_ENV: "development", CACHE_ENABLED: "false" }).CACHE_ENABLED).toBe(
      false,
    );
  });
});

describe("cache keys", () => {
  it("prefixes every key with the payload version", () => {
    expect(cacheKey("shows", "abc")).toBe("v1:shows:abc");
    expect(cacheKey("analytics", "group", "g1")).toBe("v1:analytics:group:g1");
  });
});

describe("fail-open cache", () => {
  it("serves from the loader when Valkey is unreachable", async () => {
    const cache = track(createCache(DEAD_URL, { enabled: true, connectTimeoutMs: 100 }));
    let loads = 0;

    const value = await cache.withCache("v1:test:fail-open", 30, async () => {
      loads += 1;
      return { served: "from-postgres" };
    });

    expect(value).toEqual({ served: "from-postgres" });
    expect(loads).toBe(1);
    expect(await cache.getJson("v1:test:fail-open")).toBeNull();
    expect(await cache.setJson("v1:test:fail-open", value, 30)).toBe(false);
    expect(await cache.invalidatePattern("v1:test:*")).toBe(0);
    expect(await cache.ping()).toBe(false);
    expect(cache.cacheStats()).toMatchObject({ enabled: true, misses: 1 });
  });

  it("never opens a connection or caches when disabled", async () => {
    const cache = track(createCache(DEAD_URL, { enabled: false }));
    let loads = 0;

    await cache.withCache("v1:test:disabled", 30, async () => {
      loads += 1;
      return 1;
    });
    await cache.withCache("v1:test:disabled", 30, async () => {
      loads += 1;
      return 2;
    });

    expect(loads).toBe(2);
    expect(await cache.ping()).toBe(false);
    expect(cache.cacheStats()).toMatchObject({ enabled: false, hits: 0, misses: 0 });
  });
});

describe("real Valkey", () => {
  it("caches JSON, meters hit/miss, and invalidates by pattern", async (ctx) => {
    const cache = track(createCache(VALKEY_URL, { enabled: true, connectTimeoutMs: 500 }));
    if (!(await waitForValkey(cache))) {
      ctx.skip();
      return;
    }

    const run = randomUUID();
    const directKey = `v1:test:${run}:direct`;
    const readKey = `v1:test:${run}:read`;
    const sharedKey = `v1:test:${run}:shared`;

    expect(await cache.setJson(directKey, { hello: "valkey" }, 30)).toBe(true);
    expect(await cache.getJson(directKey)).toEqual({ hello: "valkey" });

    let loads = 0;
    const load = async (): Promise<{ points: number }> => {
      loads += 1;
      return { points: 42 };
    };

    expect(await cache.withCache(readKey, 30, load)).toEqual({ points: 42 });
    expect(await cache.withCache(readKey, 30, load)).toEqual({ points: 42 });
    expect(loads).toBe(1);
    expect(cache.cacheStats().hits).toBeGreaterThanOrEqual(1);
    expect(cache.cacheStats().misses).toBeGreaterThanOrEqual(1);

    // Concurrent misses share one loader (singleflight).
    const [left, right] = await Promise.all([
      cache.withCache(sharedKey, 30, load),
      cache.withCache(sharedKey, 30, load),
    ]);
    expect(left).toEqual(right);
    expect(loads).toBe(2);

    const deleted = await cache.invalidatePattern(`v1:test:${run}:*`);
    expect(deleted).toBeGreaterThanOrEqual(3);
    expect(await cache.getJson(readKey)).toBeNull();

    expect(await cache.withCache(readKey, 30, load)).toEqual({ points: 42 });
    expect(loads).toBe(3);
  });
});

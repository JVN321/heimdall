import type { AppConfig, Cache } from "@resort/core";
import { createCache } from "@resort/core";
import { logger } from "@resort/observability";

/**
 * BFF read-through cache wiring.
 *
 * Only catalogue and analytics reads are cached. Account-scoped surfaces
 * (`me`, `wallet`, `ledger`, `limits`, `team`, `reservations`, `auditLogs`,
 * pass tokens) are never allowed through here: a stale wallet or limit would
 * be a correctness and money bug, not a slow page.
 *
 * Keys are versioned and tag-prefixed so the CDC-driven `valkey-invalidator`
 * can UNLINK a whole surface on `show.*`, `property.*`, `account.*`,
 * `wallet.*` and `reservation.*` events. TTLs are the backstop, not the plan.
 */

/** Catalogue reads: properties, shows, perks, earn quotes. */
export const CATALOG_TTL_SECONDS = 30;
/** Admin analytics: revenue, points issued, staff counts. */
export const ANALYTICS_TTL_SECONDS = 20;

export const cacheKeys = {
  /** `includeArchived` is a different result set, so it is part of the key. */
  properties: (groupId: string, includeArchived: boolean): string =>
    `v1:properties:group:${groupId}:${includeArchived ? "all" : "live"}`,
  shows: (propertyId: string): string => `v1:shows:${propertyId}`,
  perks: (propertyId: string | null): string => `v1:perks:${propertyId ?? "global"}`,
  /**
   * A quote depends on the member's tier as well as the property rules.
   * Omitting the tier would serve a GOLD quote to a SILVER member.
   */
  earnPreview: (propertyId: string, category: string, amountCents: number, tier: string): string =>
    `v1:earn:${propertyId}:${category}:${amountCents}:${tier}`,
  propertyEarnings: (propertyId: string): string => `v1:analytics:property:${propertyId}`,
  groupDashboard: (groupId: string): string => `v1:analytics:group:${groupId}`,
} as const;

const instances = new Map<string, Cache>();

/** One client per (URL, enabled) pair so a test app cannot poison the server. */
export function getWebCache(config: AppConfig): Cache {
  const key = `${config.VALKEY_URL}|${config.CACHE_ENABLED ? "on" : "off"}`;
  let cache = instances.get(key);
  if (!cache) {
    cache = createCache(config.VALKEY_URL, {
      enabled: config.CACHE_ENABLED,
      log: (entry) => logger.info(entry, "cache"),
    });
    instances.set(key, cache);
  }
  return cache;
}

/** Graceful shutdown/test cleanup for every cache client this process opened. */
export async function closeWebCaches(): Promise<void> {
  const open = [...instances.values()];
  instances.clear();
  await Promise.all(open.map((cache) => cache.close()));
}

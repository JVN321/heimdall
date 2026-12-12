import Redis from "ioredis";

import { env } from "../env.js";
import type { DomainEvent } from "../env.js";
import { runConsumer } from "../kafka.js";
import type { ConsumerHandle } from "../kafka.js";

/**
 * Cache invalidation is event-driven, never TTL guesswork. Keys are versioned
 * and tag-scanned; deleting is safer than overwriting (the next read re-warms).
 */
async function patternsFor(event: DomainEvent): Promise<string[]> {
  const accountId = typeof event.payload.accountId === "string" ? event.payload.accountId : null;
  const showId = typeof event.payload.showId === "string" ? event.payload.showId : null;

  if (event.type.startsWith("wallet.")) {
    return [accountId ? `wallet:${accountId}:*` : "wallet:*", accountId ? `ledger:${accountId}:*` : "ledger:*"];
  }
  if (event.type.startsWith("reservation.")) {
    return [
      "shows:list:*",
      showId ? `show:${showId}:*` : "show:*",
      accountId ? `wallet:${accountId}:*` : "wallet:*",
      accountId ? `reservations:${accountId}:*` : "reservations:*",
    ];
  }
  if (event.type.startsWith("limit.")) {
    return [accountId ? `limits:${accountId}:*` : "limits:*"];
  }
  if (event.type.startsWith("show.")) {
    return ["shows:list:*", "show:*"];
  }
  if (event.type.startsWith("property.")) {
    return ["property:*", "earn:*", "shows:list:*"];
  }
  if (event.type.startsWith("account.")) {
    const patterns = ["session:*", "acct:status:*"];
    if (event.type === "account.deleted") {
      // Removing a team member reshapes the property's staffing and earn
      // surfaces, so every property-facing cache key is refreshed too.
      patterns.push("property:*", "earn:*", "shows:list:*");
    }
    return patterns;
  }
  return [];
}

export async function startValkeyInvalidator(): Promise<ConsumerHandle> {
  const redis = new Redis(env.valkeyUrl, { maxRetriesPerRequest: 2, lazyConnect: false });

  const handle = await runConsumer({
    groupId: "valkey-invalidator",
    topics: [
      "domain.account.v1",
      "domain.wallet.v1",
      "domain.reservation.v1",
      "domain.limit.v1",
      "domain.show.v1",
      "domain.property.v1",
    ],
    handler: async (event) => {
      const patterns = await patternsFor(event);
      let deleted = 0;

      for (const pattern of patterns) {
        let cursor = "0";
        do {
          const [next, keys] = await redis.scan(cursor, "MATCH", pattern, "COUNT", 200);
          cursor = next;
          if (keys.length > 0) {
            deleted += await redis.unlink(...keys);
          }
        } while (cursor !== "0");
      }

      await redis.incr("metrics:cache:invalidations");
      console.log(
        JSON.stringify({
          level: "info",
          worker: "valkey-invalidator",
          eventId: event.eventId,
          type: event.type,
          deleted,
          lagMs: Date.now() - Date.parse(String(event.payload.occurredAt ?? new Date().toISOString())),
        }),
      );
    },
  });

  return {
    stop: async () => {
      await handle.stop();
      await redis.quit();
    },
  };
}

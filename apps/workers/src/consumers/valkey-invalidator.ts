import Redis from "ioredis";

import { env } from "../env.js";
import type { DomainEvent } from "../env.js";
import { runConsumer } from "../kafka.js";
import type { ConsumerHandle } from "../kafka.js";

/**
 * Cache invalidation is event-driven, never TTL guesswork. Keys are versioned
 * (`v1:`) and tag-scanned; deleting is safer than overwriting (the next read
 * re-warms). Legacy unversioned patterns stay in the list because the first
 * cache keys shipped without the prefix; they are harmless once nothing writes
 * them.
 */
async function patternsFor(event: DomainEvent): Promise<string[]> {
  const accountId = typeof event.payload.accountId === "string" ? event.payload.accountId : null;
  const showId = typeof event.payload.showId === "string" ? event.payload.showId : null;
  const patterns: string[] = [];

  if (event.type.startsWith("wallet.")) {
    patterns.push(
      accountId ? `wallet:${accountId}:*` : "wallet:*",
      accountId ? `ledger:${accountId}:*` : "ledger:*",
      // Group analytics counts issued/redeemed points.
      "v1:analytics:*",
      "analytics:*",
    );
  }
  if (event.type.startsWith("reservation.")) {
    patterns.push(
      // Every show list carries `remaining` seats, so a booking/cancel evicts
      // the property's entire show catalogue (not just the booked show).
      "v1:shows:*",
      "shows:list:*",
      showId ? `show:${showId}:*` : "show:*",
      accountId ? `wallet:${accountId}:*` : "wallet:*",
      accountId ? `reservations:${accountId}:*` : "reservations:*",
      // Revenue, bookings and points issued move on every reservation event.
      "v1:analytics:*",
      "analytics:*",
    );
  }
  if (event.type.startsWith("limit.")) {
    patterns.push(accountId ? `limits:${accountId}:*` : "limits:*");
  }
  if (event.type.startsWith("tier.")) {
    // A ladder edit reclassifies wallets and changes analytics tier counts.
    patterns.push("v1:analytics:*", "analytics:*");
  }
  if (event.type.startsWith("perk.")) {
    // Vouchers move the redeemed-points analytics; the perk catalogue is static.
    patterns.push("v1:analytics:*", "analytics:*");
  }
  if (event.type.startsWith("show.")) {
    patterns.push(
      "v1:shows:*",
      "shows:list:*",
      "show:*",
      // Perks are surfaced next to the show/venue catalogue.
      "v1:perks:*",
      "perks:*",
    );
  }
  if (event.type.startsWith("property.")) {
    patterns.push(
      // A property edit changes its own catalogue row, earn quote, every
      // show/perk card rendered from it and the revenue/enrollment analytics.
      "v1:properties:*",
      "v1:shows:*",
      "v1:perks:*",
      "v1:analytics:*",
      "v1:earn:*",
      "property:*",
      "shows:list:*",
      "earn:*",
    );
  }
  if (event.type.startsWith("account.")) {
    patterns.push("session:*", "acct:status:*", "v1:analytics:*", "analytics:*");
    if (event.type === "account.deleted") {
      // Removing a team member reshapes the property's staffing and earn
      // surfaces, so every property-facing cache key is refreshed too.
      patterns.push(
        "v1:properties:*",
        "v1:shows:*",
        "v1:perks:*",
        "v1:earn:*",
        "property:*",
        "earn:*",
        "shows:list:*",
      );
    }
  }
  return [...new Set(patterns)];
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
      "domain.tier.v1",
      "domain.perk.v1",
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

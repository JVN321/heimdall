# Cache proof — read-through Valkey + CDC invalidation (rubric #4)

> Lane C1, 2026-12-13. Baseline `649699f` + plan 18/19.
> Code: `packages/core/src/cache/index.ts`, `apps/bff-web/src/graphql/cache.ts`,
> `apps/workers/src/consumers/valkey-invalidator.ts`.
> Proof: `node scripts/cache-proof.mjs`. Re-seed afterwards: `pnpm db:reset && pnpm db:seed`.

## What is cached

| Surface | Key | TTL | Evicted by |
| --- | --- | --- | --- |
| `properties` | `v1:properties:group:<groupId>:<live\|all>` | 30 s | `property.*`, `account.deleted` |
| `shows(propertyId)` | `v1:shows:<propertyId>` | 30 s | `show.*`, `property.*`, `reservation.*` |
| `perks(propertyId)` | `v1:perks:<propertyId\|global>` | 30 s | `show.*`, `property.*`, `account.deleted` |
| `earnPreview(...)` | `v1:earn:<propertyId>:<category>:<amountCents>:<tier>` | 30 s | `property.*` |
| `propertyEarnings(propertyId)` | `v1:analytics:property:<propertyId>` | 20 s | `property.*`, `reservation.*`, `wallet.*`, `account.*` |
| `groupDashboard` | `v1:analytics:group:<groupId>` | 20 s | same as above + `account.deleted` |

Why these keys:

- `:live` vs `:all` keeps `properties(includeArchived: true)` (GROUP_ADMIN only) from
  poisoning the default list.
- `shows` rows carry `remaining`, so a booking/cancel must evict the whole property list,
  not one row.
- `earnPreview` depends on the caller's tier as well as the property rules; the tier is in
  the key. `earnPreview` is a pure read (`quoteForPurchase` over rules/bands/thresholds).
- `analytics` keys are scoped by `propertyId` or `groupId`; a group admin can never read
  another group's rollup because the authorization check runs before the cache lookup.

**Never cached** (account-scoped, money or enforcement): `me`, `wallet`, `ledger`, `limits`,
`team`, `reservations`, `auditLogs`, `propertyReservations`, pass tokens, session cookies.
`bff-web` tests run with `CACHE_ENABLED=false` by default (`NODE_ENV=test`) so a shared
Valkey cannot leak state between suites; the cache integration test passes
`CACHE_ENABLED: true` explicitly.

## Fail-open design

`createCache(url, { enabled })` (core):

- Opens ioredis with `enableOfflineQueue: false`, `maxRetriesPerRequest: 1`,
  `connectTimeout: 1 s`; a dead Valkey rejects immediately instead of buffering commands.
- Every command is wrapped; errors increment `cacheStats().errors` and are treated as a
  miss. `withCache` always falls through to the Postgres loader.
- An `error` listener keeps ioredis reconnecting in the background without crashing the
  process.
- Concurrent misses on one key share a single in-process loader (singleflight).
- Keys are versioned (`v1:`) through `cacheKey`; JSON values normalize `Date` to ISO
  strings — the GraphQL `DateTime` scalar rehydrates them.

Tests: `packages/core/src/cache/cache.test.ts`

- `CACHE_ENABLED` default on in development, off in tests, explicit flag wins.
- dead URL (`redis://127.0.0.1:1`): `withCache` returns the loader value, `getJson`/`setJson`/
  `invalidatePattern` degrade to `null`/`false`/`0` without throwing.
- disabled cache never opens a socket and loads every read.
- real Valkey (skipped when unavailable): JSON round-trip, hit/miss stats, singleflight,
  `invalidatePattern` deletes and the next read reloads.

## Commands

```bash
pnpm --filter @resort/core typecheck && pnpm --filter @resort/core lint && pnpm --filter @resort/core test
pnpm --filter @resort/bff-web typecheck && pnpm --filter @resort/bff-web lint && pnpm --filter @resort/bff-web test
pnpm --filter @resort/workers typecheck && pnpm --filter @resort/workers lint && pnpm --filter @resort/workers test
pnpm typecheck
bash scripts/stack.sh up          # or NO_RESET=1 to keep the seed
node scripts/cache-proof.mjs
pnpm db:reset && pnpm db:seed     # restore the demo seed after the proof
```

`pnpm test:cache` is not wired yet: the root `package.json` is outside lane C1. Add
`"test:cache": "node scripts/cache-proof.mjs"`.

## Measured output

Run 2026-12-13 02:42 IST, fresh seed, `bff-web` + workers + Valkey local. Hit/miss counts are
parsed from `.run/logs/bff-web.log` (`{cache:"hit"|"miss",key,ms}`), never synthesised. The
phase retries from a clean key delete if guest UI traffic warms the key first; this run did
not need a retry.

```
✔ login admin@demo.resort (GROUP_ADMIN)
✔ cleared 6 catalogue/analytics key(s) before the run

properties x10 (catalog TTL 30 s)
  #   latency    cache   result
  01     11.3 ms  miss   3 properties
  02      4.7 ms  hit    3 properties
  03      3.7 ms  hit    3 properties
  04      3.4 ms  hit    3 properties
  05      3.3 ms  hit    3 properties
  06      5.3 ms  hit    3 properties
  07      5.2 ms  hit    3 properties
  08      5.2 ms  hit    3 properties
  09      4.5 ms  hit    3 properties
  10      5.0 ms  hit    3 properties
  latency: p50 5.0 ms · min 3.3 ms · max 11.3 ms
  cache: 1 miss + 9 hit (expected 1 + 9)

groupDashboard x10 (analytics TTL 20 s)
  #   latency    cache   result
  01     23.4 ms  miss   3 dashboard rows
  02      7.6 ms  hit    3 dashboard rows
  03      7.2 ms  hit    3 dashboard rows
  04      6.8 ms  hit    3 dashboard rows
  05      6.1 ms  hit    3 dashboard rows
  06      4.7 ms  hit    3 dashboard rows
  07      4.2 ms  hit    3 dashboard rows
  08      5.3 ms  hit    3 dashboard rows
  09      6.4 ms  hit    3 dashboard rows
  10      8.7 ms  hit    3 dashboard rows
  latency: p50 6.8 ms · min 4.2 ms · max 23.4 ms
  cache: 1 miss + 9 hit (expected 1 + 9)

✔ touched property Palm Cove Goa (property.updated outbox row written)
✔ valkey-invalidator deleted v1:properties:group:<groupId>:all 690 ms after the mutation
  (metrics:cache:invalidations 7 → 8)
✔ refresh read 6.8 ms — first post-invalidation cache line(s): miss

cache proof: 2 miss + 18 hit, invalidation 690 ms, refresh miss confirmed
PASS — read-through cache, hit/miss logs and CDC invalidation are live
```

Interpretation:

- **Catalogue**: request 1 loads Postgres + writes Valkey (`miss`, 11.3 ms); requests 2–10 are
  Valkey GETs (`hit`, 3.3–5.3 ms). The logged cache operation itself is 0–2 ms.
- **Analytics**: same shape at 20 s TTL. The first `groupDashboard` computes every property
  rollup (23.4 ms); subsequent reads are cache hits at 4–9 ms.
- **Invalidation**: `updateProperty` writes `property.updated` to the outbox. Debezium →
  `domain.property.v1` → `valkey-invalidator` SCAN/UNLINK removes
  `v1:properties:*` in 690 ms, and the next read is a fresh miss. `metrics:cache:invalidations`
  advances by exactly one.

Anti-fabrication notes:

- The script clears keys through `docker exec resort-valkey valkey-cli`, not through the BFF,
  so a stale cache cannot be hidden.
- If another reader wins the race after the delete, the phase retries; the output prints the
  attempt count. Unmatched cache lines are listed as "other readers", not folded in.
- The invalidation check is `EXISTS <key> == 0` in Valkey plus the worker counter, then a
  read that must log `miss`.

## Invalidation patterns (`patternsFor`)

| Event | Patterns scanned/UNLINKed |
| --- | --- |
| `wallet.*` | `wallet:<accountId>:*`/`wallet:*`, `ledger:<accountId>:*`/`ledger:*`, `v1:analytics:*`, `analytics:*` |
| `reservation.*` | `v1:shows:*`, `shows:list:*`, `show:<showId>:*`, wallet + reservations keys, `v1:analytics:*`, `analytics:*` |
| `limit.*` | `limits:<accountId>:*`/`limits:*` |
| `show.*` | `v1:shows:*`, `shows:list:*`, `show:*`, `v1:perks:*`, `perks:*` |
| `property.*` | `v1:properties:*`, `v1:shows:*`, `v1:perks:*`, `v1:analytics:*`, `v1:earn:*`, `property:*`, `shows:list:*`, `earn:*` |
| `account.*` | `session:*`, `acct:status:*`, `v1:analytics:*`, `analytics:*`; `account.deleted` also evicts the catalogue keys |

Legacy unversioned patterns remain in the list so an old key written before the `v1:`
prefix is still evicted; nothing in the BFF writes them now.

## Test coverage

- `packages/core/src/cache/cache.test.ts` — 5 tests: config default, key versioning,
  fail-open with a dead Valkey, disabled no-op, real-Valkey hit/miss/singleflight/pattern
  invalidation (real-Valkey cases skip when unreachable).
- `apps/bff-web/src/app.test.ts` — GraphQL-level test: with `CACHE_ENABLED: true`, a warm-up
  read discovers the key, deletes it, then two `properties` queries log exactly
  `["miss", "hit"]` and return identical data. Skips if Valkey is unreachable.
- Result on 2026-12-13: core 116/116, bff-web 85/85, workers 8/8, workspace typecheck 13/13.

## Residual risks / follow-ups

1. **`/healthz` cache cap is not added** — `apps/bff-web/src/app.ts` is outside lane C1. One-line
   patch for the owner:
   ```ts
   caps: { graphql: true, sse: false, cache: { enabled: config.CACHE_ENABLED } },
   ```
2. **Pre-existing core bug found:** `updateProperty` with only `occupancyPct` throws
   `No values to set` (the `properties` `.set({})` is empty because occupancy lives in
   `property_metrics`). The proof uses a same-value `name` update; the bug is in
   `packages/core/src/property/service.ts`, outside lane C1. Fix: skip the empty
   `properties` update when only occupancy changes.
3. Cache stats are process-local (`cacheStats()`), surfaced as JSON logs; no Prometheus
   counter/dashboard yet. Lane O1 can export `cache.hit/miss` from these logs or add a counter.
4. Singleflight is per BFF process, not distributed; N replicas can each load once on a cold
   key. TTLs (20–30 s) bound staleness; CDC invalidation bounds it much tighter in practice.
5. `earnPreview` is keyed by arbitrary `amountCents`, so unique amounts create short-lived
   keys. The 30 s TTL caps cardinality; a production build would bucket amounts.
6. Cached rows are JSON, so `Date` fields are strings. Only surfaces whose GraphQL fields
   use the `DateTime` scalar are cached; no resolver calls `Date` methods on a cached row.
7. `properties` is cached per caller group but the core loader is not group-filtered today
   (the resolver already returned every live property). If multi-tenant filtering lands,
   pass `groupId` into `listPropertiesWithRates` inside the cached loader.
8. Demo credentials and the Valkey URL come from the standard seed/config; `CACHE_ENABLED`
   is on in development/production, off under `NODE_ENV=test` unless explicitly set.
9. `show.*` deliberately does not evict `v1:analytics:*`, so `groupDashboard.upcomingEventsCount`
   can lag a venue create/delete by up to the 20 s TTL. Revenue reads are unaffected.
10. `v1:perks:global` is group-agnostic because the `perks` table has no group column today;
    a multi-group perks schema would need `groupId` in the key.

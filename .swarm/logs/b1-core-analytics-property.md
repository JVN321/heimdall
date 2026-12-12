# B1 — Core Schema, Property CRUD, Analytics, Logs & Staff Delete

- **Worker:** DeepSeek V4 Pro (`opencode-go/deepseek-v4-pro`)
- **Packet:** B1 (R7 Wave 1)
- **Completed:** 2026-12-12 IST (~21:35)
- **Status:** ✅ DONE WHEN green

## Changes

| File | Change |
| --- | --- |
| `packages/core/src/db/schema.ts` | Added nullable `offerTitle: text("offer_title")` to `properties` |
| `drizzle/migrations/0002_slow_post.sql` (+ `meta/0002_snapshot.json`, `_journal.json`) | Generated via `pnpm db:generate` — single `ALTER TABLE "properties" ADD COLUMN "offer_title" text;` |
| `packages/core/src/account/service.ts` | `deleteTeamMember` (tx + `FOR UPDATE`, self/GUEST/GROUP_ADMIN/cross-property guards, DELETED re-check, email `#deleted-` rename, `account.deleted` outbox); `listTeam` now filters `ne(status, "DELETED")` |
| `packages/core/src/property/service.ts` (new) | `PropertyWithRates`, `listPropertiesWithRates`, `readPropertyWithRates`, `createProperty` (8 earn rules, 3 default boost bands, 9 thresholds, `property.created`), `updateProperty` (metrics version bump, `property.updated`), `deleteProperty` (reservation/ledger guard, cascade, `property.deleted`), `setPropertyCoinsOffer` (uniform non-gaming rate, promo 101 band / 1x retirement, offerTitle, version bump, `property.offer_updated`) |
| `packages/core/src/analytics/service.ts` (new) | `getPropertyEarnings` (gross/checked-in revenue, bookings, points issued/redeemed, staff, upcoming, revenueByKind), `getGroupDashboard` (totals, average, `isLowRevenue` = revenue < 0.75×avg OR occupancy < 50 when >1 property), `listAuditLogs` (Mongo `resort_event_logs` with 800ms selection timeout + Postgres outbox fallback, strict `propertyId` filter, dedupe by eventId, newest first), `listPropertyReservations` (joined shows + accounts) |
| `packages/core/src/index.ts` | Exports all new functions + types |
| `scripts/db/seed.ts` | Second guest `vip@demo.resort` (4,145 pts / SILVER), 6 realistic reservations (Marina $1,510 / Riverbend $640 / Summit $180), 5 vip ledger rows; guest wallet invariants unchanged (12,400 / GOLD / 62,000 TC / cap 50,000 / spent 18,500) |
| `packages/core/src/property/service.test.ts` (new) | 15 tests: CRUD, validation, boost math, promo band lifecycle, outbox events |
| `packages/core/src/analytics/service.test.ts` (new) | 8 tests: earnings aggregates, dashboard flags, audit-log scope/dedupe/merge (Mongo-gated), reservations join |
| `packages/core/src/account/service.test.ts` | +6 `deleteTeamMember` tests incl. re-hire after rename |

## Verification (all exit 0)

```
pnpm --filter @resort/contracts typecheck   ✓
pnpm --filter @resort/core typecheck        ✓
pnpm --filter @resort/core lint             ✓ (0 errors, 0 warnings)
pnpm --filter @resort/core test             ✓ 10 files / 103 tests passed
pnpm typecheck (whole monorepo)             ✓ 13/13 tasks
pnpm db:reset && pnpm db:seed               ✓ (migration 0002 applies cleanly)
```

## Seed reality check (via getGroupDashboard against fresh seed)

- Marina Bay: $1,510 gross, 32% occ, 3x boost → `isLowRevenue` true (occupancy arm)
- Riverbend: $640, 55% occ, 1.5x → not flagged
- Summit: $180, 78% occ, 1x → `isLowRevenue` true (revenue arm) — the demo target
- guest@demo.resort wallet: 12,400 pts / GOLD / 62,000 TC; play limits 50,000 / 18,500 (smoke-safe)

## Notes

- `isLowRevenue` implements the packet formula verbatim (`revenue < 0.75×avg || occupancy < 50` when >1 property), so Marina Bay (32% occupancy) is flagged alongside Summit — flag semantics are per the packet; B2/F1 decide presentation.
- `setPropertyCoinsOffer` 1x semantics: retires the promo 101 band and restores the occupancy ladder (packet's literal behavior); >1 retires all active bands and upserts the 101 promo band so the explicit offer always wins. GAMING rules are never touched.
- No commits made (per packet). No `apps/**`, `packages/ui/**`, or doc files touched.

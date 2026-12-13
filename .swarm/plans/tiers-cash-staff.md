# Plan — configurable tiers, cash debits, staff locks (2026-12-13)

Goal: four user-visible changes, one coherent write path.

1. Admins (property + group) can add, edit and delete loyalty tiers. Tier classification
   becomes "highest configured threshold at or below the member's tier credits", group-scoped.
2. `simulateSpend` and show/venue bookings debit the stored-value cash balance in the same
   transaction; cancellations refund it. Insufficient cash is a typed error.
3. Staff Desk offers two explicit pass options: **Scan with camera** and **Upload image**.
4. Staff Desk lists locked members and can unlock them (clears the lock and today's spend,
   with an audit event).

## Lane ownership (one writer per lane)

| Lane | Owns (TOUCH) | Agent |
| --- | --- | --- |
| F foundation | `packages/contracts/src/index.ts`, `packages/core/src/db/schema.ts`, `packages/core/src/wallet/**`, `packages/core/src/limits/service.ts`, `packages/core/src/tiers/**` (new), `packages/core/src/booking/service.ts`, `packages/core/src/index.ts`, `drizzle/migrations/**`, `scripts/db/seed.ts`, `apps/bff-web/src/graphql/**`, `apps/bff-mobile/src/api/dto.ts`, colocated tests | foundation |
| L limits UI | `apps/mfe-limits/src/**` | limits-ui |
| S staff UI | `apps/mfe-shows/src/components/StaffCheckIn.tsx`, `apps/mfe-shows/src/components/MemberLocks.tsx` (new), `apps/mfe-shows/src/lib/api.ts`, colocated tests | staff-ui |
| T tiers UI | `apps/web-shell/src/screens/TiersPanel.tsx` (new), `apps/web-shell/src/shell/nav.ts`, `apps/web-shell/src/shell/Shell.tsx`, `apps/web-shell/src/lib/admin.ts`, `apps/web-shell/src/lib/home.ts`, colocated tests | tiers-ui |
| M loyalty UI | `apps/mfe-loyalty/src/lib/tier.ts`, `apps/mfe-loyalty/src/lib/api.ts`, `apps/mfe-loyalty/src/Widget.tsx`, `apps/mfe-loyalty/src/components/WalletCard.tsx`, colocated tests | loyalty-ui |

Manager owns docs, integration, DB migrate/reset, stack restart, APK rebuild.

## Shared vocabulary

`Tier` becomes `string` (display labels normalise to Title case). Keep `TIER_THRESHOLDS` as the
default seed. Add:

```ts
export type TierConfig = { name: string; minTierCredits: number };
export function tierForTierCredits(tierCredits: number, tiers?: readonly TierConfig[]): string;
```

Without a config the function keeps today's Silver/Gold/Platinum/Chairman answer.

## Database

New `loyalty_tiers`: `id`, `group_id` FK, `name`, `min_tier_credits`, `created_at`.
Unique `(group_id, name)` and `(group_id, min_tier_credits)`; `min_tier_credits >= 0`.

`loyalty_wallets.tier` changes from the `tier` enum to `text` (default `SILVER`). Migration
backfills every existing group with SILVER 0 / GOLD 25000 / PLATINUM 75000 / CHAIRMAN 200000.
Seed inserts the same rows for the demo group and gives the two guest wallets cash:
`guest@demo.resort` = 500000 paise (₹5,000), `vip@demo.resort` = 250000 paise (₹2,500).

New `wallet_cash_entries`: `id`, `account_id`, `entry_type` (`CREDIT`/`DEBIT`), `amount_cents > 0`,
`reason`, `ref_type`, `ref_id`, `idempotency_key` unique, `created_at`.

## GraphQL contract (exact names; UI lanes code against these)

```graphql
type LoyaltyTier { id: ID! name: String! minTierCredits: Int! memberCount: Int! }

loyaltyTiers: [LoyaltyTier!]!                       # any signed-in member, group-scoped
createLoyaltyTier(name: String!, minTierCredits: Int!): LoyaltyTier!   # admin
updateLoyaltyTier(tierId: ID!, name: String, minTierCredits: Int): LoyaltyTier!  # admin
deleteLoyaltyTier(tierId: ID!): Boolean!            # admin

type MemberLock {
  accountId: ID! displayName: String! email: String! propertyId: ID
  propertyName: String locked: Boolean! lockedAt: DateTime
  spentTodayCents: Int! dailyCapCents: Int
}

memberLocks(search: String): [MemberLock!]!         # staff/admin, group-scoped, locked only
unlockMember(accountId: ID!): MemberLock!           # staff/admin
```

`Wallet.tier` becomes `String!` (not the static enum). `simulateSpend` stays `PlayLimits!` and
`bookShow` stays `BookingResult!`; both can raise code `insufficient_funds`.

Errors: extend `ApiErrorCode` with `insufficient_funds`; `mapDomainError` maps
`InsufficientFundsError` with `{ balance, requested }`.

## Write-path rules

- `simulateSpend`: one transaction = ensure limits row, insert cash DEBIT (idempotent on the
  request key), increment `spent_today_cents`, set `locked` at the cap, one `wallet.spent` outbox.
  A replay of the same key must not double-count spend or cash.
- Booking: insert reservation, then debit cash with key `booking:<reservationId>:cash` in the same
  transaction. Cancellation inserts a CREDIT with key `booking:<reservationId>:cash-refund`; a
  replay must not double-refund. Existing points refund stays.
- `unlockMember`: transaction sets `locked=false`, `locked_at=null`, `spent_today_cents=0`, writes
  `limit.unlocked` with `{ accountId, actorId, resetSpentCents }`.
- Tier writes recompute `loyalty_wallets.tier` for the whole group from the new ladder and write
  `tier.config_updated`. Refuse deleting the only 0-credit tier or the last tier.
- Every wallet change keeps the matching ledger/audit row. No dual writes.

## Acceptance

- `pnpm --filter @resort/core test`, `pnpm --filter @resort/bff-web test`, package typechecks.
- UI lanes: package `typecheck`, `lint`, `test` pass after foundation lands.
- 390px layout: two scan buttons stack, locks list readable, tiers rows stack, spend buttons wrap.
- No commits by agents. Report files + command output.

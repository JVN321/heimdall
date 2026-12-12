# P5 integration review — planner #2 (Antigravity)

Reviewed 2026-12-12 against `apps/bff-web/src/graphql/schema.ts`, `apps/web-shell/src/**`,
`apps/workers/src/consumers/**`. Manager action items marked **→**.

## Contract matrix — flags only

| Operation | Available | Flagged / missing | Decision |
| --- | --- | --- | --- |
| `wallet` | points, tier, tierCredits, version | no nextTier | derive client-side from contracts |
| `ledger` | id, points, source, entryType, multiplierBps, moneyCents, createdAt | **no propertyId / property name** | accepted; follow-up field |
| `perks` | id, propertyId?, name, description, category, pointCost, active | no propertyName | accepted |
| `shows` | id, propertyId, title, kind, startsAt, remaining, priceCents | `propertyId` required; no capacity/description | resolve property first |
| `earnPreview` | base/tier/boost/threshold/total, multiplierBps, boostLabel, boostExhausted, occupancyPct | no ruleId/bandId/adjusted/tier | accepted |
| `reservations` | id, propertyId, showId, status, seats, amountCents, pointsQuoted/Earned, earnMultiplierBps, createdAt, checkedInAt | **no show/property join**; staff cannot list other guests | client joins cached shows/properties; staff check-in by id only |
| `bookShow` | reservation + earn | no adjusted flag | accepted |
| `checkInReservation` | reservation, credited, alreadyCheckedIn | no wallet/guest name | accepted |
| `cancelReservation` | returns `Reservation` directly | no `{reservation, refunded}` wrapper | UI must not request a wrapper |
| `limits` | dailyCapCents, spentTodayCents, sessionLimitMinutes, locked | no lockedAt/topUpAllowed/propertyId | accepted (group-wide) |
| `setLimits` | the four limit fields | **no selfLock/forceLock/topUp mutation** | T5 must simulate blocked top-up honestly |
| `simulateSpend` | the four limit fields | no `lockedNow` | infer from `locked` |
| `setOccupancy` | id, slug, name, occupancyPct | no version/multiplier | compute band client-side |

## Prop contract (`ShellScope`)

**Verdict:** would not pass typecheck as originally written.

- `remotes.d.ts` used `ComponentType<Record<string, unknown>>` — hides missing props and
  `string | null` mismatches.
- `selectedPropertyId` is `string | null`; `ShellScope.propertyId` is `string | undefined`.
- T1 `ShowsWidget`/`LimitsWidget` still required their old props.

**Fix (dispatched to T6a):**
1. `src/shell/scope.ts` exports `ShellScope`.
2. `remotes.d.ts` uses `ComponentType<import("./shell/scope.js").ShellScope>` inside each
   `declare module` block (inline import keeps it ambient).
3. `Shell.tsx` builds `scope` with `propertyId: selectedPropertyId ?? undefined` and spreads it
   into all three widgets.
4. T4/T5 must confirm `Widget(props: ShellScope = {})`.

## SSE contract

- Wire format: unnamed `message` event, `data: {type, payload, receivedAt}` — use `onmessage`.
- **Fan-out is global.** Account-scoped events must be filtered by
  `payload.accountId === account.id`; `property.*` applies to all.
- Event payloads:
  - `wallet.credited` / `wallet.debited` — accountId, propertyId, points, totalPoints, source, multiplierBps, ledgerId
  - `reservation.created` — reservationId, accountId, propertyId, showId, seats, amountCents, pointsQuoted, multiplierBps, remaining
  - `reservation.checked_in` — reservationId, accountId, propertyId, pointsEarned, multiplierBps (fires with `wallet.credited`)
  - `reservation.cancelled` — reservationId, accountId, propertyId, showId, seats
  - `limit.locked` — accountId, reason, spentTodayCents, dailyCapCents
  - `property.occupancy_changed` — propertyId, occupancyPct, source, version (no accountId)
- Fragmented query keys across host/remotes: invalidate `wallet`, `ledger`, `shows`,
  `reservations`, `limits`, `earnPreview`, `earn-preview`, `properties`, `shell`.
- Deduplicate toasts by `eventId`; check-in emits two events in one transaction.

## Top risks and mitigations

1. Stale widget props masked by ambient types → typed `ShellScope` in `remotes.d.ts` (T6a).
2. Fragmented query keys → broad root-prefix invalidation (T6a).
3. `/events` 501 in `bff-web` + global fan-out → filter by accountId; dev proxy is the demo path;
   wire the BFF endpoint before a non-dev demo.
4. Capacitor `webDir` → `"www"` with remote dirs (T8).
5. Duplicate check-in toasts → eventId dedupe (T6a).

## 10-item commit checklist

1. T4/T5 Widgets accept `ShellScope = {}`.
2. `remotes.d.ts` + `Shell.tsx` typed scope, `null → undefined`.
3. No GraphQL selection for `LedgerEntry.propertyId`, `Reservation.show`, `BookingResult.earnAdjusted`, `cancelReservation.refunded`, `selfLock`.
4. `Idempotency-Key` on `redeemPerk`, `bookShow`, `setLimits`, `simulateSpend`.
5. No cross-MFE or `@resort/core` imports in `apps/mfe-*/src` or `web-shell`.
6. No `propertyId` in limits queries/keys.
7. Remote `main.tsx` uses dynamic imports only (no top-level JSX/static react).
8. SSE: `onmessage`, accountId filter, all 9 prefixes invalidated.
9. `pnpm typecheck && pnpm lint && pnpm test` exits 0.
10. Builds emit shell `index.html` + three `remoteEntry.js`.

## T7 / T8 refinements

- **T7:** add `CopyRspackPlugin` for `public/**`; register `sw.js` only outside Capacitor;
  network-only for `/graphql`, `/events`, `remoteEntry.js`; run smoke with
  `PERSISTED_QUERIES` unset and workers + Debezium up.
- **T8:** `webDir: "www"`; verify `www/remotes/mfe-*/remoteEntry.js`; final APK rebuild after T7;
  APK networking (relative `/graphql`) remains out of scope unless an API base is configured.

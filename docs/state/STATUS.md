# STATUS — P1 green, P2 in progress (updated: 2026-12-12 14:33 IST)

One line per truth. The manager rewrites this at every gate and every 90 minutes.
If it is not here, it does not exist.

## Current phase
**P2 — Core domain + outbox** (in progress). Gate: `pnpm test:core`.

## Green (verified, command + date)
- [x] P0: typecheck 13/13, lint 13/13, 12 tests, compose healthy, doctor 20/21 (2026-12-12)
- [x] P1: schema 17 tables + migration `0000_stale_hellfire_club.sql` (2026-12-12)
- [x] P1: `pnpm gate:p1` — reset + seed + 5 DB tests + 9 earn tests (2026-12-12)
- [x] Seed: 3 properties (32/55/78% occupancy), Gold guest, admin, staff, 7 venues (2026-12-12)
- [x] Earn invariants: 3x beats 1.5x, GAMING never boosted, budget exhaustion falls back,
      threshold once, quote == commit math (2026-12-12)

## In progress
| Phase | Lane | Owner | Since | Notes |
| --- | --- | --- | --- | --- |
| P2 | L1 | manager | 14:33 | wallet/ledger/outbox transaction, booking, limits, session auth |

## Broken / red
_none_

## Next three actions
1. `wallet.credit/debit` + `booking.create/cancel` writing ledger + outbox in one transaction.
2. `limits.set/evaluate` + `topUp` blocked when cap reached or locked (group-wide).
3. Session auth (scrypt password + HMAC cookie) + idempotency middleware.

## Frozen (do not touch)
- `ARCHITECTURE.md` decisions (schema, earn model, group wallet, no gaming boosts)
- `docs/10-PHASED-EXECUTION-PLAN.md` phase order
- `drizzle/migrations/**` without an L0 task

## Phase ledger
| Tag | Phase | Result | Date |
| --- | --- | --- | --- |
| `phase-0` | P0 Ground truth | green (20/21 checks, 0 required failures) | 2026-12-12 |
| `phase-1` | P1 Schema + earn engine | green (14 tests, gate:p1) | 2026-12-12 |

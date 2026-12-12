# STATUS — P0 green (updated: 2026-12-12 13:33 IST)

One line per truth. The manager rewrites this at every gate and every 90 minutes.
If it is not here, it does not exist.

## Current phase
**P1 — Schema + earning engine** (ready to start). Gate:
`pnpm db:reset && pnpm db:seed && pnpm test:db && pnpm test:earn`.

## Green (verified, command + date)
- [x] `pnpm install` — 438 packages, lockfile policy passed (2026-12-12)
- [x] `pnpm typecheck` — 13/13 packages (2026-12-12)
- [x] `pnpm lint` — 13/13 packages (2026-12-12)
- [x] `pnpm test` — 12 tests green: core config 4, bff-web 3, bff-mobile 2, workers 3 (2026-12-12)
- [x] `pnpm doctor:env` — 20/21, 0 required failures (2026-12-12)
- [x] compose stack healthy: postgres 18 (`wal_level=logical`), mongo 8 (`rs0` PRIMARY), valkey 9, redpanda, console (2026-12-12)
- [x] `bff-web :4001/healthz` + `bff-mobile :4002/api/v1/health` respond (2026-12-12)
- [x] `gradle build` in `apps/legacy-soap` + live SOAP `:8090/cage` returns XML (2026-12-12)

## In progress
| Phase | Lane | Owner | Since | Notes |
| --- | --- | --- | --- | --- |
| — | — | — | — | P1 not dispatched yet |

## Broken / red
- `.env` absent (warn only; `packages/core` defaults make local boot work). Create from `.env.example` before P1 migrations.

## Next three actions
1. L0: Drizzle schema + migrations for every table in `ARCHITECTURE.md` §5.5 (P1).
2. L0: seed 3 properties (one at 32% occupancy), 4 tiers, 2 guests, 8 shows.
3. L0: `quoteEarn()` + table-driven invariant tests (3x beats 1.5x, threshold once, GAMING never boosted, quote == commit).

## Frozen (do not touch)
- `ARCHITECTURE.md` decisions (schema, earn model, group wallet, no gaming boosts)
- `docs/10-PHASED-EXECUTION-PLAN.md` phase order
- `packages/contracts` vocabulary without an L0 task

## Phase ledger
| Tag | Phase | Result | Date |
| --- | --- | --- | --- |
| `phase-0` | P0 Ground truth | green (20/21 checks, 0 required failures) | 2026-12-12 |

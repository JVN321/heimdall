# STATUS — P4 green, P3 in flight (updated: 2026-12-12 15:20 IST)

One line per truth. The manager rewrites this at every gate and every 90 minutes.
If it is not here, it does not exist.

## Current phase
**P3 — BFF pair** (two worker lanes in flight) · **P4 done** · P5/P6 plan requested from Antigravity.

## Green (verified, command + date)
- [x] P0: toolchain, compose, doctor 20/21 (2026-12-12)
- [x] P1: 17 tables, migration, seed, 14 tests (`gate:p1`) (2026-12-12)
- [x] P2: wallet/booking/limits/sessions/idempotency, 31 core tests (2026-12-12)
- [x] P4: Debezium connector RUNNING; `pnpm cdc:smoke` **3/3 hops** (2026-12-12)
  - broker hop 932 ms cold (462 ms warm on the first probe)
  - `wallet.smoke` → Mongo doc `_id` present; Valkey key deleted, `deleted=1`
- [x] scripts typechecked (`pnpm typecheck:scripts`) (2026-12-12)

## In progress
| Phase | Lane | Owner | Since | Notes |
| --- | --- | --- | --- | --- |
| P3 | L2 | DeepSeek child `ses_d9680202…` | 14:45 | bff-web GraphQL (Yoga/Pothos/cookies) |
| P3 | L3 | DeepSeek child `ses_d9680201…` | 14:45 | bff-mobile REST (OpenAPI/Scalar/ETag) |
| P5/P6 | — | Antigravity planner `…72bc4628…` | 15:18 | plan only; writes no code |

## Broken / red
_none_

## Next three actions
1. Review both BFF lane reports; run `pnpm typecheck && pnpm test` at the BFF gates.
2. Save the Antigravity P5/P6 plan to `.swarm/plans/`, validate packets, dispatch L4/L5 workers.
3. Wire bff-web `/events` to the SSE fan-out (`:4010`) when P4's stream is visible in the UI.

## Frozen (do not touch)
- `ARCHITECTURE.md` decisions (schema, earn model, group wallet, no gaming boosts)
- `drizzle/migrations/**`, `packages/contracts/**` outside L0
- `.github/**` outside L8

## Phase ledger
| Tag | Phase | Result | Date |
| --- | --- | --- | --- |
| `phase-0` | P0 Ground truth | green (20/21 checks) | 2026-12-12 |
| `phase-1` | P1 Schema + earn engine | green (14 tests) | 2026-12-12 |
| `phase-2` | P2 Write path | green (31 tests) | 2026-12-12 |
| `phase-4` | P4 CDC spine | green (3/3 hops, 932 ms cold) | 2026-12-12 |

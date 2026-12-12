# STATUS — P4 green, P3 in flight (updated: 2026-12-12 15:20 IST)

One line per truth. The manager rewrites this at every gate and every 90 minutes.
If it is not here, it does not exist.

## Current phase
**P5 + P6 complete and tagged** (`phase-5`, `phase-6`). Next: P7 legacy, P8 observability, P9 security (deferred), P10 demo.

## Green (verified, command + date)
- [x] P0: toolchain, compose, doctor 20/21 (2026-12-12)
- [x] P1: 17 tables, migration, seed, 14 tests (`gate:p1`) (2026-12-12)
- [x] P2: wallet/booking/limits/sessions/idempotency, 31 core tests (2026-12-12)
- [x] P4: Debezium connector RUNNING; `pnpm cdc:smoke` **3/3 hops** (2026-12-12)
  - broker hop 932 ms cold (462 ms warm on the first probe)
  - `wallet.smoke` → Mongo doc `_id` present; Valkey key deleted, `deleted=1`
- [x] scripts typechecked (`pnpm typecheck:scripts`) (2026-12-12)
- [x] P3 L3: bff-mobile typecheck + 6/6 tests + lint (2026-12-12)
- [x] P3 L2: bff-web typecheck + 8/8 tests + lint; live curl login/wallet/properties (2026-12-12)
- [x] P5 T1: 4 builds + 4 artifacts + headless-Chrome remote mount (2026-12-12)
- [x] P5 T2: shell auth/roles/switcher, build + dev curl 200 (2026-12-12)
- [x] P5 T3: loyalty wallet/ledger/perks/admin, 125,810 B artifact (2026-12-12)
- [x] P5 T5: limits cap/timer/simulation/lock, 125,759 B artifact (2026-12-12)
- [x] P6 T8: APK 12.5 MB, www remotes verified, typecheck/lint/build pass (2026-12-12)
- [x] P5 T6a: SSE live, accountId filter, typed scope, offline drawer (2026-12-12)
- [x] P5 T4: shows/booking/QR/check-in, live smoke, 125,749 B artifact (2026-12-12)
- [x] Core venue category fix + regression (DINING quotes 375) (2026-12-12)
- [x] Workspace gate: typecheck/lint/test/build 13/13 (2026-12-12)
- [x] Rebrand to Heimdall + PROGRESS.md + README + ARCHITECTURE §8 (2026-12-12)
- [x] P5 T7: 8/8 smoke pass, manifest + SW, title Heimdall (2026-12-12)
- [x] P6: final APK 14.3 MB, app_name Heimdall, www remotes embedded (2026-12-12)
- [x] Final live check: shell 200, manifest/SW 200, login+wallet via proxy (2026-12-12)
- [x] RUNBOOK + stack/smoke/test scripts committed (2026-12-12)
- [x] Tests: unit 75/75, API 12/12, UI 15/15, mobile 3/3, `test:all` green (2026-12-12)
- [x] Android 17 emulator: login, wallet, venues, ×3, SSE Live verified (2026-12-12)
- [x] BrandMark H + CAP_SERVER_URL dev-server support; production APK rebuilt (2026-12-12)
- [x] Core idempotency replay fixed (cause chain) + regression test, 32/32 (2026-12-12)

## In progress
| Phase | Lane | Owner | Since | Notes |
| --- | --- | --- | --- | --- |
| P3 | L2 | DeepSeek child | 14:45 | **green**: GraphQL, cookies, PQ strict mode, 8 tests |
| P3 | L3 | DeepSeek child | 14:45 | **green**: 15 routes, 6 tests, OpenAPI/Scalar, ETag |
| P5 | L4 | 1 worker | 16:56 | T3/T4/T5/T6a/T8 **green** · T7 PWA+smoke in flight |

## Broken / red
_none_

## Next three actions
1. Apply planner #2 checklist to T4/T5/T6a before commit (SSE filter, typed scope, keys).
2. Gate T4/T5/T6a; run `pnpm typecheck && pnpm lint && pnpm test` across the workspace.
3. T7 PWA + manual smoke → rebuild T8 APK → tag P5/P6.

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
| `phase-3` | P3 BFF pair | green (14 tests total, live curl) | 2026-12-12 |
| `phase-4` | P4 CDC spine | green (3/3 hops, 932 ms cold) | 2026-12-12 |
| — | P5/P6 plan | Antigravity 8 packets saved | 2026-12-12 |
| `phase-5` | P5 Web prototype | green (8/8 smoke, 13/13 gate) | 2026-12-12 |
| `phase-6` | P6 Android APK | green (14.3 MB, Heimdall) | 2026-12-12 |

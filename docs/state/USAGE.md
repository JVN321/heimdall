# USAGE — orchestration budget & routing ledger

Append-only. One row per dispatched task. The manager is the only writer.

**Active planner:** DeepSeek manager (planner slot: user assigned Antigravity; not dispatched yet — P1 was single-lane)
**Active workers:** none for P0 (manager executed inline; scaffolding is L0-only and not parallel-safe yet)
**Concurrency:** 2 workers default, 3 max

## Slot health (manager checks before every wave)

| Slot | Model / tool | Status | Checked at | Notes |
| --- | --- | --- | --- | --- |
| Planner | Antigravity / gemini-4-hydrogen | up | 2026-12-12 15:18 | P5/P6 plan delegated (`…72bc4628…`) |
| Planner fallback | DeepSeek manager | up | 2026-12-12 13:33 | planned + executed P0 inline |
| IDE implementer | Antigravity | not used | 2026-12-12 13:33 | no UI phase yet |
| Workers | DeepSeek (opencode subagent) | available | 2026-12-12 13:33 | first dispatch at P1 |
| Gates | local shell + Docker | up | 2026-12-12 13:33 | 15 GiB host, 6.7 GiB free |

## Per-phase caps (agent wall minutes)

| Phase | Cap | Spent | Gate |
| --- | --- | --- | --- |
| P0 | 40 | ~35 (est.) | `pnpm doctor:env` · **green** |
| P1 | 90 | ~26 (est.) | `pnpm gate:p1` · **green** |
| P2 | 90 | 5 | `pnpm test:core` |
| P3 | 90 | ~55 (2 lanes) | `pnpm test:bff` · **green** |
| P4 | 90 | ~30 | `pnpm gate:p4` · **green** |
| P5 | 150 | ~110 | **complete**, tagged phase-5 |
| P6 | 60 | ~50 | **complete**, tagged phase-6 |
| P7 | 60 | 0 | `pnpm test:legacy` |
| P8 | 60 | 0 | `pnpm alerts:verify` |
| P9 | 60 | 0 | `pnpm gate:security` |
| P10 | 90 | 0 | `pnpm demo:cold` ×3 |

## Task ledger

| ts | phase | lane | role | model | wall min | requests | retries | gate | notes |
| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |
| 2026-12-12 13:20 | P0 | L0 | manager | deepseek | 25 | 12 | 0 | pass | monorepo + 13 packages + compose + doctor + CI |
| 2026-12-12 13:26 | P0 | L0 | manager | deepseek | 5 | 6 | 3 | pass | `pnpm install` (build-script approval), postgres 18 volume fix |
| 2026-12-12 13:30 | P0 | L7 | manager | deepseek | 5 | 4 | 2 | pass | Java toolchain: JRE-only host → foojay auto-provision |
| 2026-12-12 13:33 | P0 | — | manager | deepseek | 3 | 1 | 0 | pass | `pnpm gate:0` green, tag `phase-0` |
| 2026-12-12 14:25 | P1 | L0 | manager | deepseek | 22 | 9 | 2 | pass | schema 17 tables, seed, migration, earn docs alignment |
| 2026-12-12 14:33 | P1 | L0 | manager | deepseek | 4 | 3 | 1 | pass | gate:p1 green (14 tests), tag `phase-1` |
| 2026-12-12 14:50 | P3 | L2 | worker | deepseek | 45 | 13 | 2 | pass | bff-web GraphQL, cookies, PQ, 8 tests |
| 2026-12-12 15:42 | P3 | — | manager | deepseek | 6 | 3 | 0 | pass | live curl proof + phase-3 tag |
| 2026-12-12 14:50 | P3 | L3 | worker | deepseek | 38 | 11 | 2 | pass | bff-mobile: 15 routes, 6 tests, OpenAPI/Scalar/ETag |
| 2026-12-12 15:34 | P3 | L1 | manager | deepseek | 5 | 2 | 1 | pass | idempotency cause-chain fix + regression test |
| 2026-12-12 15:05 | P4 | L6 | manager | deepseek | 18 | 7 | 3 | pass | Debezium + 4 workers + SSE + smoke 3/3 |
| 2026-12-12 15:18 | P5/P6 | — | planner | antigravity/gemini-4-hydrogen-high | 6 | 1 | 0 | pass | 8 packets T1-T8 saved to `.swarm/plans/` |
| 2026-12-12 15:26 | P5 | L4 | worker | deepseek | 29 | 9 | 2 | pass | T1: 4 builds, 4 remoteEntry artifacts, headless mount |
| 2026-12-12 15:55 | P5 | L4 | worker | deepseek | 24 | 8 | 1 | pass | T2: auth, roles, switcher, remote mount |
| 2026-12-12 16:05 | P5 | L4 | 3 workers | deepseek | — | — | — | pending | T3/T4/T5 dispatched in parallel |
| 2026-12-12 16:48 | P5 | L4 | worker | deepseek | 40 | 12 | 2 | pass | T4 shows + live headless smoke |
| 2026-12-12 16:52 | P5 | L1 | manager | deepseek | 8 | 3 | 1 | pass | venue category fix + regression |
| 2026-12-12 16:56 | P5 | L4 | worker | deepseek | 24 | 8 | 2 | pass | T7 PWA + 8/8 smoke |
| 2026-12-12 17:26 | P6 | L5 | manager | deepseek | 8 | 3 | 1 | pass | final APK 14.3 MB, Heimdall app name |
| 2026-12-12 16:32 | P5 | L4 | worker | deepseek | 27 | 8 | 1 | pass | T5 limits |
| 2026-12-12 16:33 | P6 | L5 | worker | deepseek | 41 | 12 | 2 | pass | T8 Capacitor APK 12.5 MB |
| 2026-12-12 16:15 | P5 | L4 | worker | deepseek | 33 | 9 | 2 | pass | T6a SSE, accountId filter, typed scope, offline drawer |
| 2026-12-12 16:15 | P6 | L5 | worker | deepseek | — | — | — | pending | T8 Capacitor APK (dry run) |
| 2026-12-12 16:18 | P5 | — | planner | antigravity/gemini-4-hydrogen | — | — | 1 | pending | planner #2 integration review (first dispatch quoting error) |

## Routing events

| ts | trigger | from | to | handoff packet written | notes |
| --- | --- | --- | --- | --- | --- |
| 2026-12-12 13:33 | Antigravity not needed at P0 | hydrogen/antigravity | deepseek manager | n/a | documented so P5 can flip back for the visual loop |

## Open questions for the planner

1. Does P5's admin property switcher live in `mfe-loyalty` or `web-shell`? (Current: `mfe-loyalty`, because it renders loyalty config.)
2. Is the demo clock 09:00–17:00 both days, or a single 24 h run? Affects §3 wall-clock map only, not phase order.
3. P1 decision needed: emit migrations with `drizzle-kit generate` (SQL files) — confirm `drizzle-kit` 0.31 CLI syntax before writing 16 tables.

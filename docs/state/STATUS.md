# STATUS — Grainient + shadcn/ui + Role Workspaces green (updated: 2026-12-12 23:55 IST)

One line per truth. The manager rewrites this at every gate and every 90 minutes.
If it is not here, it does not exist.

## Current phase
**R7 Role-based workspaces, WebGL2 Grainient shader & shadcn/ui wave complete.** Next: P7 legacy,
P8 observability, P9 security (deferred), P10 demo.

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
- [x] R0: light-first tokens, mark, 20 sketch icons, `docs/12-DESIGN-LANGUAGE.md` (2026-12-12)
- [x] R1: shell app bar, 5-tab nav, summary Home, theme switcher, account sheet (2026-12-12)
- [x] R2–R4: Wallet / Book / Limits re-cut; each lane typecheck + test + lint green (2026-12-12)
- [x] R5: real QR + `hd1:` HMAC pass, replay/tamper/cross-property rejected; 18 unit + 15 E2E (2026-12-12)
- [x] R6: workspace typecheck/lint/test 13/13, UI smoke 25/25, screenshots in `docs/screens/` (2026-12-12)
- [x] F1–F4: sign-up, team management, venue creation, property-admin seed; 50 core + 29 bff tests (2026-12-12)
- [x] F5: native BiometricPrompt gates limit saves; camera capture + jsQR; resume refresh (Android 17) (2026-12-12)
- [x] Feature/admin E2E: 28 + 9 checks; pass E2E 16; API 11 (2026-12-12)
- [x] F7: team/venue edit+delete, profile+password, expired-pass preview; F8: real stored-value top-up (2026-12-12)
- [x] Bridge tag fixed (`<script defer>`), native camera + biometric prompt re-verified on Android 17 (2026-12-12)
- [x] L0: Noir + champagne tokens, glass primitives, Sora/Manrope, brand assets (2026-12-12)
- [x] L1: login/Home/app bar/rail/tab dock/account sheet re-skinned (2026-12-12)
- [x] L2–L4: loyalty/shows/limits swept to glass; QR quiet zone + red lock preserved (2026-12-12)
- [x] L5: runtime API base + bearer login + CORS + SSE base; bundled APK transport (2026-12-12)
- [x] L7: `verify-wiring` 14/14; `pnpm test` 13/13; UI 27/27; API 11/11; pass 18/18 (2026-12-12)
- [x] Web shell + 3 remotes build; APK rebuilt 15 MB (2026-12-12)
- [x] Docs: 15/16, ARCHITECTURE §8.8/§8.9, README, RUNBOOK, PROGRESS, Excalidraw (2026-12-12)
- [x] R7 U1: WebGL2 `GrainientPattern` shader (`#120f17` → `#f97316`, no grid mesh), 12 shadcn/ui primitives, white/orange frosted glass, production copy rule (2026-12-12)
- [x] R7 B1–B2: `offer_title` migration `0002_slow_post.sql`, core property/analytics services (103), GraphQL (83), Mobile REST `/api/v1/staff/*` (9), Workers (4) (2026-12-12)
- [x] R7 F1–F4: Role workspaces (Guest `coins/$1` picker, Staff Desk/Events only, Property Admin Dashboard/Team/Events/Logs, Group Admin Overview w/ low-revenue flag + Properties CRUD) (2026-12-12)
- [x] R7 Verify: DeepSeek V4.1 Flash independent audit green (`typecheck`/`lint`/`test`/`build` 13/13, 243 tests, wiring 14/14, pass 18+16, features 30/30, API+CDC 12/12, UI 37/37, admin 14/14, APK 15 MB, 25 screenshots, Excalidraw 53 elements) (2026-12-12)

- [x] U1 flat obsidian tokens + CSS ambient + DropdownMenu + Skeleton (27 UI tests) (2026-12-13)
- [x] U2 shell top bar + custom quick access + skeletons; 60/60 mobile checks (2026-12-13)
- [x] U3 flat MFEs + Wallet/Book/Limits skeletons; 60/60 at 390/360 (2026-12-13)
- [x] U4 INR/India seed + formatters; API verified (2026-12-13)
- [x] U5 iOS Xcode project generated + `cap:sync:ios` (compile unverified) (2026-12-13)
- [x] U6 legacy cage ingress + HTML simulator, idempotent replay (2026-12-13)
- [x] C1 read-through cache: 1 miss + 9 hits, CDC invalidation 690–721 ms (2026-12-13)
- [x] S1 Semgrep/Gitleaks/Trivy/zizmor + blocked PR (2026-12-13)
- [x] O1 OTLP traces/metrics, Grafana dashboards + 2 alerts (2026-12-13)
- [x] QR proof: `test:pass` 18/18, `smoke:pass` 16/16 (2026-12-13)
- [x] K1 rubric audit: 80/100 then post-fix 84/100; gaps closed in `docs/state/RUBRIC-CHECK-2026-12-13.md` (2026-12-13)
- [x] k6 smoke: 10 VUs ×10s, 360 req, 0 failed, p95 292.9 ms (`docs/PERF-PROOF.md`) (2026-12-13)
- [x] Security: local scans 0 high/critical; `security-demo/sql-injection` blocked (2026-12-13)

## In progress
| Phase | Lane | Owner | Since | Notes |
| --- | --- | --- | --- | --- |
| P7 | legacy | unassigned | — | real JAX-WS + ACL adapter |
| P8 | observability | unassigned | — | OTel wiring, dashboards, alerts |
| P10 | demo | unassigned | — | deck, video, rehearsals |

## Broken / red
- `observe-check` 3 WARNs: producer-link + cache.hit/miss metrics need a BFF restart with the new core hooks (code added; restart pending).
- iOS compile/simulator unverified on Linux.

## Next three actions
1. P7: replace the JDK HttpServer stub with JAX-WS and wire the anti-corruption adapter.
2. P8: export traces from both BFFs + workers and land the four alerts.
3. P10: record the Noir demo pass and export the deck.
2. Run `pnpm test:all` once and tag the redesign.
3. Open P7 (legacy SOAP) and P8 (observability) packets from `docs/13-REDESIGN-PLAN.md` §7.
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

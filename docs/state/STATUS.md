# STATUS — Flat Vice Noir + Grafana live metrics (updated: 2026-12-13 14:48 IST)

One line per truth. The manager rewrites this at every gate and every 90 minutes.
If it is not here, it does not exist.

## Current phase
**Vice Noir (GTA VI) reinstated** across shell, remotes, APK and the landing page, with the flat
structure kept (no box-in-box, overlays-only elevation). Demo DB re-seeded to the canonical 9-account
set after test pollution was cleared; phone fit verified at 390/360/411. **Next: P10 — deck, video,
rehearsals, submission.**

## Green (verified, command + date)

- [x] P0: toolchain, compose, doctor 20/21 (2026-12-12)
- [x] P1–P6: schema/earn, write path, BFF pair, CDC spine, web shell + 3 MFEs, Android APK (2026-12-12)
- [x] F1–F8: sign-up, team/venue/property CRUD, profile/password, expired pass, stored-value top-up (2026-12-12)
- [x] F9–F11: configurable tier ladder, cash debits/refunds, staff unlock + camera/upload desk (2026-12-13)
- [x] F12–F13: pace forecast (rate/cap clock/points/tier/visits) and on-demand pass QR + token copy (2026-12-13)
- [x] F14: perk redemption issues a signed 7-day `hp1:` voucher; staff validates once, replay/expiry/tamper rejected (2026-12-13)
- [x] R1–R7: shell/Home/tabs, Wallet/Book/Limits, real QR, role workspaces, coins/₹1, dashboards (2026-12-12/13)
- [x] U1–U4: flat obsidian tokens, CSS ambient background, custom quick-access listbox, skeletons, INR data (2026-12-13)
- [x] U5: Capacitor iOS Xcode project generated + `cap:sync:ios` (compile unverified on Linux) (2026-12-13)
- [x] U6: legacy cage ingress (`/api/v1/legacy/game-play`) + HTML simulator `:8095`, idempotent replay (2026-12-13)
- [x] C1: read-through Valkey cache, 6 surfaces, 1 miss + 9 hits, CDC invalidation 690–756 ms (2026-12-13)
- [x] S1: Semgrep/Gitleaks/Trivy/zizmor/CodeQL workflow + 10 repo rules + CodeRabbit; local scans 0 blocking (2026-12-13)
- [x] O1: OTLP traces/metrics in BFFs + workers, single-writer business counters (`metrics` consumer), 2 dashboards, 2 alert rules, `observe-check` 34 PASS (2026-12-13)
- [x] K1: independent rubric check **80/100** then post-fix **84/100** (`docs/state/RUBRIC-CHECK-2026-12-13.md`) (2026-12-13)
- [x] Unit/integration: **505 tests** across 12 packages (core 156 · bff-web 96 · bff-mobile 18 · observability 20 · ui 29 · mfe-loyalty 19 · workers 10 · mfe-shows 88 · mfe-limits 42 · web-shell 17 · domain 7 · mobile 3) (2026-12-13)
- [x] HTTP E2E: features 60/60, admin 14/14, UI 44/44, API 12/12, pass 16/16, pass unit 18/18 (2026-12-13)
- [x] Wiring 19/19 (cookie + bearer for 9 roles, CORS, SSE, shell + 3 remotes) (2026-12-13)
- [x] Mobile viewport 64/64 at 390×844 **and** 360×800; 9-role quick access; centred modals; Tiers panel fits (2026-12-13)
- [x] Cache proof: 2 miss + 18 hit, invalidation 358 ms, refresh miss (`pnpm test:cache`) (2026-12-13)
- [x] CDC proof: 3/3 hops in **527 ms** (`pnpm cdc:smoke`) (2026-12-13)
- [x] k6 smoke: 10 VUs ×10 s, **390 requests, 0 failed, p95 272 ms** (`pnpm k6:smoke`) (2026-12-13)
- [x] APK 13.6 MB (v1.6, versionCode 7), app name Heimdall; 25+ screenshots; Mermaid diagrams canonical
  (`docs/diagrams/heimdall-architecture.mmd`, `runtime-topology.mmd`) (2026-12-13)
- [x] Configurable tier ladder: add/rename/retier/remove, group reclassification, 0-credit base guard,
  `tier.config_updated` on `domain.tier.v1`; Tiers tab for property + group admins (2026-12-13)
- [x] Cash debits: `simulateSpend` + `bookShow` debit stored value in-transaction, cancellation refunds
  only an existing debit, `insufficient_funds` typed; seeded ₹5,000/₹2,500 opening balances (2026-12-13)
- [x] Staff support: locked-member list + unlock (clears lock and today's spend, `limit.unlocked`);
  Desk offers camera scan and gallery upload (2026-12-13)
- [x] Pace forecast: last-hour simulator rate, projected cap clock, points/tier at cap, 180-day
  GAMING visits to the next rung; read-only `playForecast`, nulls instead of invented rates (2026-12-13)
- [x] Pass viewer: Bookings/Passes hide the QR until **View pass**; centered dialog shows QR +
  full `hd1:` token + clipboard copy with fallback; 390px verified (2026-12-13)
- [x] Perk vouchers: redemption row + `hp1:` token + DEBIT + outbox in one transaction; guest
  Passes list; staff scan validates once; `perk_invalid`/`perk_expired`; `domain.perk.v1` (2026-12-13)
- [x] One-command boot: `pnpm stack:up` starts Docker infra (Postgres, Mongo, Valkey, Redpanda,
  Debezium) + DB reset/seed + CDC connector + all seven host apps; `NO_RESET`, `OBSERVE`, `ONLY`
  variants, `stack:status/logs/down/restart` (2026-12-13)

## In progress

| Phase | Owner | Notes |
| --- | --- | --- |
| P10 | unassigned | deck, video, rehearsals; `docs/05-DEMO-SCRIPT.md` rewritten and truthful |
| P7 optional | unassigned | real JAX-WS + JSON⇄SOAP adapter + MCP tool (currently target design) |
| P8 optional | unassigned | `outbox.write`/`limit.recordSpend` spans, log shipping (traces/metrics/dashboards/alerts already live) |

## Broken / red

- **No git remote** → security workflow has never run on GitHub; no real PR, required checks or
  branch-protection screenshot. The proof is the local unmerged `security-demo/sql-injection` branch.
- **iOS compile/simulator** unverified (Linux host; project generated and synced).
- **Legacy adapter/MCP** not built; cage ingress/simulator/settler are working.
- **Video** not recorded; the 12-slide light deck is built (`docs/deck/heimdall-deck.html` / `.pdf`).

## Next three actions

1. Record the 15-minute pass using `docs/05-DEMO-SCRIPT.md` and the deck at `docs/deck/`.
2. If a remote exists, push `security-demo/sql-injection`, capture the red checks + blocked merge,
   and enable branch protection; otherwise keep the local-branch wording.
3. On a Mac, run `pnpm --filter @resort/mobile build:ios` and capture one simulator screen.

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
| `phase-3` | P3 BFF pair | green (live curl) | 2026-12-12 |
| `phase-4` | P4 CDC spine | green (3/3 hops) | 2026-12-12 |
| `phase-5` | P5 Web prototype | green | 2026-12-12 |
| `phase-6` | P6 Android APK | green | 2026-12-12 |
| `plan-18/19` | Flat UI + iOS + cache/security/observability/legacy | green (independent check 80→84) | 2026-12-13 |

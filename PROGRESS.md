# PROGRESS — Heimdall

**What this is:** resort loyalty, show booking and play-limit platform (Brief #06).
**Updated:** 2026-12-13 14:48 IST · Flat Vice Noir (solid background) + single-writer Grafana metrics + APK v1.6

---

## 1. Snapshot

| Area | State | Evidence |
| --- | --- | --- |
| Monorepo + compose stack | ✅ done | 13 packages, 5 containers healthy, `doctor:env` 20/21 |
| Database + earn engine | ✅ done | 20 tables (incl. `loyalty_tiers`, `wallet_cash_entries` via `0003_freezing_the_professor.sql`), seed |
| Core write & query path | ✅ done | wallet/booking/limits/sessions/idempotency/top-up/tiers/cash/accounts/property CRUD/analytics/cache, **145** tests |
| Web BFF (GraphQL) | ✅ done | **89** tests, live login/wallet/earn/tier CRUD/role analytics/property CRUD/team delete/venue/audit logs/member locks |
| Mobile BFF (REST) | ✅ done | **18** tests, OpenAPI 3.1 + Scalar + ETag + `/api/v1/staff/*` + legacy cage ingress + coins/₹1 property rates |
| CDC spine | ✅ done | Debezium → Redpanda, **5 consumers** (**8** tests incl. `show.*` / `account.deleted` / `cage`), smoke 3/3 hops in 527 ms |
| Web UI (shell + 3 MFEs) | ✅ done | Role-isolated workspaces (`GUEST`, `STAFF` Desk/Events, `PROPERTY_ADMIN`, `GROUP_ADMIN`), coins/₹1 property picker |
| UI reset (plan 18) | ✅ done | Vice Noir night-abyss + coral + sunset moments, CSS-only ambient haze (no WebGL), flat surfaces, custom accessible dropdown, skeletons, centred modals |
| Shell + Home + tabs (R1) | ✅ done | app bar, role-scoped tab bar, summary Home, theme switcher, account sheet |
| Wallet / Book / Limits re-cut (R2–R4) | ✅ done | above-the-fold hero + one primary action per screen; 3 lanes gated |
| QR pass + scan (R5) | ✅ done | real model-2 QR, `hd1:` HMAC token, replay/tamper/cross-property rejected, native bridge injected |
| Accounts (F1–F4) | ✅ done | public sign-up, team list/create/suspend, property-admin seed, escalation + IDOR tested |
| Venues (F3) | ✅ done | create/edit/delete venue, true capacity exposed, `remaining` recomputed from sold seats, outbox events |
| Account admin (F7) | ✅ done | team edit + password reset, profile edit, self-service password change, expired-pass preview |
| Stored value (F8) | ✅ done | `topUp` with cash balance + `wallet_topups`, limit guard, idempotent replay |
| Tier program (F9) | ✅ done | group-configurable ladder: add/rename/retier/remove, reclassifies every wallet, 0-credit base protected |
| Cash debits (F10) | ✅ done | `simulateSpend` + `bookShow` debit stored value in-transaction; cancel refunds only an existing debit; `insufficient_funds` typed |
| Staff support (F11) | ✅ done | Desk lists locked guests and unlocks (clears lock + today's spend, `limit.unlocked` audit); camera **and** gallery upload for passes |
| Pace forecast (F12) | ✅ done | `playForecast`: last-hour floor-spend rate, projected cap clock, points/tier at cap, visits to next tier; UI card + 390px fit |
| Pass viewer (F13) | ✅ done | Bookings/Passes rows hide QR until **View pass**; centered dialog shows QR + full `hd1:` token + **Copy token** (clipboard fallback) |
| Perk vouchers (F14) | ✅ done | Dining Credit redemption issues a signed `hp1:` voucher (7d), shown under Passes; staff scan validates once, replay already-used, expired/tampered rejected |
| Native step-up (F5) | ✅ done | Android `BiometricPrompt` gates limit saves + perk redemption; resume invalidation; connection probe |
| PWA + final smoke | ✅ done | T7: 8/8 headless checks; manifest + SW served from :3000 |
| Android wrapper | ✅ final APK + emulator-verified | 13.6 MB bundled (v1.4); Android 17: login/signup, forecast, pass/perk viewer, camera/upload, biometric, Tiers, locks, SSE |
| Luxury Noir (historical) | ✅ | previous champagne-glass wave; superseded by the Vice Noir reset |
| Native transport | ✅ cookie + bearer verified | bundled APK → BFF via runtime base, `loginWithToken`, CORS; 19/19 wiring checks |
| Legacy cage ingress | ✅ done | HTML simulator + `POST /api/v1/legacy/game-play`; points/games/spend/remaining, idempotent replay |
| Observability | ✅ done | OTLP traces/metrics, Grafana dashboards + 2 alert rules, `observe-check` **34 PASS / 0 WARN** |
| Security CI | ✅ done | Semgrep/Gitleaks/Trivy/zizmor/CodeQL + CodeRabbit; **local** blocked branch `security-demo/sql-injection` (no GitHub remote) |
| Deck + video | 🟡 deck done · video ⏳ | light 12-slide deck in `docs/deck/` (HTML + PDF + cover); video not recorded |
| Automated tests | ✅ **438** tests (core 151 · bff-web 90 · bff-mobile 18 · observability 20 · ui 27 · mfe-loyalty 19 · workers 9 · mfe-shows 35 · mfe-limits 42 · web-shell 17 · domain 7 · mobile 3) + 64 mobile-layout, cache/security/observe/k6 proofs | `pnpm test` · `verify:mobile` · `verify:wiring` · `test:cache` · `smoke:*` |

**Prototype verdict:** the web app runs end-to-end on the seeded data (login → wallet → booking → check-in → limits → live SSE), the Android APK is built, the iOS project is generated, and the rubric weak rows now have real cache/security/observability/legacy evidence. **The product demo is unblocked; the video and rehearsals are the remaining work.**

---

## 2. Phase board

| Phase | Scope | State | Remaining |
| --- | --- | --- | --- |
| P0 | repo, compose, doctor, CI stub | ✅ | — |
| P1 | schema, migration, seed, `quoteEarn` | ✅ | — |
| P2 | wallet, booking, limits, auth, idempotency | ✅ | — |
| P3 | `bff-web` GraphQL + `bff-mobile` REST | ✅ | — |
| P4 | Debezium, Redpanda, 4 workers, SSE, DLQ | ✅ | — |
| P5 | shell + loyalty/shows/limits MFEs + SSE | ✅ | — |
| P6 | Capacitor wrapper + APK | ✅ | — |
| R1 | light shell + Home + tab bar + theme switcher | ✅ | — |
| R2–R4 | Wallet / Book / Limits re-cut | ✅ | — |
| R5 | real QR + signed one-time pass + Capacitor camera bridge | ✅ | — |
| R6 | whole-surface verification + screenshots + docs | ✅ | emulator camera photo pending (manual) |
| P7 | legacy cage ingress + simulator (+ JAX-WS theory) | ✅ | real JAX-WS remains optional |
| P8 | OTel traces, metrics, Grafana, 2 live alerts, k6 smoke | ✅ | HPA/KEDA cluster sizing remains theory |
| P9 | Semgrep/Gitleaks/Trivy/zizmor + CodeRabbit + blocked PR | ✅ | GitHub run/CodeRabbit install needs remote |
| P10 | deck, video, rehearsals, submission | ⏳ 40% | deck built (HTML + PDF); video and rehearsals remain |

**Estimate to a complete submission:** ~4.5–5.5 h wall clock including one review pass and buffer.
Cut list if time is short: P7 live call → P8 alerts → P9 ZAP (never cut the blocked PR).

---

## 3. Run it

```bash
pnpm install
pnpm stack:up        # Docker infra + DB/seed/CDC + all seven host apps
```

Docker runs only the stateful infrastructure; the apps run on the host for hot
reload. Variants: `NO_RESET=1`, `OBSERVE=1`, `ONLY=bff-web,workers`. Status/logs/stop:
`pnpm stack:status` · `pnpm stack:logs` · `pnpm stack:down [--all]`. Full runbook:
[`RUNBOOK.md`](./RUNBOOK.md); topology: [`docs/diagrams/runtime-topology.mmd`](./docs/diagrams/runtime-topology.mmd).

| Port | Service |
| --- | --- |
| 3000 | web shell (proxy `/graphql` → 4001, `/events` → 4010) |
| 3001–3003 | MF2 remotes |
| 4001 / 4002 | web GraphQL BFF / mobile REST BFF |
| 4010 | SSE fan-out |
| 3005 · 4318 | Grafana · OTLP (`observe` profile) |
| 8095 / 8090 | legacy cage simulator / SOAP stub |
| 8080 / 8083 | Redpanda Console / Kafka Connect |
| 5432 / 27017 / 6379 / 9092 | Postgres / Mongo / Valkey / Kafka API |

**Demo accounts** (password `demo1234`): `guest@demo.resort` (GOLD, 12,400 pts),
`vip@demo.resort` (SILVER, 4,145 pts, seeded bookings), `staff@demo.resort` /
`staff.riverbend@` / `staff.summit@`, `padmin@demo.resort` / `padmin.riverbend@` /
`padmin.summit@`, `admin@demo.resort` (group admin).

**Android:** `JAVA_HOME=/home/jvn/.jdks/jdk-21 ANDROID_HOME=/home/jvn/Android/Sdk pnpm --filter @resort/mobile run build:android`
→ `apps/mobile-capacitor/android/app/build/outputs/apk/debug/app-debug.apk`.

---

## 4. Tests — current pass state

Run everything: `pnpm test:all` (gates → unit → mobile unit → stack up → API smoke → UI smoke).

| Suite | Count | Result | Command |
| --- | --- | --- | --- |
| Core + BFF + Workers + UI + Mobile unit | 50 files / **505 tests** (core 156 · bff-web 96 · bff-mobile 18 · observability 20 · ui 29 · mfe-loyalty 19 · workers 10 · mfe-shows 88 · mfe-limits 42 · web-shell 17 · domain 7 · mobile 3) | ✅ | `pnpm test` |
| Feature E2E | **60** | ✅ | `pnpm smoke:features` (needs stack) |
| Admin-console E2E | **14** | ✅ | `pnpm smoke:admin` (needs stack) |
| API smoke (incl. CDC) | **12** | ✅ | `pnpm smoke:api` (CDC adds checks) |
| UI E2E (headless Chrome/CDP) | **44** | ✅ | `pnpm smoke:ui` |
| Transport wiring (cookie + bearer + CORS) | **19** | ✅ | `pnpm verify:wiring` |
| Mobile viewport (390 + 360) | **64 ×2** | ✅ | `pnpm verify:mobile` |
| Cache proof | 2 miss + 18 hit, 358 ms invalidation | ✅ | `pnpm test:cache` |
| CDC proof | **3/3 hops, 527 ms** | ✅ | `pnpm cdc:smoke` |
| Observability | **34 PASS / 0 WARN / 0 FAIL**, 2 alerts fired | ✅ | `pnpm observe:up` + `node scripts/observe-check.mjs` |
| Security | **0 blocking** (Semgrep/Gitleaks/Trivy/zizmor) | ✅ | `pnpm security:scan` |
| Load smoke | **p95 272 ms, 0 failed** | ✅ | `pnpm k6:smoke` |
| Android APK build | 1 (13.6 MB, v1.6) | ✅ | `pnpm --filter @resort/mobile run build:android` |

Per package: core 156 · bff-web 96 · bff-mobile 18 · observability 20 · ui 29 · mfe-loyalty 19 ·
workers 10 · mfe-shows 88 · mfe-limits 42 · web-shell 17 · domain 7 · mobile 3 (**505** total). The admin-console
E2E creates, edits and deletes one staff member and one venue through the real UI; reseed afterwards
for a pristine demo.

UI E2E checks: title, guest login/Home 12,400/GOLD, ×3 badge, Book, group-wide limits, top-up,
server lock, pace forecast + reached-cap copy, SSE `Live`, PWA, pass/perk voucher dialogs, sign-up,
property-admin dashboard/Team/Events/Tiers/Logs, staff Desk/Events with no guest tabs, group
Overview/Low Revenue, zero uncaught exceptions. Run `pnpm db:reset && pnpm db:seed` first: the unit
and E2E suites read seeded wallet/limit figures, so a prior booking, spend or perk redemption makes
those assertions fail.
Pass E2E: booking issues `hd1:` + 24 h expiry, staff check-in credits once, replay credits zero,
tampered MAC → `pass_invalid`, cross-property check-in → `forbidden`.

**Not covered yet:** visual regression, cross-browser (Chromium only), a printed QR photo through
the emulator camera (the native camera opens and captures; a blank scene returns the honest
"No QR code found" path), load tests (P8), security scans (P9). `assemble-www` injects the
native camera bridge (`window.HeimdallNative`); the still-capture fallback is what the APK uses
until a human takes the emulator photo described in RUNBOOK §8. The APK now declares
`android.permission.CAMERA`; the emulator confirmed the live preview opens and a manual
check-in credits once (`docs/screens/desk-checkin-android.png`). Screenshots for phone (390×844)
and desktop (1440×900), light and dark, are in `docs/screens/`.

## 5. Known gaps (accepted for the prototype)

1. **BFFs read catalog tables with Drizzle directly** — core has no read API yet. Rule says only
   `packages/core` talks to Postgres; follow-up is a core read module.
2. **`ledger` GraphQL type has no `propertyId`** — ledger rows can't show the property name.
3. **Persisted queries** register 4 operations; strict mode is off for the demo.
4. **No self-lock mutation** — top-ups are real (stored cash, limit-guarded); a member-initiated self-lock is still not exposed. The server lock at the cap is real.
5. **Coins/₹1, boost multiplier and offer title are editable** (Group Overview/Properties); per-category base rates and the boost-band ladder remain read-only/derived.
6. **Check-in emits two SSE events** (`wallet.credited` + `reservation.checked_in`) → two toasts.
7. **APK networking (resolved in the Luxury Noir wave)** — the bundled APK now defaults to
   `http://10.0.2.2:4001` + bearer session and derives SSE on `:4010`. Live `CAP_SERVER_URL` mode
   still works for UI iteration. A physical device sets its LAN origin in Account → Connection.
   `scripts/verify-wiring.mjs` proves all nine demo accounts on both cookie and bearer paths.
8. **Internal npm scope is `@resort/*`**, compose project name and DB `resort` unchanged, app id
   `com.resort.rewards`; product brand is **Heimdall** (rename is cosmetic, deferred).
9. **JAX-WS not installed** — `apps/legacy-soap` is a JDK HttpServer SOAP stub; the working legacy path is the cage game-play ingress + simulator + settler. A real JSON⇄SOAP adapter and MCP gateway remain target design.
10. **No visual-regression or cross-browser suite**; web E2E is Chromium-only. Android 17 emulator was verified manually/agent-driven. The native camera and biometric prompt are wired and verified; a printed-QR photo through the emulator camera is still a manual check.
11. **Theme (updated)**: Noir is the default; Ivory is a supported alternative and both are driven
    by one token layer. The first Noir pass spot-checked Home, Wallet, Book, Limits, login and the
    account sheet; transient states are covered by the UI smoke, not visual regression.
12. **QR expiry** is 24 h and verified in unit tests; Passes → Preview expired renders a genuinely expired signed token, and the server rejects it with `pass_expired`.
13. **Theme (duplicate resolved)**: see 11.
14. **No email-based password recovery** — self-service change requires the current password; an admin can reset a team member's password. Accounts are suspended, never deleted.
15. **APK production mode (resolved)** — the native bridge and the runtime transport are present in
    both modes. The Connection panel's **Apply & reload** persists the base, clears an old token and
    reloads; **Test connection** runs a real `{ properties { id name } }` query.
16. **Top-up is stored cash, not points** — `wallet_topups` + `cash_balance_cents`; it never affects points/tier and is blocked by the group-wide limit.
17. **Tier bonus stays per-property config** — `earn_rules.tier_bonus` is keyed by tier name. A newly added custom tier earns base rate until a rule names it; the ladder editor changes classification, not earn bps.
18. **Cash debits cover simulated spend, bookings and cancellations** — legacy cage game play still records cap spend without debiting stored value (its own simulator balance is the demo boundary).
19. **Unit/integration tests read the seeded demo wallets and limits** — run `pnpm db:reset && pnpm db:seed` before `pnpm test`; the live smoke scripts intentionally mutate state.

---

## 6. Document map (root = source of truth)

| File | Purpose |
| --- | --- |
| `README.md` | what Heimdall is, quick start, demo |
| `ARCHITECTURE.md` | design + §8 as-built (ports, APIs, workers, deviations) |
| `PROGRESS.md` | this file — state, gaps, estimates |
| `PROBLEM_STATEMENT.md` | the hackathon brief, verbatim |
| `RUNBOOK.md` | run, demo, test and troubleshoot commands |
| `docs/DEMO-CHECKLIST.md` | full UI feature checklist + recording run-of-show |
| `docs/RUBRIC-COVERAGE.md` | current feature inventory + 10-row rubric audit + gap plan |
| `docs/05-DEMO-SCRIPT.md` | current 15-minute deck + live-demo script |
| `docs/deck/` | clean light 12-slide deck (HTML + PDF) |
| `docs/IOS.md` · `docs/OBSERVABILITY.md` · `docs/CACHE-PROOF.md` · `docs/PERF-PROOF.md` · `docs/security/SCAN-REPORT.md` | platform + measured evidence |
| `docs/state/RUBRIC-CHECK-2026-12-13.md` | independent 10-row rubric check |
| `AGENTS.md` | build contract + swarm protocol |
| `docs/10-PHASED-EXECUTION-PLAN.md` | phase ladder and lanes |
| `docs/state/LOGBOOK.md` | append-only journal |
| `docs/12-DESIGN-LANGUAGE.md` | historical Bauhaus design system (superseded) |
| `docs/13-REDESIGN-PLAN.md` | historical R1–R6 packets + P7/P8 continuation |
| `docs/18-UI-IOS-INDIA-LEGACY-PLAN.md` · `docs/19-PLATFORM-SCORE-PLAN.md` | current wave: flat UI, INR, iOS, legacy cage, cache/security/observability |
| `docs/17-ROLE-AND-SHADCN-REDESIGN.md` | previous wave: role workspaces + shadcn (Grainient superseded) |
| `docs/adr/0002-shadcn-and-reactbits-ui.md` | ADR: standardized shadcn/ui primitives & React Bits `GrainientPattern` |
| `docs/15-LUXURY-NOIR-REDESIGN.md` · `docs/16-LUXURY-NOIR-DESIGN.md` | historical Noir wave checklist & design spec |
| `docs/diagrams/heimdall-architecture.mmd` · `runtime-topology.mmd` | canonical Mermaid architecture + runtime topology |
| `.swarm/plans/` · `.swarm/logs/` | planner packets, lane logs, run log |
| `docs/screens/` | phone/desktop captures |

## 7. Update rules

- Every gate: update `PROGRESS.md` snapshot + `docs/state/LOGBOOK.md`.
- Every schema/API/port change: update `ARCHITECTURE.md` §8 in the same commit.
- Every deviation: add it to §4 above and to the lane log.
- Never rename a phase tag; add a new one.

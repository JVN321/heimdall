# PROGRESS — Heimdall

**What this is:** resort loyalty, show booking and play-limit platform (Brief #06).
**Updated:** 2026-12-13 03:30 IST · Flat obsidian UI + INR/India + iOS + cache/security/observability + legacy cage

---

## 1. Snapshot

| Area | State | Evidence |
| --- | --- | --- |
| Monorepo + compose stack | ✅ done | 13 packages, 5 containers healthy, `doctor:env` 20/21 |
| Database + earn engine | ✅ done | 18 tables (incl. `wallet_topups`, `properties.offer_title` via `0002_slow_post.sql`), seed |
| Core write & query path | ✅ done | wallet/booking/limits/sessions/idempotency/top-up/accounts/property CRUD/analytics, **103** tests |
| Web BFF (GraphQL) | ✅ done | **83** tests, live login/wallet/earn/role analytics/property CRUD/team delete/venue/audit logs |
| Mobile BFF (REST) | ✅ done | **9** tests, OpenAPI 3.1 + Scalar + ETag + `/api/v1/staff/*` + coins/$1 property rates |
| CDC spine | ✅ done | Debezium → Redpanda, 4 workers (**4** tests incl. `domain.show.v1` + `account.deleted`), smoke 3/3 hops |
| Web UI (shell + 3 MFEs) | ✅ done | Role-isolated workspaces (`GUEST`, `STAFF` Desk/Events, `PROPERTY_ADMIN`, `GROUP_ADMIN`), coins/$1 property picker |
| UI reset (plan 18) | ✅ done | Flat obsidian `#08080A` + orange, CSS-only ambient (no WebGL), custom accessible dropdown, skeletons, centred modals |
| Shell + Home + tabs (R1) | ✅ done | app bar, 5-tab phone nav, summary Home, theme switcher, account sheet |
| Wallet / Book / Limits re-cut (R2–R4) | ✅ done | above-the-fold hero + one primary action per screen; 3 lanes gated |
| QR pass + scan (R5) | ✅ done | real model-2 QR, `hd1:` HMAC token, replay/tamper/cross-property rejected, native bridge injected |
| Accounts (F1–F4) | ✅ done | public sign-up, team list/create/suspend, property-admin seed, escalation + IDOR tested |
| Venues (F3) | ✅ done | create/edit/delete venue, true capacity exposed, `remaining` recomputed from sold seats, outbox events |
| Account admin (F7) | ✅ done | team edit + password reset, profile edit, self-service password change, expired-pass preview |
| Stored value (F8) | ✅ done | `topUp` with cash balance + `wallet_topups`, limit guard, idempotent replay |
| Native step-up (F5) | ✅ done | Android `BiometricPrompt` gates limit saves + perk redemption; resume invalidation; connection probe |
| PWA + final smoke | ✅ done | T7: 8/8 headless checks; manifest + SW served from :3000 |
| Android wrapper | ✅ final APK + emulator-verified | 15 MB bundled; Android 17: login/signup, all tabs, camera, biometric, Manage, SSE |
| Luxury Noir (historical) | ✅ | previous champagne-glass wave; superseded by the flat obsidian reset |
| Native transport | ✅ cookie + bearer verified | bundled APK → BFF via runtime base, `loginWithToken`, CORS; 19/19 wiring checks |
| Legacy cage ingress | ✅ done | HTML simulator + `POST /api/v1/legacy/game-play`; points/games/spend/remaining, idempotent replay |
| Observability | ✅ done | OTLP traces/metrics, Grafana dashboards + 2 alert rules, `observe-check` 31 PASS / 3 WARN |
| Security CI | ✅ done | Semgrep/Gitleaks/Trivy/zizmor/CodeQL + CodeRabbit; local blocked PR `security-demo/sql-injection` |
| Demo + slides + video | ⏳ not started | — |
| Automated tests | ✅ 117 core + 85 bff-web + 16 bff-mobile + 8 workers + 27 UI + 60 mobile-layout + cache/security/observe proofs | `pnpm test` · `verify:mobile` · `verify:wiring` · `test:cache` · `smoke:*` |

**Prototype verdict:** the web app runs end-to-end on the seeded data (login → wallet → booking → check-in → limits → live SSE), the Android APK is built, the iOS project is generated, and the rubric weak rows now have real cache/security/observability/legacy evidence. **Nothing blocks a demo.** Remaining work is P10 (deck, video, rehearsals) and the macOS/GitHub-hosted verification steps.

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
| P10 | deck, video, rehearsals, submission | ⏳ 0% | 90–120 min |

**Estimate to a complete submission:** ~4.5–5.5 h wall clock including one review pass and buffer.
Cut list if time is short: P7 live call → P8 alerts → P9 ZAP (never cut the blocked PR).

---

## 3. Run it

```bash
pnpm install
pnpm docker:up                 # postgres, mongo, redpanda, console, debezium
pnpm db:reset && pnpm db:seed  # pristine demo data
pnpm cdc:register              # once per stack boot
pnpm --filter @resort/workers start          # 4 consumers + SSE :4010
pnpm --filter @resort/bff-web start          # :4001
pnpm --filter @resort/bff-mobile start       # :4002
pnpm --filter @resort/web-shell dev          # :3000
pnpm --filter @resort/mfe-loyalty dev        # :3001
pnpm --filter @resort/mfe-shows dev          # :3002
pnpm --filter @resort/mfe-limits dev         # :3003
```

| Port | Service |
| --- | --- |
| 3000 | web shell (proxy `/graphql` → 4001, `/events` → 4010) |
| 3001–3003 | MF2 remotes |
| 4001 / 4002 | web GraphQL BFF / mobile REST BFF |
| 4010 | SSE fan-out |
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
| Core + BFF + Workers + UI + Mobile unit | 13 packages (core 103 · bff-web 83 · bff-mobile 9 · workers 4 · shell/MFEs/mobile) | ✅ | `pnpm test` |
| Feature E2E (HTTP) | **30** | ✅ | `pnpm smoke:features` |
| Pass crypto + QR | **18** | ✅ | `pnpm test:pass` |
| Pass end-to-end (HTTP) | **16** | ✅ | `pnpm smoke:pass` (needs stack) |
| Admin-console E2E | **14** | ✅ | `pnpm smoke:admin` (needs stack) |
| API smoke (incl. CDC) | **12** | ✅ | `pnpm smoke:api --cdc` |
| UI E2E (headless Chrome/CDP) | **37** | ✅ | `pnpm smoke:ui` |
| Transport wiring (cookie + bearer + CORS) | **14** | ✅ | `node scripts/verify-wiring.mjs` |
| Android APK build | 1 (15 MB) | ✅ | `pnpm --filter @resort/mobile run build:android` |

Per package: core 103 · bff-web 83 · bff-mobile 9 · workers 4 · web-shell 4 · mfe-loyalty 11 ·
mfe-shows 6 · mfe-limits 6 · mobile 3 (**229** total). The admin-console E2E creates, edits and
deletes one staff member and one venue through the real UI; reseed afterwards for a pristine demo.

UI E2E checks: title, guest login/Home 12,400/GOLD, ×3 badge, Book, group-wide limits, top-up,
server lock, SSE `Live`, PWA, Passes, sign-up, property-admin dashboard/Team/Events/Logs, staff
Desk/Events with no guest tabs, group Overview/Low Revenue, zero uncaught exceptions. Run
`pnpm db:reset && pnpm db:seed` first: the 12,400 assertion is seed-dependent and a prior
check-in makes it fail.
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
5. **No admin earn-rate/boost-band editor** — occupancy override is live; rules are read-only.
6. **Check-in emits two SSE events** (`wallet.credited` + `reservation.checked_in`) → two toasts.
7. **APK networking (resolved in the Luxury Noir wave)** — the bundled APK now defaults to
   `http://10.0.2.2:4001` + bearer session and derives SSE on `:4010`. Live `CAP_SERVER_URL` mode
   still works for UI iteration. A physical device sets its LAN origin in Account → Connection.
   `scripts/verify-wiring.mjs` proves all nine demo accounts on both cookie and bearer paths.
8. **Internal npm scope is `@resort/*`**, compose project name and DB `resort` unchanged, app id
   `com.resort.rewards`; product brand is **Heimdall** (rename is cosmetic, deferred).
9. **JAX-WS not installed** — `apps/legacy-soap` currently uses the JDK HttpServer stub.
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
| `AGENTS.md` | build contract + swarm protocol |
| `docs/10-PHASED-EXECUTION-PLAN.md` | phase ladder and lanes |
| `docs/state/LOGBOOK.md` | append-only journal |
| `docs/12-DESIGN-LANGUAGE.md` | historical Bauhaus design system (superseded) |
| `docs/13-REDESIGN-PLAN.md` | historical R1–R6 packets + P7/P8 continuation |
| `docs/17-ROLE-AND-SHADCN-REDESIGN.md` | **current wave** — Grainient + shadcn/ui + role workspaces checklist |
| `docs/adr/0002-shadcn-and-reactbits-ui.md` | ADR: standardized shadcn/ui primitives & React Bits `GrainientPattern` |
| `docs/15-LUXURY-NOIR-REDESIGN.md` · `docs/16-LUXURY-NOIR-DESIGN.md` | historical Noir wave checklist & design spec |
| `docs/diagrams/heimdall-architecture.excalidraw` | simplified editable architecture diagram |
| `.swarm/plans/` · `.swarm/logs/` | planner packets, lane logs, run log |
| `docs/screens/` | phone/desktop captures |

## 7. Update rules

- Every gate: update `PROGRESS.md` snapshot + `docs/state/LOGBOOK.md`.
- Every schema/API/port change: update `ARCHITECTURE.md` §8 in the same commit.
- Every deviation: add it to §4 above and to the lane log.
- Never rename a phase tag; add a new one.

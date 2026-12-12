# Heimdall

<img src="./docs/brand/heimdall-lockup.svg" alt="Heimdall" width="420" />

**Resort loyalty, show booking and play-limit platform** — Brief #06 of 30, *Agentic AI & Skills Hackathon*.

Heimdall is a web + Android resort app that shows live loyalty points, lets guests redeem perks,
books shows/dining/cabanas with digital QR passes, and enforces self-set spend and session limits
across every property in a resort group.

Live state, gaps and estimates: **[PROGRESS.md](./PROGRESS.md)**.
Design and as-built architecture: **[ARCHITECTURE.md](./ARCHITECTURE.md)**.

---

## What works today

| Workflow | Status |
| --- | --- |
| Public guest sign-up with auto-login and an empty wallet | ✅ |
| Team management: create/edit/suspend/delete staff and property admins | ✅ |
| Admin & Staff venue creation/editing (admin deletion guarded by reservations) → bookable immediately | ✅ |
| Role-isolated workspaces: Guest (`coins/$1` selector), Staff (`Desk` & `Events` only), Property Admin (`Dashboard`/`Team`/`Events`/`Logs`), Group Admin (`Overview` w/ low-revenue flags + `Properties` CRUD) | ✅ |
| Profile edit + self-service password change; expired-pass preview | ✅ |
| Stored-value top-up guarded by the group-wide limit | ✅ |
| Live loyalty points, tier progress, ledger, perk redemption | ✅ |
| Multi-property boost: low occupancy → 1.5× / 2× / 3× points (non-gaming only) | ✅ |
| Show / dining / cabana booking with itemised earn preview + real QR pass | ✅ |
| Staff check-in credits the frozen quote exactly once; a replayed pass is rejected | ✅ |
| Personal daily cap + session timer; server locks top-ups at the cap; OS biometric step-up in the APK | ✅ |
| Admin occupancy override → live boost badge via SSE | ✅ |
| CDC: outbox → Debezium → Redpanda → cache invalidation, Mongo log, SSE, DLQ | ✅ |
| Android APK with the camera bridge and biometric prompt wired | ✅ 15.5 MB, app name Heimdall |
| Bundled APK transport: runtime API base + bearer session + CORS (no dev server required) | ✅ `loginWithToken` + `verify-wiring` |
| iOS target (Capacitor 9 Xcode project, macOS build) | ✅ generated / unverified build |
| Read-through Valkey cache + CDC invalidation | ✅ 1 miss + 9 hits, `test:cache` |
| Security scans + blocked PR | ✅ Semgrep/Gitleaks/Trivy/zizmor/CodeQL |
| OTLP traces/metrics + Grafana dashboards + 2 alerts | ✅ `observe-check` |
| Legacy cage HTML simulator → game-play ingress | ✅ points/games/spend/remaining, idempotent |
| Skeleton loading, flat obsidian UI, custom quick access | ✅ `verify:mobile` 60/60 ×2 |
| PWA manifest + service worker + offline shell | ✅ |
| Observability, security CI, deck/video | ⏳ see PROGRESS |

Demo logins (password `demo1234`): `guest@demo.resort` (GOLD, 12,400 pts), `vip@demo.resort`
(SILVER, 4,145 pts, seeded bookings), `staff@demo.resort` / `staff.riverbend@` / `staff.summit@`
(Marina / Riverbend / Summit desks), `padmin@demo.resort` / `padmin.riverbend@` /
`padmin.summit@` (property admins), `admin@demo.resort` (group admin).

---

## Stack (rubric #1–#10)

| # | Pick |
| --- | --- |
| 1 | React 19 + Rspack 2 + Module Federation 2.0 → PWA + Capacitor 9 Android |
| 2 | `web-shell` + `mfe-loyalty` / `mfe-shows` / `mfe-limits` behind two Hono BFFs |
| 3 | GraphQL (Yoga 6 + Pothos 4 + DataLoader + persisted queries) · REST (OpenAPI 3.1 + Scalar) |
| 4 | Valkey 9 tag-evicted by CDC + TanStack Query + HTTP `ETag` |
| 5 | PostgreSQL 18 (system of record + outbox) + MongoDB 8 `rs0` (preferences/event log) |
| 6 | Transactional outbox → Debezium 3 → Redpanda; 4 KafkaJS consumers; DLQ |
| 7 | Semgrep · Gitleaks · Trivy · zizmor · CodeRabbit (deferred until prototype freeze) |
| 8 | OpenTelemetry + pino → `grafana/otel-lgtm` (single container) + Sentry RUM |
| 9 | AWS target deck: EKS + HPA/KEDA + Aurora Global + ElastiCache + Atlas + Redpanda RF=3, `k6` evidence |
| 10 | Anti-corruption layer + outbound tunnel + Strangler Fig + Java/SOAP simulator + MCP gateway |

---

## Quick start

```bash
pnpm install
pnpm docker:up
pnpm db:reset && pnpm db:seed
pnpm cdc:register

pnpm --filter @resort/workers start
pnpm --filter @resort/bff-web start
pnpm --filter @resort/bff-mobile start
pnpm --filter @resort/web-shell dev
pnpm --filter @resort/mfe-loyalty dev
pnpm --filter @resort/mfe-shows dev
pnpm --filter @resort/mfe-limits dev
```

Open **http://localhost:3000** and sign in with a demo account.
Redpanda Console: http://localhost:8080 · API docs: http://localhost:4002/docs.

**Design:** flat obsidian (`#08080A`) with orange (`#F97316`) accents, a **CSS-only** ambient gradient (no WebGL/canvas), custom quick-access listbox, skeleton loading and INR/India demo data. Typography is `Sora` + `Manrope`; no italics. See [`docs/18-UI-IOS-INDIA-LEGACY-PLAN.md`](./docs/18-UI-IOS-INDIA-LEGACY-PLAN.md) and the [ADR](./docs/adr/0002-shadcn-and-reactbits-ui.md). Phone/desktop captures live in `docs/screens/` (`pnpm screens`); the editable architecture map is [`docs/diagrams/heimdall-architecture.excalidraw`](./docs/diagrams/heimdall-architecture.excalidraw).

## Test it

```bash
pnpm test:all     # gates + unit/integration + mobile unit + stack + API + UI
pnpm test         # unit/integration across 13 packages
pnpm smoke:api    # needs the stack (12 checks with --cdc)
pnpm smoke:ui     # headless Chrome E2E (37 checks across all 4 roles)
pnpm smoke:admin  # property/group admin CRUD + profile UI E2E (14 checks)
pnpm smoke:features # sign-up → team → venue → top-up → booking → check-in (30 checks)
pnpm test:pass      # QR + signed one-time pass unit tests (18 tests)
pnpm smoke:pass     # book → QR → staff check-in → replay/tamper proof (16 checks)
pnpm screens      # phone/desktop captures → docs/screens/
pnpm verify:wiring # cookie + bearer + CORS + all nine demo accounts (19 checks)
pnpm verify:mobile # 390×844 centring, fit, 9-role quick access, layout checks (60)
pnpm diagram:arch  # regenerate the simplified Excalidraw architecture map
```

Full instructions and troubleshooting: **[RUNBOOK.md](./RUNBOOK.md)**.

| Port | Service |
| --- | --- |
| 3000 | web shell (proxies `/graphql` → 4001, `/events` → 4010) |
| 3001–3003 | loyalty / shows / limits MF2 remotes |
| 4001 / 4002 | GraphQL BFF / REST BFF |
| 4010 | SSE fan-out |
| 8080 / 8083 | Redpanda Console / Kafka Connect |
| 5432 · 27017 · 6379 · 9092 | Postgres · Mongo · Valkey · Kafka API |

Android: `JAVA_HOME=/home/jvn/.jdks/jdk-21 ANDROID_HOME=/home/jvn/Android/Sdk pnpm --filter @resort/mobile run build:android`.
iOS target: `pnpm --filter @resort/mobile cap:sync:ios` then open `apps/mobile-capacitor/ios/App/App.xcodeproj` on macOS (see [`docs/IOS.md`](./docs/IOS.md)).

**Bundled APK + backend.** The APK now talks to the BFF without a dev server: on the emulator it
defaults to `http://10.0.2.2:4001` (SSE `:4010`) and signs in with a bearer token returned by
`loginWithToken`. On a physical device open **Account → Connection**, set the host's LAN origin
(e.g. `http://192.168.1.20:4001`), apply and reload. Prove both transports with
`node scripts/verify-wiring.mjs`.

---

## Repo layout

```
apps/
  web-shell/          MF2 host, auth, property switcher, SSE, offline passes
  mfe-loyalty/        wallet, ledger, perks, admin occupancy
  mfe-shows/          venues, earn preview, booking, QR, staff check-in
  mfe-limits/         caps, session timer, spend simulation, lock
  bff-web/            GraphQL Yoga + Pothos + cookies + persisted queries
  bff-mobile/         REST + OpenAPI 3.1 + Scalar + ETag
  workers/            valkey-invalidator, mongo-projector, sse-fanout, legacy-settler
  mobile-capacitor/   Android wrapper + native adapters
  legacy-soap/        Java cage-accounting simulator
packages/
  contracts/ core/ domain/ ui/ observability/
```

---

## Documentation

| File | Purpose |
| --- | --- |
| `RUNBOOK.md` | run, demo, test and troubleshoot |
| `PROGRESS.md` | state, gaps, test matrix, remaining estimates |
| `docs/DEMO-CHECKLIST.md` | every UI feature to test + recording run-of-show |
| `docs/RUBRIC-COVERAGE.md` | feature inventory + rubric audit + points-first gap plan |
| `ARCHITECTURE.md` | design + §8 as-built (ports, APIs, workers) |
| `AGENTS.md` | build contract + swarm protocol |
| `PROBLEM_STATEMENT.md` | the brief, verbatim |
| `docs/10-PHASED-EXECUTION-PLAN.md` | phases, lanes, gates |
| `docs/18-UI-IOS-INDIA-LEGACY-PLAN.md` | **current wave**: flat dark UI, custom quick access, skeletons, INR/India data, iOS, legacy cage simulator |
| `docs/19-PLATFORM-SCORE-PLAN.md` | **current wave**: cache, security scans, observability, rubric closeout |
| `docs/17-ROLE-AND-SHADCN-REDESIGN.md` | previous redesign: Grainient, shadcn/ui & role workspaces checklist |
| `docs/IOS.md` | Capacitor iOS target, macOS build and simulator backend |
| `docs/state/RUBRIC-CHECK-2026-12-13.md` | independent 10-row rubric audit + post-fix addendum |
| `docs/PERF-PROOF.md` · `docs/CACHE-PROOF.md` · `docs/QR-PROOF.md` · `docs/security/SCAN-REPORT.md` | measured evidence |
| `docs/adr/0002-shadcn-and-reactbits-ui.md` | ADR: standardized shadcn/ui & React Bits background |
| `docs/15-LUXURY-NOIR-REDESIGN.md` · `docs/16-LUXURY-NOIR-DESIGN.md` | historical Noir checklist & design system |
| `docs/12-DESIGN-LANGUAGE.md` | historical Bauhaus contract (superseded) |
| `docs/13-REDESIGN-PLAN.md` | historical R1–R6 packets + P7/P8 continuation |
| `docs/14-FEATURE-COMPLETION-PLAN.md` | sign-up, team management, venue creation, native biometrics |
| `docs/diagrams/heimdall-architecture.excalidraw` | simplified editable architecture (icons + flows) |
| `docs/screens/` | phone/desktop captures, Noir and Ivory |
| `docs/state/LOGBOOK.md` | append-only build journal |
| `docs/01`–`docs/09` | design history (pre-build option space) |
| `.swarm/plans`, `.swarm/logs` | planner packets and lane logs |

---

## Design history

`docs/00`–`docs/09` and `panel/` are the pre-build decision pack (option matrix, scaling,
legacy integration, risk register). Some picks there were superseded during implementation;
`ARCHITECTURE.md` and `PROGRESS.md` are authoritative.

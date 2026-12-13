# Heimdall

<img src="./docs/brand/heimdall-lockup.svg" alt="Heimdall" width="420" />

**Resort loyalty, show booking and play-limit platform** — Brief #06 of 30, *Agentic AI & Skills Hackathon*.

Heimdall is a web + Android resort app (with a generated iOS target) that shows live loyalty
points, lets guests redeem perks, books shows/dining/cabanas with digital QR passes, and enforces
self-set spend and session limits across every property in a resort group.

Live state, gaps and estimates: **[PROGRESS.md](./PROGRESS.md)**.
Design and as-built architecture: **[ARCHITECTURE.md](./ARCHITECTURE.md)**.

---

## What works today

| Workflow | Status |
| --- | --- |
| Public guest sign-up with auto-login and an empty wallet | ✅ |
| Team management: create/edit/suspend/delete staff and property admins | ✅ |
| Admin & Staff venue creation/editing (admin deletion guarded by reservations) → bookable immediately | ✅ |
| Role-isolated workspaces: Guest (`coins/₹1` selector), Staff (`Desk` & `Events` only), Property Admin (`Dashboard`/`Team`/`Events`/`Logs`), Group Admin (`Overview` w/ low-revenue flags + `Properties` CRUD + `Tiers`) | ✅ |
| Profile edit + self-service password change; expired-pass preview | ✅ |
| Stored-value top-up guarded by the group-wide limit; spend simulator and bookings debit cash in-transaction, cancellation refunds the original debit | ✅ |
| Group-configurable loyalty ladder: add/rename/retier/remove tiers; every change reclassifies wallets and protects the 0-credit base | ✅ |
| Live loyalty points, tier progress on the configured ladder, ledger, perk redemption | ✅ |
| Staff support: locked-member list + unlock (clears lock and today's spend, audit event) | ✅ |
| Multi-property boost: low occupancy → 1.5× / 2× / 3× points (non-gaming only) | ✅ |
| Show / dining / cabana booking with itemised earn preview + real QR pass | ✅ |
| Staff check-in with **camera scan or image upload** credits the frozen quote exactly once; a replayed pass is rejected | ✅ |
| Personal daily cap + session timer; server locks top-ups at the cap; OS biometric step-up in the APK | ✅ |
| Predictive pace forecast: last-hour rate, projected cap time, points/tier at cap, visits to next tier | ✅ |
| Perk vouchers: Dining Credit redeems to a signed 7-day QR, shown under Passes and validated once by staff | ✅ |
| Bookings/Passes: **View pass** opens a centered QR + full `hd1:`/`hp1:` token with **Copy token** | ✅ |
| Admin occupancy override → live boost badge via SSE | ✅ |
| CDC: outbox → Debezium → Redpanda → cache invalidation, Mongo log, SSE, DLQ | ✅ |
| Android APK with the camera bridge, upload picker and biometric prompt wired | ✅ 13.6 MB, v1.4, app name Heimdall |
| Bundled APK transport: runtime API base + bearer session + CORS (no dev server required) | ✅ `loginWithToken` + `verify-wiring` |
| iOS target (Capacitor 9 Xcode project, macOS build) | 🟡 generated / sync verified; compile unverified |
| Read-through Valkey cache + CDC invalidation | ✅ 1 miss + 9 hits, `test:cache` |
| Security scans + local blocked branch | ✅ Semgrep/Gitleaks/Trivy/zizmor/CodeQL config; 0 blocking local |
| OTLP traces/metrics + Grafana dashboards + 2 alerts | ✅ `observe-check` |
| Legacy cage HTML simulator → game-play ingress | ✅ points/games/spend/remaining, idempotent |
| Skeleton loading, Vice Noir UI, custom quick access | ✅ `verify:mobile` 64/64 ×2 |
| PWA manifest + service worker + offline shell | ✅ |
| Deck, video and rehearsal | ⏳ P10 not started |

Demo logins (password `demo1234`): `guest@demo.resort` (Gold, 12,400 pts), `vip@demo.resort`
(Silver, 4,145 pts, seeded bookings), `staff@demo.resort` / `staff.riverbend@` / `staff.summit@`
(Palm Cove / Godavari / Himalayan desks), `padmin@demo.resort` / `padmin.riverbend@` /
`padmin.summit@` (property admins), `admin@demo.resort` (group admin).

---

## Stack (rubric #1–#10)

| # | Pick |
| --- | --- |
| 1 | React 19 + Rspack 2 + Module Federation 2.0 → PWA + Capacitor 9 Android + generated iOS target |
| 2 | `web-shell` + `mfe-loyalty` / `mfe-shows` / `mfe-limits` behind two Hono BFFs |
| 3 | GraphQL (Yoga 6 + Pothos 4 + DataLoader + persisted queries) · REST (OpenAPI 3.1 + Scalar) |
| 4 | Valkey 9 read-through cache + CDC invalidation + TanStack Query + HTTP `ETag` |
| 5 | PostgreSQL 18 (system of record + outbox) + MongoDB 8 `rs0` (event log / audit) |
| 6 | Transactional outbox → Debezium 3 → Redpanda; 5 consumers; DLQ; SSE |
| 7 | Semgrep · Gitleaks · Trivy · zizmor · CodeQL · CodeRabbit + local blocked branch |
| 8 | OpenTelemetry + pino → `grafana/otel-lgtm` (Tempo/Loki/Prometheus), 2 dashboards + 2 alerts |
| 9 | AWS target design (EKS/HPA/KEDA/Aurora/Atlas) + measured `k6` read-path smoke |
| 10 | Legacy cage simulator + game-play ingress; SOAP stub + settler; adapter/MCP are target design |

---

## Quick start

```bash
pnpm install
pnpm stack:up        # Docker infra + DB/seed/CDC + all seven host apps
```

Open **http://localhost:3000** and sign in with a demo account.
Redpanda Console: http://localhost:8080 · API docs: http://localhost:4002/docs.

| Variant | What it does |
| --- | --- |
| `NO_RESET=1 pnpm stack:up` | keep the existing database |
| `OBSERVE=1 pnpm stack:up` | also start Grafana/Tempo/Loki/Prometheus on `:3005` |
| `ONLY=bff-web,workers pnpm stack:up` | start only selected app processes (infra still comes up) |
| `pnpm stack:status` / `pnpm stack:logs` / `pnpm stack:down` | status, logs, stop |

Docker runs the stateful dependencies (Postgres, Mongo, Valkey, Redpanda, Debezium);
the apps run on the host with `tsx`/Rspack for hot reload. No app image is built.
Manual flow and troubleshooting: [`RUNBOOK.md`](./RUNBOOK.md).

**Design:** *Vice Noir* — night abyss (`#0C0D1B`) with cream ink (`#FFF1DC`), one coral accent (`#F76685`) and a six-stop sunset gradient reserved for brand moments, on a **CSS-only** ambient haze (no WebGL/canvas). Surfaces are flat — no card borders/shadows, hairline dividers only, overlays are the only raised surface. Typography is `Archivo` (display) + `Manrope` (body); no italics. See [`docs/20-VICE-NOIR-THEME.md`](./docs/20-VICE-NOIR-THEME.md) and the [ADR](./docs/adr/0003-vice-noir-palette.md). Phone/desktop captures live in `docs/screens/` (`pnpm screens`); architecture sources are Mermaid: [`docs/diagrams/heimdall-architecture.mmd`](./docs/diagrams/heimdall-architecture.mmd) and [`docs/diagrams/runtime-topology.mmd`](./docs/diagrams/runtime-topology.mmd).

## Test it

```bash
pnpm test:all     # gates + unit/integration + mobile unit + stack + API + UI
pnpm test         # unit/integration across 13 packages (505 tests)
pnpm smoke:api    # needs the stack (12 checks; --cdc adds CDC)
pnpm smoke:ui     # headless Chrome E2E (44 checks across all 4 roles)
pnpm smoke:admin  # property/group admin CRUD + profile UI E2E (14 checks)
pnpm smoke:features # forecast + vouchers + tiers + cash + unlock + sign-up → team → venue → booking → check-in (60 checks)
pnpm test:pass      # QR + signed one-time pass unit tests (18 tests)
pnpm smoke:pass     # book → QR → staff check-in → replay/tamper proof (16 checks)
pnpm test:cache     # read-through hit/miss + CDC invalidation proof
pnpm cdc:smoke      # Debezium → Redpanda → Mongo + Valkey (3/3 hops)
pnpm security:scan  # Semgrep + Gitleaks + Trivy + zizmor (local)
pnpm observe:up     # Grafana/Tempo/Loki/Prometheus on :3005
pnpm k6:smoke       # 10 VUs × 10 s read-path smoke
pnpm legacy:cage    # legacy cage simulator on :8095
pnpm screens        # phone/desktop captures → docs/screens/
pnpm verify:wiring  # cookie + bearer + CORS + all nine demo accounts (19 checks)
pnpm verify:mobile  # 390×844 + 360×800 layout, 9-role quick access (60 checks)
pnpm diagram:arch   # regenerate the simplified Excalidraw architecture map
```

Full instructions and troubleshooting: **[RUNBOOK.md](./RUNBOOK.md)**.

| Port | Service |
| --- | --- |
| 3000 | web shell (proxies `/graphql` → 4001, `/events` → 4010) |
| 3001–3003 | loyalty / shows / limits MF2 remotes |
| 4001 / 4002 | GraphQL BFF / REST BFF |
| 4010 | SSE fan-out |
| 3005 · 4317/4318 | Grafana · OTLP (observe profile) |
| 8090 / 8095 | legacy SOAP stub / legacy cage simulator |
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
  bff-web/            GraphQL Yoga + Pothos + cookies + persisted queries + cache
  bff-mobile/         REST + OpenAPI 3.1 + Scalar + ETag + staff/legacy routes
  workers/            invalidator, projector, SSE, legacy-settler, metrics (5 consumers)
  mobile-capacitor/   Android wrapper + iOS target + native adapters
  legacy-soap/        Java SOAP/XML cage stub (JAX-WS target)
tools/
  legacy-cage/        standalone HTML cage simulator (:8095)
perf/                 k6 read-path smoke
infra/                Debezium + Grafana provisioning/dashboards/alerts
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
| `docs/05-DEMO-SCRIPT.md` | current 15-minute deck + live-demo script |
| `docs/deck/heimdall-deck.html` · `.pdf` | light 12-slide deck for the recording |
| `docs/RUBRIC-COVERAGE.md` | feature inventory + rubric audit + points-first gap plan |
| `ARCHITECTURE.md` | design + §8 as-built (ports, APIs, workers) |
| `AGENTS.md` | build contract + swarm protocol |
| `PROBLEM_STATEMENT.md` | the brief, verbatim |
| `docs/10-PHASED-EXECUTION-PLAN.md` | phases, lanes, gates |
| `docs/18-UI-IOS-INDIA-LEGACY-PLAN.md` | **current wave**: flat dark UI, custom quick access, skeletons, INR/India data, iOS, legacy cage simulator |
| `docs/19-PLATFORM-SCORE-PLAN.md` | **current wave**: cache, security scans, observability, rubric closeout |
| `docs/17-ROLE-AND-SHADCN-REDESIGN.md` | previous redesign: Grainient, shadcn/ui & role workspaces checklist |
| `docs/IOS.md` | Capacitor iOS target, macOS build and simulator backend |
| `docs/OBSERVABILITY.md` | OTel/Grafana runbook, dashboards, alert drills |
| `docs/CACHE-PROOF.md` · `docs/PERF-PROOF.md` | read-through cache + k6 measured evidence |
| `docs/state/RUBRIC-CHECK-2026-12-13.md` | independent 10-row rubric audit + post-fix addendum |
| `docs/PERF-PROOF.md` · `docs/CACHE-PROOF.md` · `docs/QR-PROOF.md` · `docs/security/SCAN-REPORT.md` | measured evidence |
| `docs/adr/0002-shadcn-and-reactbits-ui.md` | ADR: standardized shadcn/ui & React Bits background |
| `docs/15-LUXURY-NOIR-REDESIGN.md` · `docs/16-LUXURY-NOIR-DESIGN.md` | historical Noir checklist & design system |
| `docs/12-DESIGN-LANGUAGE.md` | historical Bauhaus contract (superseded) |
| `docs/13-REDESIGN-PLAN.md` | historical R1–R6 packets + P7/P8 continuation |
| `docs/14-FEATURE-COMPLETION-PLAN.md` | sign-up, team management, venue creation, native biometrics |
| `docs/diagrams/heimdall-architecture.mmd` · `runtime-topology.mmd` | canonical Mermaid architecture + local runtime |
| `docs/deck/heimdall-deck.html` · `.pdf` | light 12-slide deck (HTML + print export) |
| `docs/screens/` | phone/desktop captures, Noir and Ivory |
| `docs/state/LOGBOOK.md` | append-only build journal |
| `docs/01`–`docs/09` | design history (pre-build option space) |
| `.swarm/plans`, `.swarm/logs` | planner packets and lane logs |

---

## Design history

`docs/00`–`docs/09` and `panel/` are the pre-build decision pack (option matrix, scaling,
legacy integration, risk register). Some picks there were superseded during implementation;
`ARCHITECTURE.md` and `PROGRESS.md` are authoritative.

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
| Team management: create/edit staff and property admins, suspend/reactivate | ✅ |
| Admin venue creation/editing/deletion (show/dining/cabana/table) → bookable immediately | ✅ |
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
| PWA manifest + service worker + offline shell | ✅ |
| Observability, security CI, deck/video | ⏳ see PROGRESS |

Demo logins (password `demo1234`): `guest@demo.resort` (GOLD, 12,400 pts), `staff@demo.resort` (Marina front desk),
`padmin@demo.resort` (Marina property admin), `admin@demo.resort` (group admin).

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

**Design:** light-first Bauhaus, five-tab phone navigation, a summary Home and a theme switcher.
The contract is [`docs/12-DESIGN-LANGUAGE.md`](./docs/12-DESIGN-LANGUAGE.md); the execution
packets are [`docs/13-REDESIGN-PLAN.md`](./docs/13-REDESIGN-PLAN.md). Phone and desktop captures
live in `docs/screens/` (`pnpm screens` regenerates them).

## Test it

```bash
pnpm test:all     # gates + 163 unit/integration + mobile unit + stack + API + UI
pnpm test         # unit/integration only
pnpm smoke:api    # needs the stack (12 checks, --cdc for the event spine)
pnpm smoke:ui       # headless Chrome E2E (27 checks)
pnpm smoke:admin    # create/edit/delete a venue + edit a member through the UI (9 checks)
pnpm smoke:features # sign-up → team → venue → top-up → booking → check-in (28 checks)
pnpm test:pass      # QR + signed one-time pass unit tests
pnpm smoke:pass     # book → QR → staff check-in → replay/tamper proof
pnpm screens      # phone/desktop captures → docs/screens/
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
| `ARCHITECTURE.md` | design + §8 as-built (ports, APIs, workers) |
| `AGENTS.md` | build contract + swarm protocol |
| `PROBLEM_STATEMENT.md` | the brief, verbatim |
| `docs/10-PHASED-EXECUTION-PLAN.md` | phases, lanes, gates |
| `docs/12-DESIGN-LANGUAGE.md` | **design system**: palette, type, icons, logo, screen specs |
| `docs/13-REDESIGN-PLAN.md` | redesign lanes R1–R6 + P7/P8 continuation |
| `docs/14-FEATURE-COMPLETION-PLAN.md` | sign-up, team management, venue creation, native biometrics |
| `docs/screens/` | phone/desktop captures, light and dark |
| `docs/state/LOGBOOK.md` | append-only build journal |
| `docs/01`–`docs/09` | design history (pre-build option space) |
| `.swarm/plans`, `.swarm/logs` | planner packets and lane logs |

---

## Design history

`docs/00`–`docs/09` and `panel/` are the pre-build decision pack (option matrix, scaling,
legacy integration, risk register). Some picks there were superseded during implementation;
`ARCHITECTURE.md` and `PROGRESS.md` are authoritative.

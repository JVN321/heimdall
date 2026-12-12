# 10 — Heimdall: Phased Execution Plan (Orchestrated Build)

> **Project:** Heimdall — resort loyalty, show booking and play-limit platform (Brief #06).
> **Canonical build order for this repo.** It supersedes the phase ordering in
> [`04-BUILD-PLAN.md`](./04-BUILD-PLAN.md) (that doc still has the old Expo/SigNoz/k3d
> picks and a placeholder domain). Stack and schema come from
> [`ARCHITECTURE.md`](../ARCHITECTURE.md) and [`PROBLEM_STATEMENT.md`](../PROBLEM_STATEMENT.md).
> This plan is **model-agnostic**: it names roles, not vendors, so a planner swap
> costs nothing.

---

## 0. Operating model

### 0.1 Four roles

| Role | Slot (current) | Owns | May write |
| --- | --- | --- | --- |
| **Planner** | Antigravity — Gemini 4 Hydrogen (`antigravity/gemini-4-hydrogen`); fallback: DeepSeek manager | Phase specs, task packets, plan review, architecture Q&A, acceptance criteria. Writes plans to `.swarm/plans/<phase>-<slug>.md` | `.swarm/plans/**`, `docs/adr/*` (proposals) |
| **Usage Manager** | DeepSeek (this thread) | Budget ledger, slot availability checks, gate execution, phase transitions, merge/commit, child dispatch, switch decisions | `docs/state/STATUS.md`, `docs/state/USAGE.md`, git tags |
| **IDE implementer** | Antigravity (fallback: DeepSeek child) | Visual loop: L4/L5 screens, browser-in-the-loop verification, diff review with a rendered UI | One active lane (L4 or L5). Never `packages/contracts` |
| **Workers** | DeepSeek child agents (opencode `subagent`) | Implement inside one lane, run the lane's tests, report evidence | Only their lane globs. **Never** commit, push, or edit another lane |

The loop is the one in [`09-AGENT-WORKFLOW.md`](./09-AGENT-WORKFLOW.md) §"The loop":
**spec → plan (no edits) → verify → build → prove → review → commit**, executed by
the manager at every task.

### 0.2 Routing ladder (what "switch to DeepSeek" means)

```
1. Hydrogen available        → planner of record
2. Hydrogen exhausted/failed → DeepSeek manager plans inline (same packet format),
                               records planner=deepseek in USAGE.md
3. Manager also constrained  → freeze scope to §7 "minimum path", run serial, one lane
```

**Switch triggers** — any one is sufficient:

* provider `429`, quota exhausted, or auth failure repeated twice;
* **Antigravity slot unavailable** (quota/auth) → L4/L5 move to a DeepSeek child; visual verification falls back to Playwright screenshots;
* two consecutive planner outputs rejected at VERIFY (wrong lane, missing gate, invented scope);
* phase overruns its estimate by > 40 % with no gate progress;
* degradation signals: re-reading the same files, inventing packages, touching files outside `TOUCH`.

**Pre-wave slot check** (manager, before every dispatch): record in `USAGE.md` whether
*Planner (Hydrogen)*, *IDE (Antigravity)* and *Workers (DeepSeek)* are each **up / throttled / exhausted**.
Dispatch only to healthy slots; a down IDE slot shifts L4/L5 to workers, a down planner
shifts planning to the manager. Never let a wave run with an unrecorded slot state.

**Plan artifact:** the planner returns T1/T2 packets (format pinned by `.swarm/pilot-plan.md`);
the manager saves them to `.swarm/plans/<phase>-<slug>.md`, validates, then dispatches.

**Handoff packet** (what must cross a planner switch — this is the only real risk):

```md
PHASE: P4   GATE: pnpm gate:4   LAST RESULT: fail (timeout 3.2s > 2s)
DONE: apps/workers/sse-fanout (dirty, 2 tests red)
OPEN QUESTIONS (≤5): ...
NEXT PACKETS: 3, in order
DO NOT REVISIT: outbox pattern, one wallet per member, no gaming boosts
```

### 0.3 State files (the manager's only source of truth)

* [`docs/state/STATUS.md`](./state/STATUS.md) — green / broken / next / frozen. Updated every gate and every 90 minutes.
* [`docs/state/USAGE.md`](./state/USAGE.md) — per-task cost ledger + remaining budget + active planner.
* [`docs/state/LOGBOOK.md`](./state/LOGBOOK.md) — append-only journal: what changed, command output, decision, next step. Never rewritten.
* `.swarm/plans/<phase>-<slug>.md` — the planner's task packets (manager annotated).
* `docs/state/PLAN.md` — optional one-screen summary of the active wave.

A task is **not done** because an agent says so. It is done when the gate command
exits `0` on a clean checkout and the artifact is linked in `STATUS.md`.

---

## 1. Lane map (file ownership)

Parallelism is safe only because lanes are **file-disjoint**. One lane = one child
agent at a time.

| Lane | Owns (globs) | Depends on | Parallel-safe with |
| --- | --- | --- | --- |
| **L0 Contracts & Schema** | `packages/core/src/db/**`, `packages/contracts/**`, `drizzle/**`, `scripts/seed/**` | — | everything (short, then freezes) |
| **L1 Core domain** | `packages/core/src/{account,wallet,ledger,earn,booking,limits}/**` | L0 | L2, L3, L6, L7, L8 |
| **L2 Web BFF** | `apps/bff-web/**` | L1 | L3, L4, L6, L7 |
| **L3 Mobile BFF** | `apps/bff-mobile/**` | L1 | L2, L4, L6 |
| **L4 Web UI** | `apps/web-shell/**`, `apps/mfe-*/**` | L2 (or MSW mocks) | L5*, L6, L8 |
| **L5 Mobile wrapper** | `apps/mobile-capacitor/**` | L4 | L7, L8 |
| **L6 Event spine** | `apps/workers/**`, `infra/debezium/**`, `docker-compose.yml` (services block) | L0 + L1 outbox | L2, L3, L4, L7 |
| **L7 Legacy** | `apps/legacy-soap/**`, `packages/core/src/legacy/**` | — (Java app is standalone) | everything |
| **L8 Ops & security** | `packages/observability/**`, `infra/grafana/**`, `.github/**`, `.coderabbit.yaml`, `.semgrep/**` | — | everything |
| **L9 Demo & docs** | `docs/**`, `slides/**`, `media/**`, `README.md` | continuous | everything |

\* L5 touches only the wrapper; it consumes L4's built output.

**Hard rules**

1. `packages/contracts` and `drizzle/migrations` are frozen outside a dedicated L0 task — a change there pauses every dependent lane.
2. No child edits `docker-compose.yml` outside the `services:` block reserved for L6.
3. `.github/**` is L8 only; the manager merges it last on any given day.
4. If a task needs a file in two lanes, the manager splits it into two packets, or the lanes are run serially.

**Concurrency:** default **2 workers** (+ planner, read-only). Max **3**, and never
while a gate is running, Docker is rebuilding, or the Android emulator is booting
on the 15 GiB host. Merge order after each wave: `L0 → L1 → (L2, L3, L6) → L4 → L5 → L7/L8 → L9`.

---

## 2. Phase ladder

Every phase has: **goal → deliverables → gate → evidence → lanes → estimate**.
A phase starts only when the previous gate is green and its tag exists (`phase-N`).

### P0 — Ground truth (repo boots)

| | |
| --- | --- |
| **Goal** | A clean clone boots with one command and fails loudly if a dependency is missing. |
| **Deliverables** | pnpm workspace + Turborepo; strict TS base; ESLint/Prettier/Vitest; `docker-compose.yml` (Postgres 18 `wal_level=logical`, Mongo 8 `rs0`, Valkey 9, Redpanda, otel-lgtm); `scripts/doctor.ts`; `.env.example`; `AGENTS.md`; CI stub (lint/typecheck/test); `packages/contracts` skeleton. |
| **Gate** | `pnpm install && pnpm typecheck && pnpm lint && pnpm test && docker compose up -d --wait && pnpm doctor:env` |
| **Evidence** | Doctor prints 10+ green checks; `docker compose ps` all healthy; compose cold-boots twice. |
| **Lanes** | L0, L8 (stub) |
| **Estimate** | 2 h serial |

### P1 — Schema + earning engine (the money math)

| | |
| --- | --- |
| **Goal** | Every table in `ARCHITECTURE.md` §5.5 exists; `quoteEarn()` is correct before any UI depends on it. |
| **Deliverables** | Drizzle schema + migrations: `resort_groups`, `properties`, `property_metrics`, `accounts`, `loyalty_wallets`, `loyalty_ledger`, `earn_rules`, `earn_thresholds`, `boost_bands`, `shows`, `reservations`, `play_limits`, `perks`, `idempotency_keys`, `outbox`, `processed_events`; seed: 3 properties (one at 32 % occupancy), 4 tiers, 2 guests, 8 shows; `quoteEarn()` + table-driven tests; `pnpm db:reset`, `pnpm db:seed`. |
| **Gate** | `pnpm db:reset && pnpm db:seed && pnpm test:db && pnpm test:earn` |
| **Invariants proven** | `sum(ledger) == wallet`; negative balance blocked; duplicate `idempotency_key` rejected; 3× band beats 1.5×; threshold bonus adds once; **GAMING never boosted**; quote/commit identical for the same inputs. |
| **Evidence** | Terminal output of the invariant suite + a `psql` row showing a 3,750-pt credit at 32 % occupancy. |
| **Lanes** | L0 |
| **Estimate** | 3 h |

### P2 — Core domain + outbox (write path)

| | |
| --- | --- |
| **Goal** | Every state change is one Postgres transaction that includes an outbox row. No exceptions. |
| **Deliverables** | `wallet.credit/debit`, `booking.create/cancel`, `perk.redeem`, `limits.set/evaluate`, `earn.quote/commit`, `outbox.write`, idempotency middleware, auth (cookie + bearer, property-scoped RBAC), audit log for admin overrides. |
| **Gate** | `pnpm test:core` (real Postgres) |
| **Invariants proven** | Kill between write and outbox → no orphan; retry with same key → single ledger row; limit lock rejects `topUp`; `PROPERTY_ADMIN` cannot touch another property (IDOR test). |
| **Evidence** | Test report + one row in `outbox` next to its ledger row. |
| **Lanes** | L1 |
| **Estimate** | 3 h |

### P3 — The BFF pair (contracts become real)

| | |
| --- | --- |
| **Goal** | Web gets one GraphQL round-trip per screen; mobile gets cacheable REST. Both over the same core. |
| **Deliverables** | `bff-web`: Yoga 5 + Pothos + DataLoader + persisted queries + `/events` SSE + `earnPreview` + `earn` on booking payloads. `bff-mobile`: REST + Zod + OpenAPI 3.1 + Scalar `/docs` + `POST /api/v1/earn/quote` + `ETag` + `GET /api/v1/me/delta`. |
| **Gate** | `pnpm test:bff && pnpm graphql:check && pnpm openapi:check` |
| **Invariants proven** | Unknown PQ hash rejected; N+1 absent (query count assertion); `304` on unchanged mobile payload; 401/403 matrix; one structured validation error (no 500). |
| **Evidence** | GraphiQL screenshot, `/docs` screenshot, SDL + OpenAPI artifacts committed. |
| **Lanes** | L2, L3 (parallel) |
| **Estimate** | 3 h (2 lanes → ~1.75 h wall) |

### P4 — Event spine (the money demo)

| | |
| --- | --- |
| **Goal** | `psql UPDATE` reaches the browser in < 500 ms, with cache invalidation and an audit record. |
| **Deliverables** | Debezium `pgoutput` + EventRouter; topics `domain.{account,wallet,reservation,limit,cage,property,dlq}.v1`; workers: `valkey-invalidator`, `mongo-projector`, `sse-fanout`, `legacy-settler`; DLQ + `/admin/dlq/replay`; fallback ladder (logical slot poller → `LISTEN/NOTIFY`). |
| **Gate** | `pnpm test:cdc && pnpm gate:cdc-latency` |
| **Invariants proven** | p95 < 500 ms over 50 events; replay twice → no duplicate Mongo docs; poison event lands in DLQ and replays; cache key gone < 1 s. |
| **Evidence** | Redpanda Console screenshot, p95 table, trace ID spanning API → broker → SSE. |
| **Lanes** | L6 |
| **Estimate** | 3 h |

### P5 — Web front end (shell + 3 MFEs)

| | |
| --- | --- |
| **Goal** | A judge can complete the three workflows without being told where to click. |
| **Deliverables** | `web-shell` (routing, auth/RBAC, SSE listener, Ops/IAM console); `mfe-loyalty` (wallet, tier bar, ledger, redemption, earn/boost admin, property switcher); `mfe-shows` (browse, **earn preview + ×3 badge**, booking, QR pass, staff scanner); `mfe-limits` (cap, timer, top-up, self-lock, compliance force-lock); `dependency-cruiser` rules green. |
| **Gate** | `pnpm build:web && pnpm test:e2e:web && pnpm lint:deps` |
| **Invariants proven** | Each remote loads from its own origin; killing a remote shows the error boundary, not a white page; badge repaints on `property.boost.changed` without reload; offline QR renders from cache. |
| **Evidence** | Playwright run + 30 s screen recording of the boost → book → check-in flow. |
| **Lanes** | L4 |
| **Estimate** | 4 h |

### P6 — Mobile (Capacitor + PWA)

| | |
| --- | --- |
| **Goal** | The same MFEs, installed as an Android app, with native-only affordances. |
| **Deliverables** | Capacitor wrapper, biometric step-up, native camera QR, offline pass storage, delta sync on reconnect, PWA manifest/service worker. |
| **Gate** | `pnpm build:android && pnpm test:e2e:mobile` |
| **Evidence** | APK installs on emulator; QR scan checks in a reservation; airplane-mode queue syncs. |
| **Lanes** | L5 |
| **Estimate** | 2 h |

### P6.5 — Redesign wave R1–R6 (light-first Bauhaus)

| | |
| --- | --- |
| **Goal** | Replace the dark, scroll-heavy P5 surface with a calm, light-first app that acts above the fold and ships a real one-time QR pass. |
| **Deliverables** | Design language (`12-DESIGN-LANGUAGE.md`); tokens, mark and sketch icons in `packages/ui`; app bar + 5-tab phone nav + summary Home + theme switcher; Wallet/Book/Limits re-cut; real QR + signed `hd1:` pass + replay/tamper rejection; Capacitor camera bridge injected by `assemble-www`. |
| **Gate** | `pnpm typecheck && pnpm lint && pnpm test && pnpm test:pass && pnpm smoke:ui && pnpm smoke:pass` |
| **Evidence** | `docs/screens/` (390×844 + 1440×900, light + dark), 18 pass unit + 15 pass E2E checks, 16 UI checks. |
| **Lanes** | L4 (3 workers) + L5 |
| **Estimate** | 3 h wall (4 workers + manager) |
| **Plan** | [`13-REDESIGN-PLAN.md`](./13-REDESIGN-PLAN.md) — R1–R6, plus the P7/P8 continuation packets in §7. |

### P6.6 — Luxury Noir redesign + native transport (shipped 2026-12-12)

| | |
| --- | --- |
| **Goal** | Re-skin the whole surface to Luxury Noir + glassmorphism and make the bundled APK talk to the BFF without a dev server. |
| **Deliverables** | Noir/Ivory token layer + glass primitives; shell/MFE sweeps; runtime API base + bearer session + CORS; `loginWithToken`; Excalidraw architecture map. |
| **Gate** | `pnpm typecheck && pnpm lint && pnpm test && pnpm smoke:ui && node scripts/verify-wiring.mjs` |
| **Evidence** | 19/19 wiring checks, UI 27/27, API 11/11, APK rebuilt, `docs/screens/` refreshed. |
| **Lanes** | L0 manager + L1–L4 workers + L5 manager + L6 docs + L7 verify |
| **Estimate** | ~2 h wall (4 workers in parallel) |
| **Plan** | [`15-LUXURY-NOIR-REDESIGN.md`](./15-LUXURY-NOIR-REDESIGN.md) → [`16-LUXURY-NOIR-DESIGN.md`](./16-LUXURY-NOIR-DESIGN.md) |

### P7 — Legacy SOAP + ACL (rubric #10, live)

| | |
| --- | --- |
| **Goal** | A modern JSON request settles against real SOAP/XML, and failure degrades safely. |
| **Deliverables** | Java 21 JAX-WS server (`getMemberBalance`, `postCompSettlement`); `legacy-adapter` (JSON ⇄ XML, circuit breaker, bulkhead, 120 s Valkey cache); `legacy-settler` async path; simulated floor spend → `play_limits`. |
| **Gate** | `pnpm test:legacy` |
| **Invariants proven** | Round-trip trace shows the SOAP hop; `docker stop legacy-soap` → breaker opens, cached read served, settlement lands in DLQ; replay succeeds after restart. |
| **Evidence** | WSDL + XML request/response capture; breaker state screenshot. |
| **Lanes** | L7 |
| **Estimate** | 2 h |

### P8 — Observability, alerts, load

| | |
| --- | --- |
| **Goal** | Every claim in the deck is visible on a dashboard, and every alert can be fired on command. |
| **Deliverables** | OTel bootstrap (`--import`) + `traceparent` through outbox/broker; pino JSON logs; Grafana dashboards (system + business); 4 alert rules + webhook; Sentry RUM; `k6` scripts. |
| **Gate** | `pnpm test:otel && pnpm alerts:verify && pnpm k6:smoke` |
| **Invariants proven** | One trace ≥ 6 spans across HTTP → PG → broker → worker → SSE; each of the 4 alerts fires in < 60 s via its trigger; k6 reports p50/p95 warm vs cold. |
| **Evidence** | Trace waterfall, 4 alert screenshots, `k6-summary.txt`. |
| **Lanes** | L8 |
| **Estimate** | 2 h |

### P9 — Security CI + AI review (rubric #7)

| | |
| --- | --- |
| **Goal** | A planted-vulnerability PR is blocked with inline annotations, on camera. |
| **Deliverables** | `ci.yml` (lint/type/test/build) + `security.yml` (Semgrep + custom resort rule, Gitleaks, Trivy, zizmor, dependency-cruiser); `.coderabbit.yaml`; branch protection; `demo/planted-vuln` PR (hardcoded secret, SQL concatenation, cross-MFE import). |
| **Gate** | `pnpm gate:security` → checks red on the demo PR, green on `main` |
| **Evidence** | PR screenshot: merge blocked, 4+ red checks, CodeRabbit inline comment. |
| **Lanes** | L8 |
| **Estimate** | 2 h |

### P10 — Demo hardening & submission

| | |
| --- | --- |
| **Goal** | Three cold rehearsals, then record once. No live debugging. |
| **Deliverables** | Demo script timed to the video; seed reset script; slides with pasted artifacts; README with links; `git tag v1.0.0`; recording + upload. |
| **Gate** | `pnpm demo:cold` (fresh clone → up → seed → script in < 15 min) ×3 |
| **Evidence** | Recording, deck PDF, public repo, every link opened logged out. |
| **Lanes** | L9 |
| **Estimate** | 2.5 h |

---

## 3. Dependencies & clock map

```mermaid
flowchart LR
    P0["P0 Ground"] --> P1["P1 Schema + Earn"]
    P1 --> P2["P2 Core + Outbox"]
    P2 --> P3["P3 BFF pair"]
    P2 --> P4["P4 CDC spine"]
    P3 --> P5["P5 Web shell + MFEs"]
    P5 --> P6["P6 Mobile"]
    P3 --> P7["P7 Legacy SOAP"]
    P3 --> P8["P8 Observability"]
    P4 --> P8
    P1 --> P9["P9 Security CI"]
    P6 --> P10["P10 Demo"]
    P7 --> P10
    P8 --> P10
    P9 --> P10
    L8["L8 CI workflows can start at P0"] -.-> P9
    L7["L7 Java sim can start at P0"] -.-> P7
```

**Serial estimate:** ~28.5 h. **With 2–3 lanes:** ~18–20 h wall clock — which is the
point of the lane map. The two long poles are **P5 (UI)** and **P4 (spine)**; start
them the moment their dependency is green, never "after the UI is done".

**Suggested wall clock (Day 1 → Day 2):**

| Window | Lanes running | Milestone |
| --- | --- | --- |
| 09:00–11:00 | L0, L7, L8 | P0 green; Java SOAP skeleton compiles |
| 11:00–14:00 | L0 → L1 | P1 green (schema + earn math proven) |
| 14:00–17:00 | L1, L6, L8 | P2 green; Debezium connector config landed |
| 17:00–20:30 | L2 + L3, L6 | P3 green; P4 within one failing test |
| 20:30–01:00 | L6, L4 | P4 green (latency proof); P5 half-done |
| 01:00–07:00 | — | sleep. Do not pull an all-nighter. |
| 07:00–11:00 | L4, L5 | P5 green; P6 green |
| 11:00–13:00 | L7, L8 | P7 green; P8 green |
| 13:00–14:30 | L8, L9 | P9 green (blocked PR + screenshots) |
| 14:30–16:30 | L9 | P10 rehearsals, recording, upload |
| 16:45 | — | submit; **no commits after** |

If the event starts later than 09:00, compress P0/P1 only — never P4/P5.

---

## 4. Task packet (the only thing a worker receives)

```md
PHASE: P4            LANE: L6            PLANNER: hydrogen|deepseek
TASK: <one sentence, one outcome>
CONTEXT: <3–6 file paths + doc section>
TOUCH: <globs the worker may edit — nothing else>
CONSTRAINTS: outbox-only writes; consumers idempotent on event_id;
             no new dependency; no cross-lane imports.
DONE WHEN: <exact command> exits 0, and <observable artifact> exists.
DO NOT: commit, push, edit .github/, edit packages/contracts, refactor.
REPORT: files changed, gate output (verbatim tail), blockers, next step.
```

Rules the manager enforces before dispatch:

1. `TOUCH` is disjoint from every running lane.
2. `DONE WHEN` is a command, not an adjective.
3. The packet fits in one screen; if it needs two, it is two packets.
4. A worker that reports "done" without gate output gets one retry, then is replaced by the manager.

---

## 5. Gate & merge protocol

1. **Gate scripts live in the repo** (`scripts/gates/gN.ts`), so the gate is reproducible by a judge, not a claim in chat.
2. Gate runs **on the manager's tree after the lane's changes are committed** to its branch (or staged in the shared checkout if worktrees are not used).
3. Red gate → no new packets for that lane; the manager issues a **fix packet** with the failing output inline. Scope never expands to fix a red gate.
4. Green gate → `git tag phase-N`, update `STATUS.md`, decrement the phase's budget line in `USAGE.md`, then open the next wave.
5. **Review is a different agent** than the builder (planner reviews L1/L2/L6 diffs; manager reviews L4/L8). The review prompt is in `09-AGENT-WORKFLOW.md`.
6. Commit style: one concern per commit, conventional prefixes (`feat:`, `fix:`, `test:`, `chore:`), lane name in the body.
7. Every 90 minutes: commit + tag + `STATUS.md`. A dead laptop costs 90 minutes, not the event.

---

## 6. Budget & model policy

`USAGE.md` is append-only. One row per dispatched task:

| ts | phase | lane | role | model | wall min | requests | retries | gate | notes |
| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |

* **Token counts are recorded only when the provider exposes them.** Otherwise wall-time + request count + retry count are the proxy — honest and sufficient for deciding when to switch.
* **Per-phase cap:** P0 40 min agent time, P1–P4 90 min each, P5 150 min, P6–P9 60 min each, P10 90 min. Exceed by 40 % → manager triggers the routing ladder, not a longer loop.
* **Planner budget:** 1 plan per phase + 1 revision. A third plan revision means the spec is wrong, not the model.
* **Review budget:** 1 review per gate. Findings are fixed by the builder in the same lane.

**Degradation ladder** (when budget or model quota runs out):

```
3 lanes → 2 lanes → 1 lane serial → minimum path (§7) → freeze + record
```

Freezing is a valid outcome: a green P4 + P5 + P9 with a recorded cut beats a
half-built P6 and a broken demo.

---

## 7. Minimum path (if you are behind)

Cut in this order. Stop at the line.

1. Sentry RUM → browser console + OTel logs.
2. OWASP ZAP artifact → keep Semgrep/Gitleaks/Trivy/zizmor (the four blocking checks are the point).
3. Capacitor APK → PWA in a mobile viewport (say "same MFEs, installable PWA"; keep the biometric route on web).
4. Live SOAP call → adapter code + WSDL capture (the diagram still earns #10).
5. k6 full matrix → one 60 s smoke run with p95 numbers.
6. Admin earn/boost panels → seeded config + a `psql`/GraphQL admin mutation shown in the video.
7. Offline QR cache → online-only QR.

**Never cut:** CDC < 500 ms, cache invalidation, play-limit lock, earn preview + boost badge, blocked PR, firing alert, QR check-in, the deck.

---

## 8. Kickoff checklist (P0, in order)

```bash
# 1. skeleton
pnpm init && pnpm add -D turbo typescript @types/node vitest eslint prettier
# 2. workspace + tsconfig.base.json + eslint.config.js
# 3. compose: postgres:18 (wal_level=logical), mongo:8 --replSet rs0,
#    valkey:9, redpandadata/redpanda, grafana/otel-lgtm
docker compose up -d --wait
# 4. doctor + .env.example + AGENTS.md (copy the rules block from 09)
pnpm doctor:env
# 5. CI stub: lint + typecheck + test on push
# 6. tag
git add -A && git commit -m "chore: P0 skeleton" && git tag phase-0
```

P0 is green when a **fresh clone** runs steps 1–4 with one command and prints
only green checks. That is the first thing a judge will try.

---

## 9. Where this plan lives

| Artifact | File |
| --- | --- |
| Phase plan (this) | `docs/10-PHASED-EXECUTION-PLAN.md` |
| Redesign contract | `docs/12-DESIGN-LANGUAGE.md` |
| Redesign + P7/P8 packets | `docs/13-REDESIGN-PLAN.md` |
| Architecture + schema | `ARCHITECTURE.md` |
| Living state | `docs/state/STATUS.md` |
| Append-only journal | `docs/state/LOGBOOK.md` |
| Cost / routing ledger | `docs/state/USAGE.md` |
| Agent rules | `AGENTS.md` (created in P0) |
| Demo script | `docs/05-DEMO-SCRIPT.md` (numbers updated to the earn flow in P10) |

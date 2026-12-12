# 04 — Build Plan

> **Superseded for ordering and stack.** The canonical phase ladder is
> [`10-PHASED-EXECUTION-PLAN.md`](./10-PHASED-EXECUTION-PLAN.md) (P0–P10, lanes,
> gates, model routing). This file remains useful for the **hour-by-hour rubric
> discipline**, the **brief intake worksheet**, and the **definition of done per
> rubric row** — but its stack picks (Expo, Re.Pack, SigNoz, k3d) no longer apply.
> Use [`ARCHITECTURE.md`](../ARCHITECTURE.md) for the stack and schema.

Timeline reality: the window is **09:00 Day 1 → 17:00 Day 2 (32 h wall clock)**.
With ~6 h sleep and food, you get **~24 productive hours**. The plan below
assumes that, not 32.

The strategy is simple: **the rubric is 80% pre-buildable**. Arrive with a
working system, and Day 1 becomes a domain translation instead of a build.

---

## 1. Pre-work backlog (before Day 1)

Ordered by "points per hour". Do not start Phase 3 before Phase 1 is green.

### P0 — Foundations (≈9 h)

| # | Task | Acceptance |
|---|---|---|
| P0.1 | Monorepo: pnpm workspaces, Turborepo, tsconfig base, eslint, prettier, Vitest | `pnpm build` and `pnpm test` pass from clean clone |
| P0.2 | `docker compose` with postgres/mongo/valkey/redpanda + `make up`, `make down`, `make seed` | Cold boot twice in a row without manual steps |
| P0.3 | Postgres schema: `orders`, `customers`, `outbox` + Drizzle migrations | `SHOW wal_level` = logical |
| P0.4 | `/healthz` on every service + a `make doctor` that checks all ports | `make doctor` prints 12 green lines |
| P0.5 | `AGENTS.md` + `docs/adr/` skeleton + `.env.example` | A fresh agent can orient from repo alone |

### P1 — The spine (≈11 h) — *this is the highest-value block*

| # | Task | Acceptance |
|---|---|---|
| P1.1 | Outbox writer helper: row + event in one transaction | Kill the process mid-write; no orphan event, no missing event |
| P1.2 | Debezium connector + EventRouter → `domain.*.v1` topics | One `UPDATE` produces one Avro event in Redpanda Console |
| P1.3 | Projector consumer → Mongo read model, idempotent on `event_id` | Replay the topic twice; document count unchanged |
| P1.4 | `sse-fanout`: Kafka → SSE, with `Last-Event-ID` resume | `curl -N /events` shows the event < 1 s after `psql` |
| P1.5 | Cache invalidator consumer → Valkey tag eviction | Stale key disappears within 1 s of the update |
| P1.6 | DLQ topic + `/admin/dlq` replay endpoint | Poison message lands in DLQ, replay succeeds |
| P1.7 | **The demo script for P1, written down** | You can perform it cold, twice, in under 90 s |

> If you only complete P1, you have a defensible story for #4, #5, #6 and
> most of #8. Do not skip P1 for UI polish.

### P2 — Contracts and clients (≈9 h)

| # | Task | Acceptance |
|---|---|---|
| P2.1 | GraphQL schema (Pothos) + persisted queries + DataLoader | GraphiQL works; an unknown query hash is rejected |
| P2.2 | REST + OpenAPI 3.1 + Scalar docs page on `bff-mobile` | `/docs` renders; `openapi-typescript` generates a client |
| P2.3 | Better Auth: cookie on web, bearer on mobile, 1 protected route each | 401 without token, 200 with |
| P2.4 | TanStack Query + typed client in `packages/domain` | One hook used by both shells |
| P2.5 | Pact contract test: shell ↔ each remote | `pnpm test:contract` fails when a prop is removed |

### P3 — Front ends (≈10 h)

| # | Task | Acceptance |
|---|---|---|
| P3.1 | `web-shell` with MF2 host, remote manifest, error boundary, skeleton | Shell renders with a remote loaded from `:3001` |
| P3.2 | `mfe-dashboard` remote, independent build + deploy script | Its own `dist/` and its own preview URL |
| P3.3 | `mfe-operations` remote with the write form | Two remotes, two origins, two deploys |
| P3.4 | Expo app: 3 screens (list, detail, action), shared `packages/ui` | Runs on web, iOS simulator, Android emulator |
| P3.5 | Re.Pack mini-app registry with one mini-app | Mini-app loads at runtime, not at build time |
| P3.6 | Offline: TanStack Query persistence + optimistic mutation queue | Airplane mode → action queued → syncs on reconnect |

### P4 — Trust layer (≈7 h)

| # | Task | Acceptance |
|---|---|---|
| P4.1 | OTel everywhere + collector + SigNoz + 6-span trace | One trace ID visible in SigNoz across HTTP/pg/kafka |
| P4.2 | pino → OTel logs with `trace_id` | Log line links to the trace in the UI |
| P4.3 | 5 alert rules + webhook | `docker stop projector` fires an alert in < 60 s |
| P4.4 | Sentry web + mobile | A thrown error appears with a stack trace |
| P4.5 | GitHub Actions: lint, typecheck, test, build | Green on a fresh PR |
| P4.6 | Security workflows: Semgrep, CodeQL, Trivy, Gitleaks, zizmor, ZAP | Planted secret + SQLi blocked; report artifacts uploaded |
| P4.7 | Branch protection + CODEOWNERS + `ARCHITECTURE.md` rules for the AI reviewer | Merge disabled on red |
| P4.8 | `make k6` + k3d HPA run, screenshots archived | `Scaled up … 2 → 8` in the event log |

### P5 — Slides and evidence (≈5 h, do this *before* the event)

| # | Task | Acceptance |
|---|---|---|
| P5.1 | Deck skeleton, 10 slides = 10 rubric rows | Every slide has a proof placeholder |
| P5.2 | #9 scaling diagram + numbers table | Diagram exports to PNG at 2× |
| P5.3 | #10 legacy diagram + roadmap | Same |
| P5.4 | Legacy SOAP simulator + adapter skeleton | Adapter returns a mapped JSON response |
| P5.5 | Demo script (see `05-DEMO-SCRIPT.md`) rehearsed once end-to-end | Under 15 min, no dead air |

**Total pre-work: ~51 h.** Over three weeks that is ~2.5 h/weekday + one long
weekend day. If you have less time, do P1 → P4.6 → P5 in that order and accept
a thinner UI.

---

## 2. Day 1 — 09:00 to 01:00

**Hard rule: no architecture decisions after 11:00.** The brief changes nouns,
not layers. If you find yourself debating a tool at 14:00, you have already lost.

| Time | Block | Output |
|---|---|---|
| 09:00–09:40 | **Brief intake** (worksheet below) — read it twice, write the domain nouns | One page: entities, 3 core flows, 2 differentiators, 1 "wow" |
| 09:40–10:20 | Map each rubric row to a concrete screen/endpoint in *this* domain | The 10-row table filled in |
| 10:20–11:00 | Rename the placeholder domain → brief domain across DB, contracts, UI | `rg "Order"` returns only the new nouns |
| 11:00–13:00 | Schema + seed + migrations for the real domain | `make seed` produces believable data |
| 13:00–14:00 | Core commands + outbox + CDC verified against the new tables | The P1 demo works with the new entity |
| 14:00–16:30 | BFF: 6 GraphQL queries/mutations + 4 REST resources for the real flows | GraphiQL + `/docs` both complete |
| 16:30–19:00 | Web shell: 2 remotes, the 3 screens that demo the flows | Clickable end-to-end |
| 19:00–21:30 | Mobile: same 3 screens, shared components, one native-only affordance (push or camera) | Runs on both emulators |
| 21:30–23:00 | Realtime: SSE subscription in the UI + optimistic write + cache invalidation visible | The money shot works in the browser |
| 23:00–00:00 | Agent: MCP tools over the real endpoints + streaming chat panel | One tool call traced end-to-end |
| 00:00–01:00 | **Ship checkpoint**: tag `day1`, write `STATUS.md` (what works, what doesn't) | A stranger can resume from disk |

Sleep 01:00–07:00. Do not pull an all-nighter; Day 2 is where the points are
actually collected (slides, video, polish).

---

## 3. Day 2 — 07:00 to 17:00

| Time | Block | Output |
|---|---|---|
| 07:00–08:00 | Triage `STATUS.md`; fix only what the demo touches | Green path verified |
| 08:00–09:30 | Dashboards: one "system" board + one "business" board; 5 alerts armed | Screenshots archived |
| 09:30–10:30 | Load test + HPA evidence run; capture the scale-out event | `k6-summary.txt`, `hpa-events.txt`, 2 screenshots |
| 10:30–11:30 | Security demo prep: the planted-secret PR, the ZAP report | PR URL + report artifact |
| 11:30–12:30 | Legacy: SOAP sim up, adapter wired, 2 MCP tools, diagram final | Working call + diagram PNG |
| 12:30–13:00 | Lunch + **freeze the code**: `git tag v1.0.0`, no more feature commits | Tag exists |
| 13:00–14:30 | Deck: 10 slides, each with its proof artifact pasted in | Exported PDF |
| 14:30–15:45 | **Record the demo** — segment by segment, per `05-DEMO-SCRIPT.md` | Raw takes, then one assembled cut |
| 15:45–16:15 | Upload: repo (public), deck PDF, video (unlisted), README with links | Links verified in a private window |
| 16:15–16:45 | **Second pair of eyes**: open every link logged out; check video audio; check repo builds | Everything opens |
| 16:45–17:00 | Submit the link. Do not touch anything after. | Confirmation screenshot |

> The 17:00 rule is **disqualification for commits after the cutoff**. Treat
> 16:45 as the real deadline. If a link is broken at 16:50 you want 10 minutes,
> not 10 seconds.

---

## 4. Brief intake worksheet

Fill this in the first 40 minutes. It is the only document that matters on Day 1.

```md
## Brief (one sentence, in my words)

## Domain nouns
| Placeholder | Real entity | Notes |
|---|---|---|
| Order       |             |       |
| Customer    |             |       |
| Event       |             |       |

## The three flows I will demo
1. Read:  ______________  (proves #1, #2, #3, #4, #5)
2. Write: ______________  (proves #6, #8)
3. Async: ______________  (proves #6, #9 story)

## Two differentiators the brief asks for
1.
2.

## The one "wow" moment (10 seconds, no explanation needed)

## What I am deliberately NOT building
-
-

## Rubric mapping
| # | What the panel will see | Where |
|---|---|---|
| 1 |  |  |
| 2 |  |  |
| … |  |  |
```

---

## 5. Definition of done, per rubric row

Copy this into `STATUS.md` and tick it. If a box is unticked at 13:00 on Day 2,
it does not exist.

**#1 Cross-platform**
- [ ] Same feature on web, iOS simulator, Android emulator in one continuous shot
- [ ] One shared component file visibly imported by both shells
- [ ] A platform-specific branch named out loud ("camera only on native")

**#2 MFE + BFF**
- [ ] Two remotes, two distinct origins, two CI jobs, two deploy badges
- [ ] Shell mounts a remote fetched at runtime; broken remote shows fallback
- [ ] Two BFFs with genuinely different auth and payload shape

**#3 Protocol**
- [ ] GraphQL SDL published; persisted query rejected when unknown
- [ ] OpenAPI 3.1 renders in Scalar; generated client compiles
- [ ] One validation error returned as a structured error, not a 500

**#4 Caching**
- [ ] `x-cache: HIT` on the second request
- [ ] Hit-ratio panel with a real number
- [ ] Write → cache invalidated → next read is MISS then fresh

**#5 Polyglot**
- [ ] One request reads Postgres and Mongo (join shown in the trace)
- [ ] The reason for each store stated in one sentence
- [ ] Consistency model named (outbox + idempotent projector)

**#6 Streaming + CDC**
- [ ] Broker UI shows the topic and the message
- [ ] `psql UPDATE` → UI updates < 500 ms, no refresh
- [ ] Outbox + DLQ + idempotency visible in code or on screen

**#7 Review + security**
- [ ] PR with planted secret + injection: 4 checks red, merge blocked
- [ ] Annotations point at the exact lines
- [ ] Branch protection screenshot; AI review comment visible

**#8 Observability**
- [ ] One trace with ≥ 6 spans across HTTP → pg → kafka → consumer
- [ ] Log line linked to the trace
- [ ] Alert fires live (or a clip of it) with a runbook link

**#9 Scaling**
- [ ] Topology diagram with 3 regions and named data replication
- [ ] Per-workload scaling policy (RPS, queue lag, CDC lag)
- [ ] Measured k6 output + HPA event log + cost table

**#10 Legacy**
- [ ] Facade + ACL + CDC + command channel on one diagram
- [ ] Phased cutover with rollback gates
- [ ] MCP tool gateway with read-only default + human approval for writes
- [ ] (Bonus) the demo actually calls the SOAP simulator through the adapter

---

## 6. If you are behind

Cut in this order. Stop at the line.

1. Second MFE remote → one remote (still independently deployed).
2. Re.Pack mini-apps → plain Expo screens (say "shared core, one shell").
3. Two BFFs → one BFF, two route groups.
4. Agent chat UI → MCP server + CLI demo only.
5. Sentry → OTel browser only.
6. ZAP → keep Semgrep/CodeQL/Trivy/Gitleaks.
7. k3d evidence → vendor sizing math.
8. Legacy simulator → diagram + adapter code shown, not called.

**Never cut:** the CDC demo, the cache invalidation demo, the blocked PR, the
firing alert, the three-platform shot, the deck. Those *are* the submission.

---

## 7. Two rules that protect the score

- **Every 90 minutes, commit and tag.** A dead laptop at 23:00 should cost 90
  minutes, not the event.
- **Never debug infrastructure after 22:00 on Day 1.** If the broker is broken at
  22:00, the fallback is `Postgres LISTEN/NOTIFY + SSE`, which still demos
  realtime — and you write "CDC via logical replication, demoed with
  LISTEN/NOTIFY due to environment constraints" in the deck. Panels respect an
  honest fallback far more than a broken demo.

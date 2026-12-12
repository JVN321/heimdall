# Agentic AI & Skills Hackathon — Architecture & Decision Pack

**Solo build, 10 rubric areas × 10 points = 100.**

This pack is the pre-build output: the architecture, the option space, the picks,
the 32-hour plan, and the demo script. It is deliberately built so that **the
brief being handed to you at 09:00 on Day 1 does not change the architecture** —
only the domain nouns.

---

## ⚠️ One thing to confirm before you rely on this

> **Status of this pack (superseded in part):** the stack picks below (Expo, Re.Pack,
> SigNoz, k3d) were replaced during design review. The **canonical** architecture is
> [`ARCHITECTURE.md`](./ARCHITECTURE.md), and the **canonical build order** is
> [`docs/10-PHASED-EXECUTION-PLAN.md`](./docs/10-PHASED-EXECUTION-PLAN.md).
> Read those two first; this README stays as the decision history.

The handbook says **November 12–13**, but the current date is **11 Dec 2026**.
Either the handout is from a prior cycle, or the event is **November 2027**.
The plan in `docs/04-BUILD-PLAN.md` assumes you have **≥ 3 weeks of pre-work
time**. If the event is sooner, cut straight to the "minimum viable rubric"
column in `docs/00-RUBRIC-STRATEGY.md`.

---

## TL;DR — the recommended stack

| # | Rubric area | Pick | Why it wins the point |
|---|---|---|---|
| 1 | Cross-platform front end | **Expo SDK 57** (RN 0.86, React 19.2, Hermes v1) + Expo UI + Expo Router v7 | One TypeScript codebase → Web + iOS + Android. New Architecture mandatory, no legacy branch to fight. |
| 2 | MFE + BFF | **Module Federation 2.0** (Rspack) for web + **Re.Pack 5** mini-apps for mobile; **two BFFs** (web/mobile) | Real runtime composition + independent deploys, not folders. Two BFFs is the textbook-correct answer. |
| 3 | BFF API protocol | **GraphQL** (Yoga 5 + Pothos + DataLoader + persisted queries) on web BFF; **REST/OpenAPI 3.1** on mobile BFF | Structured schema *and* protocol polyglot; DataLoader doubles as the batching story for #4. |
| 4 | Caching | **Valkey 9** + TanStack Query + HTTP/ETag + CDN, invalidated by CDC | Three tiers, measurable hit ratio, and cache invalidation is *event-driven* — ties #4 to #6. |
| 5 | Polyglot persistence | **PostgreSQL 18** (system of record + outbox) + **MongoDB 8** (documents, feeds, agent transcripts) | Real SQL + real NoSQL, both with change streams/logical replication. |
| 6 | Event streaming & CDC | **Redpanda** (Kafka 4.x protocol, no JVM) + **Debezium** Postgres connector + transactional outbox | Sub-second `psql UPDATE → UI update` with a trace. This is the money demo. |
| 7 | Code review & security | **Semgrep + CodeQL + Trivy + Gitleaks + zizmor + ZAP baseline** in GitHub Actions, plus an AI PR reviewer | Every check visible, every finding annotated, merge actually blocked. |
| 8 | Observability & alerting | **OpenTelemetry** → **SigNoz** (traces/logs/metrics in one pane) + Sentry RUM + alert webhooks | One trace from mobile tap → BFF → Postgres → CDC → SSE. Alerts fire live. |
| 9 | Deployment & scaling *(theory)* | **k8s + HPA + KEDA + Karpenter**, multi-region Active-Passive, Aurora Global / Atlas multi-region / Redpanda RF=3 | Theory *backed by a real k6 run and HPA scaling screenshot*. Nobody else will have evidence. |
| 10 | Legacy integration *(theory)* | **Strangler Fig + Kong/APISIX facade + anti-corruption adapter + Debezium from legacy DB + MCP tool gateway** | A working Java/SOAP "legacy simulator" in Docker that the demo actually calls through the adapter. |

Full reasoning, alternatives and rejected options: `docs/01-DECISION-MATRIX.md`
and `docs/03-STACK-PICKS.md`.

---

## The six strategic bets

1. **Build the rubric, not the app.** 20 of 100 points (#9, #10) are slides only.
   Another ~30 (#4, #6, #7, #8) are infrastructure you can pre-build *before* you
   know the domain. Only #1–#3 and #5 need the brief's nouns. Pre-build the 80.
2. **One event spine, instrumented end-to-end.** Postgres → outbox → Debezium →
   Redpanda → consumers → SSE. Cache invalidation, read models, realtime UI and
   the observability trace all ride the same spine. One build, four rubric rows.
3. **Every architectural claim must be observable.** Cache hit ratio, CDC lag,
   queue depth, p95 and error rate are all on one dashboard. "Theoretical" slides
   (#9) cite measured numbers.
4. **Two shells, one brain.** Expo for native, Rspack/React for web, shared
   `packages/ui` (react-native-web) + `packages/domain`. Say this out loud in the
   deck — it is the honest, senior answer to "single codebase + real MFE".
5. **Agent-native, not agent-themed.** The hackathon is called *Agentic AI &
   Skills*; the rubric isn't. Ship an MCP server over your own domain APIs +
   streaming agent + LLM tracing (Langfuse) as the differentiator, but never at
   the cost of a rubric row.
6. **Freeze early.** Upload by 16:30 on Day 2. The 17:00 cutoff is
   disqualification-on-commit, not a soft deadline.

---

## Index

| File | What it is |
|---|---|
| `panel/index.html` | **Interactive decision panel** — click presets, pick per-row options, see hours / risk / points-at-risk update live. Open in a browser. |
| `docs/00-RUBRIC-STRATEGY.md` | Where the 100 points actually are, and the minimum viable artifact per row. |
| `docs/01-DECISION-MATRIX.md` | The full option space, scored. Rejected options and why. |
| `docs/02-ARCHITECTURE.md` | Chosen architecture, C4-ish diagrams, request/event flows, repo layout. |
| `docs/03-STACK-PICKS.md` | Per-layer rationale, exact versions, learning cost, failure modes. |
| `docs/04-BUILD-PLAN.md` | Pre-work backlog + hour-by-hour Day 1 / Day 2. |
| `docs/05-DEMO-SCRIPT.md` | Video script mapped 1:1 to the rubric, with timings and B-roll. |
| `docs/06-LEGACY-INTEGRATION.md` | Requirement #10 content: diagram, patterns, roadmap, guardrails. |
| `docs/07-SCALING.md` | Requirement #9 content: topology, autoscaling, load numbers, cost model. |
| `docs/08-RISK-REGISTER.md` | What breaks at 02:00 and the pre-decided fallback for each. |
| `docs/09-AGENT-WORKFLOW.md` | How to run Antigravity + opencode + T3 Code without stepping on yourself. |
| `docs/10-PHASED-EXECUTION-PLAN.md` | **Canonical build order**: P0–P10, lane ownership, gates, planner/worker routing, cut ladder. |
| `docs/state/STATUS.md` · `docs/state/USAGE.md` | Living build state + orchestration budget ledger. |
| `docs/state/LOGBOOK.md` | Append-only build journal: commands, failures, fixes, gate results. |
| `docs/adr/` | ADR template + the first decision record. Ten of these are a cheap, disproportionate win in the Q&A. |

---

## How to use this pack

**Today:** open `panel/index.html`, pick a preset, then justify or override each
row. The panel is the decision record; the docs are the argument behind it.

**Before Day 1:** execute the pre-work backlog in `docs/04-BUILD-PLAN.md` §1.
That backlog is ~90% of the rubric and none of it needs the brief.

**Day 1, 09:00:** read the brief, fill in the domain table at the top of
`docs/04-BUILD-PLAN.md` §3, and never re-open an architecture decision after
11:00. Decision churn is the #1 way this build loses points.

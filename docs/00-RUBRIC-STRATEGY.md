# 00 — Where the 100 points actually are

The rubric is not a feature list. It is **ten independent claims**, each worth
10 points, each demonstrated in a 10–20 minute video. The scoring pattern in
this kind of panel is: *did I see it, is it real, could you defend it.*

That has three consequences:

1. **A shallow but visible implementation beats a deep invisible one.** A cache
   layer with a hit-ratio panel and a cache-busting demo scores; a clever cache
   you never show does not.
2. **Slides are not free points.** #9 and #10 are "theory only", which means the
   panel grades *architecture thinking*. Most entrants paste a generic AWS
   diagram. You will show measured numbers and a working legacy adapter.
3. **Every row needs a "proof artifact".** A URL, a dashboard, a trace ID, a
   failing check, a `psql` command. If you can't point at it in the video, it
   didn't happen.

---

## Point map

| # | Area | Type | Proof artifact | Solo build cost | Pre-buildable? |
|---|---|---|---|---|---|
| 1 | Cross-platform front end | code | Same screen on web + iOS simulator + Android emulator, from one `apps/mobile` + shared packages | 6–8 h | Scaffold only |
| 2 | MFE + BFF | code | Two remotes loaded at runtime, each with its own deploy URL; two BFFs with different contracts | 8–10 h | **Yes, fully** |
| 3 | BFF API protocol | code | GraphQL playground + persisted query; OpenAPI 3.1 spec rendered in Scalar | 4–5 h | **Yes, fully** |
| 4 | Caching | code | Hit/miss counters + p95 before/after + live invalidation | 3–4 h | **Yes, fully** |
| 5 | Polyglot persistence | code | `psql` join + Mongo document in the same request path, with the trade-off stated | 4–5 h | **Yes, fully** |
| 6 | Event streaming + CDC | code | `UPDATE` in psql → UI changes < 500 ms → trace shows the whole path | 6–8 h | **Yes, fully** |
| 7 | Code review + security | config | A PR with a planted secret + SQLi, blocked by required checks | 3–4 h | **Yes, fully** |
| 8 | Observability + alerting | config | One trace across 5 hops; alert fires when a service is killed | 4–5 h | **Yes, fully** |
| 9 | Deployment + scaling | **theory** | Diagram + k6 run + HPA scale-out screenshot + cost table | 4–5 h | **Yes, fully** |
| 10 | Legacy integration | **theory** | Diagram + working SOAP simulator + adapter + MCP tools | 5–6 h | **Yes, fully** |

**Pre-buildable: 8 of 10 rows, ~67 points.** Only #1 and the domain half of #5
need the brief's nouns. That is the entire strategy: arrive with a working
80-point system, spend Day 1 turning it into the brief's product.

---

## What the evaluator is actually checking, row by row

### 1. Cross-platform front end
They look for: one repo, three targets, shared components, not three forks.
They are unimpressed by "we used React Native" if the web target is a separate
codebase. **Say the words "single codebase, platform-specific adapters" and show
the same component file imported in both.**

Failure mode: a web app plus a "mobile-ready" claim with no emulator footage.
Use a real iOS simulator + Android emulator in the video, side by side.

### 2. MFE + BFF
Two independent claims, often conflated. MFE means **runtime composition across
deploy boundaries** — separate builds, separate URLs, independent release. BFF
means **a client-specific backend** — not an API gateway, not a shared REST tier.
The killer detail: *two* BFFs (web session/cookie/aggregation, mobile
token/offline-delta/push) because the clients have different needs. That is the
sentence that earns the point.

Failure mode: a monorepo with `apps/shell` and `apps/remote` that are always
deployed together. If they can't be released independently, it's a module, not
an MFE.

### 3. BFF API protocol
"REST, GraphQL, or an equivalent structured API interface." The word
*structured* is the bar: schema, typed contracts, versioning, validation.
GraphQL with a published SDL + persisted queries is unambiguous. Add REST with
OpenAPI on the mobile BFF to show protocol judgement, not protocol fashion.

Failure mode: tRPC. It's excellent engineering and terrible rubric optics —
the panel sees "RPC helper", not "structured API interface".

### 4. Caching
They want a *layer*, not a directive. Show: what is cached, where, TTL policy,
key design, invalidation, stampede protection, and a measurement. The strongest
version invalidates from the event stream — that's a senior answer and it
cross-scores with #6.

Failure mode: `Cache-Control: max-age=60` on static assets only. That's a CDN
default, not an architecture.

### 5. Polyglot persistence
Two engines, two reasons. The justification matters more than the products:
Postgres for invariants/transactions/money; Mongo for variable-shape documents
(feeds, agent transcripts, third-party payloads). State the consistency model
between them (outbox + eventual, or dual-write + reconciler) — that's the part
that separates a senior answer from a checkbox.

Failure mode: Postgres + "we also have Redis, which is NoSQL". Redis is a cache
here; the panel will not count it. Use a real document store.

### 6. Event streaming + CDC
Three things must be visible: a **broker**, a **publisher**, and a **CDC**
path from the database. Then one live trigger proving instant push. The
transactional outbox is the credibility marker — it proves you understand the
dual-write problem. DLQ + idempotent consumer + schema contracts are the
follow-through.

Failure mode: websockets wired directly to DB writes. That's realtime, not
streaming, and has no CDC.

### 7. Code review + security
"Automated code review **and** cybersecurity scanning workflows **configured**".
Two categories, and the word *configured* means they want to see the YAML, the
required checks, and the annotations. A green badge is not enough — plant a
vulnerability and show the block.

Failure mode: Dependabot alone. That's dependency hygiene, not code review.

### 8. Observability + alerting
Logging + real-time analytics + monitoring + **automated alerting**. The
differentiator is one trace that crosses every boundary: mobile tap → BFF →
GraphQL resolver → Postgres → CDC → consumer → SSE frame. Add a business metric
(cache hit ratio, CDC lag) and a real alert with a runbook link.

Failure mode: `console.log` plus a Grafana dashboard of CPU. No trace, no alert.

### 9. Deployment + scaling (theory)
Peak-hour auto-scaling, max-load handling, multi-region HA. The panel is
grading whether you can *think* about load. Bring: topology diagram, scaling
policy per workload (RPS vs queue lag vs CDC lag), stateful-data strategy
(replication, failover, RPO/RTO), a cost model, and SLOs.

Winning move: run k6 locally against k3d, screenshot HPA going 2 → 8 pods, and
put the measured p95 on the slide. "Theoretical" does not forbid evidence.

### 10. Legacy integration (theory)
"Safely" is the operative word. They want: facade/strangler, anti-corruption
layer, no distributed transactions, read-path offload via CDC, write-path via
idempotent commands + saga/compensation, and a phased cutover with rollback.
Then the AI angle: an MCP gateway that exposes legacy operations as *policy-
controlled tools* — read-only by default, human approval for writes. That is the
2026 answer and it's why this row exists in an "Agentic AI" hackathon.

Winning move: a Dockerised SOAP/Java "legacy" service that your adapter actually
calls during the demo. Diagrams are cheap; a working adapter is not.

---

## Minimum viable rubric (if you have < 7 days)

Cut in this order, never below the line:

| Cut | Keeps the point? |
|---|---|
| Second MFE remote → one remote + one host | Yes, if they deploy separately |
| Second BFF → one BFF with two route groups | Mostly — say "two client contracts, one deployment" |
| MongoDB → Postgres JSONB | **No** — buys a different NoSQL, or lose the point |
| Redpanda → single-node Kafka in Docker | Yes, identical API |
| SigNoz → Grafana + Prometheus + Loki | Yes, more setup |
| CodeQL → Semgrep only | Yes, plus Trivy + Gitleaks |
| k6 evidence → vendor sizing math | Yes, weaker |
| Legacy simulator → diagram + adapter skeleton | Yes, weaker |
| Agent/MCP layer | Yes — it's bonus, not rubric |

**Never cut:** the CDC demo, the cache-invalidation demo, the blocked PR, the
failing-alert demo. Those four are the video.

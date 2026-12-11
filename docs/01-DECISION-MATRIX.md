# 01 — Decision Matrix

Scoring is deliberately crude so it stays honest:

- **Fit** — how literally it satisfies the rubric sentence. 5 = no argument possible.
- **Speed** — solo build speed for someone learning it as they go. 5 = hours, 2 = days.
- **Risk** — operational risk during a 32-hour event (5 = low risk).
- **Wow** — "new but proven" credibility with a technical panel. 5 = they ask about it.
- **Hours** — realistic pre-build + integration time, not reading time.

Weighted score = `Fit 40% + Speed 25% + Risk 20% + Wow 15%`. A high wow cannot
rescue a low fit — that is the rule that stops this becoming a résumé-driven build.

---

## Summary — the picks

| # | Pick | Fit | Speed | Risk | Wow | Hours |
|---|---|---|---|---|---|---|
| 1 | Expo SDK 57 + Expo Router v7 | 5 | 4 | 4 | 4 | 8 |
| 2 | MF2 on Rspack (web) + Re.Pack 5 (mobile), two BFFs | 5 | 3 | 4 | 5 | 10 |
| 3 | GraphQL (Yoga 5 + Pothos) web / REST + OpenAPI 3.1 mobile | 5 | 3 | 4 | 4 | 5 |
| 4 | Valkey 9 + TanStack Query + CDN + CDC invalidation | 5 | 4 | 4 | 4 | 4 |
| 5 | PostgreSQL 18 + MongoDB 8 | 5 | 4 | 4 | 4 | 5 |
| 6 | Redpanda + Debezium + transactional outbox | 5 | 4 | 4 | 5 | 8 |
| 7 | Semgrep + CodeQL + Trivy + Gitleaks + zizmor + ZAP + AI review | 5 | 4 | 5 | 4 | 4 |
| 8 | OpenTelemetry + SigNoz + Sentry | 5 | 4 | 4 | 4 | 5 |
| 9 | k8s + HPA + KEDA + Karpenter, multi-region, k6 evidence | 5 | 3 | 4 | 5 | 5 |
| 10 | Strangler + Kong + ACL adapter + Debezium + MCP gateway | 5 | 3 | 4 | 5 | 6 |

Total: **60 hours** of build. In a 32-hour event that is impossible — which is
exactly why 8 of the 10 rows are pre-built. See `04-BUILD-PLAN.md`.

---

## 1. Cross-platform front end

| Option | Fit | Speed | Risk | Wow | Hours | Notes |
|---|---|---|---|---|---|---|
| **Expo SDK 57 + Expo Router v7** | 5 | 4 | 4 | 4 | 8 | RN 0.86, React 19.2, Hermes v1, New Architecture only. `web.output: "single"` gives a real React DOM app. |
| React Native CLI (bare) | 4 | 2 | 3 | 3 | 14 | Full native control, no Expo config plugins, much slower to first screen. |
| Flutter 3.4x | 4 | 3 | 4 | 3 | 10 | Excellent native; Flutter web is a canvas/plugin surface — cannot host React MFEs, so it fights row #2. |
| Capacitor + Ionic | 3 | 4 | 4 | 2 | 6 | Web-first wrapper; panel reads it as "website in a shell". |
| Next.js + separate RN app | 2 | 3 | 4 | 2 | 12 | Fails the literal "single codebase" sentence. |
| Tauri v2 mobile | 2 | 2 | 2 | 4 | 12 | Rust/webview, immature mobile story, no rubric credit. |

**Pick: Expo SDK 57.** It is the only option that is simultaneously the most
literal fit and the fastest path, and its web output is genuine React — which is
what makes the MFE row possible. Two decisions to make explicit in the deck:

- **Styling:** Tamagui (compiles to web + native, has a real design-system story)
  vs NativeWind 4 (stable, Tailwind 3; v5 is still RC on Tailwind 4). Pick **NativeWind 4**
  for speed, Tamagui if you want the "design system" slide to look senior.
- **Data/state:** TanStack Query for server cache (doubles as the client tier of
  #4), Zustand for local UI state. Do not add Redux.

**Rejected:** bare RN (time), Flutter (breaks #2), Next.js + RN (breaks #1).

---

## 2. MFE + BFF

### 2a. MFE runtime

| Option | Fit | Speed | Risk | Wow | Hours | Notes |
|---|---|---|---|---|---|---|
| **MF2 on Rspack + Re.Pack 5** | 5 | 3 | 4 | 5 | 10 | Same MF2 runtime contract on web and mobile. `@module-federation/enhanced` is the battle-tested path; Re.Pack 5 sits on Rspack. |
| Vite 8 + `@module-federation/vite` | 5 | 4 | 3 | 5 | 9 | Faster builds (Rolldown), official plugin exists — but the Rolldown-MF path is newer and you do not want to debug it at 01:00. |
| Next.js multi-zone | 3 | 4 | 4 | 2 | 6 | Separate deploys, but no runtime federation and one framework version across zones. Panel may accept, may not. |
| single-spa + import maps | 4 | 3 | 3 | 3 | 8 | Genuinely independent, more manual wiring, no share-scope negotiation. |
| iframe composition | 3 | 5 | 5 | 1 | 3 | Fast and isolated, terrible UX, no shared state. |
| Monorepo packages only | 1 | 5 | 5 | 1 | 2 | This is not an MFE. Do not claim it. |

**Pick: Module Federation 2.0 on Rspack**, with `@module-federation/vite` as the
documented migration path (the runtime is bundler-agnostic, so the decision is
reversible). On mobile, **Re.Pack 5** loads the same remote contract as mini-apps.

The honest architecture sentence for the deck:

> *Web composes remotes at runtime over MF2 on Rspack; iOS/Android compose the
> same remote contract through Re.Pack. Shared packages hold the design system
> and domain logic, so a feature ships once and renders on three targets.*

That sentence is worth more than a demo of two React apps in a monorepo.

### 2b. BFF topology

| Option | Fit | Speed | Risk | Wow | Hours | Notes |
|---|---|---|---|---|---|---|
| **Two BFFs: web + mobile** | 5 | 3 | 4 | 4 | 6 | Correct by the book; different auth, payload shape, offline/push concerns. |
| One BFF, two route groups | 4 | 5 | 5 | 2 | 3 | Defensible, cheaper. Fallback if time collapses. |
| API gateway + shared REST | 2 | 4 | 4 | 1 | 3 | This is not a BFF and panels know it. |
| BFF per MFE | 3 | 2 | 3 | 3 | 8 | Over-fragmented for a solo build; chatty aggregation. |

**Pick: two BFFs**, both **Hono** on Node 26:
`bff-web` (cookie session, GraphQL aggregation, CDN-aware) and
`bff-mobile` (bearer token, REST + OpenAPI, delta sync, push registration).

Hono over NestJS because: Web-standard `Request`/`Response`, ~14 kB, runs the
same on Node/Bun/Workers, and its middleware model is a 20-minute learn. NestJS
is the right answer for a 10-person team with a 2-year horizon; it is the wrong
answer for one person with 32 hours. Say that in the deck — it shows judgement.

---

## 3. BFF API protocol

| Option | Fit | Speed | Risk | Wow | Hours | Notes |
|---|---|---|---|---|---|---|
| **GraphQL web + REST/OpenAPI mobile** | 5 | 3 | 4 | 4 | 5 | Two protocols, two reasons: aggregation vs offline-friendly resources. |
| REST everywhere + OpenAPI 3.1 | 4 | 5 | 5 | 2 | 3 | Fully compliant, zero wow, no aggregation story. |
| GraphQL everywhere | 5 | 3 | 4 | 3 | 4 | Simpler to explain, loses the "protocol fit per client" argument. |
| tRPC | 2 | 5 | 5 | 2 | 2 | Great DX, reads as "not a structured API interface". |
| Apollo Federation / Router | 4 | 2 | 3 | 5 | 10 | Supergraph across domain services — overkill here, high setup cost. |
| Hasura | 3 | 4 | 2 | 3 | 4 | Instant GraphQL, but the BFF becomes a config file. Weak row #2. |

**Pick: GraphQL Yoga 5 + Pothos + DataLoader + persisted queries on web;
REST + OpenAPI 3.1 + Zod on mobile.**

Two details that make this look senior:

- **Persisted queries** — the client sends a hash, not a document. Security +
  bandwidth + cacheability in one move.
- **DataLoader** — proves you understand N+1 and batching; it is also the
  bridge to the cache row (#4) and the read-model row (#5).

Generate the mobile client with `openapi-typescript` and the GraphQL types with
`graphql-codegen`. Never hand-write a client type.

---

## 4. Caching

| Option | Fit | Speed | Risk | Wow | Hours | Notes |
|---|---|---|---|---|---|---|
| **Valkey 9 + TanStack Query + CDN + CDC invalidation** | 5 | 4 | 4 | 4 | 4 | Three tiers, one invalidation source of truth, measurable. |
| Redis 8 | 5 | 4 | 4 | 3 | 4 | Pick if you need JSON/Search/vector modules; AGPL/RSAL licensing noise. |
| Cloudflare KV / Cache API | 3 | 4 | 3 | 3 | 3 | Edge-only; no application-level patterns to show. |
| Couchbase built-in cache | 3 | 2 | 2 | 3 | 5 | Free tier if you also pick Couchbase for #5 — but two bets on one risky product. |
| In-process LRU | 1 | 5 | 5 | 1 | 1 | Not a layer. |
| DynamoDB DAX | 2 | 2 | 3 | 3 | 5 | AWS lock-in, local emulation pain. |

**Pick: Valkey 9.** BSD-licensed Redis fork, 9.x is current, drop-in protocol,
lower memory per key than Redis 8 at small values, and no licensing conversation
in a Q&A. The architecture is what scores:

```
Client (TanStack Query, staleTime + optimistic)
  → CDN (public GET, s-maxage, stale-while-revalidate)
    → BFF (ETag / conditional, per-request memoisation)
      → Valkey (cache-aside, jittered TTL, single-flight lock, tag invalidation)
        → Postgres / Mongo
```

Invalidation: a CDC consumer publishes `cache.invalidate{tags:[...]}` → BFF
subscribers evict by tag. That single decision earns credit on **both** #4 and #6.

Also ship `/api/_diag/cache` returning hit ratio, evictions, p50/p95 by key
prefix. The panel needs a number, not a claim.

---

## 5. Polyglot persistence

| Option | Fit | Speed | Risk | Wow | Hours | Notes |
|---|---|---|---|---|---|---|
| **PostgreSQL 18 + MongoDB 8** | 5 | 4 | 4 | 4 | 5 | Both have native change streams → two CDC sources for #6. |
| PostgreSQL + Couchbase | 5 | 2 | 2 | 5 | 9 | Rubric names Couchbase; built-in cache + Eventing + mobile sync. Heavy ops, real learning curve, licensing questions. |
| PostgreSQL + DynamoDB | 4 | 2 | 3 | 4 | 7 | Credible, but local emulation and IAM slow the demo down. |
| PostgreSQL + ScyllaDB/Cassandra | 3 | 2 | 2 | 4 | 8 | Wrong access pattern for a hackathon domain; ops cost. |
| PostgreSQL + JSONB only | 1 | 5 | 5 | 1 | 1 | Not polyglot. Loses the point. |
| PostgreSQL + SurrealDB | 3 | 2 | 2 | 5 | 8 | Genuinely interesting, genuinely likely to eat an evening. |

**Pick: Postgres 18 + MongoDB 8.** The split, stated as a rule:

- **Postgres** owns invariants: identity, money, state machines, the outbox.
  Anything where a partial write is a bug.
- **Mongo** owns shape-shifting documents: activity feeds, external payloads,
  agent conversation transcripts, per-tenant config. Anything where the schema
  is the product's problem, not the database's.

Consistency between them: **outbox + idempotent projector**, never dual-write.
Postgres commits the row and the event in one transaction; a consumer projects
into Mongo; the projector is keyed by `event_id` so replays are free.

Tooling: **Drizzle** for Postgres (typed SQL, real migrations, no ORM magic),
**native MongoDB driver** with Zod-validated collections.

---

## 6. Event streaming & CDC

| Option | Fit | Speed | Risk | Wow | Hours | Notes |
|---|---|---|---|---|---|---|
| **Redpanda + Debezium + outbox** | 5 | 4 | 4 | 5 | 8 | Kafka wire protocol, single binary, no JVM/ZooKeeper, built-in schema registry + HTTP proxy. |
| Kafka 4.4 (KRaft) + Debezium | 5 | 3 | 3 | 3 | 9 | The "boring" answer; heavier containers, slower cold start, more RAM. |
| NATS JetStream | 3 | 5 | 5 | 4 | 5 | Fast and elegant; CDC connectors are thinner and the panel may not read it as "distributed event streaming". |
| RabbitMQ | 3 | 5 | 5 | 2 | 4 | Queues, not a replayable log. Weak fit for "event streaming". |
| Google Pub/Sub | 4 | 2 | 3 | 3 | 6 | Cloud-only; venue-network risk on demo day. |
| Postgres LISTEN/NOTIFY | 2 | 5 | 5 | 1 | 2 | No broker, no replay, no consumers. |
| ElectricSQL | 3 | 4 | 2 | 5 | 6 | Excellent read-path sync, not a general event platform. |

**Pick: Redpanda + Debezium.** Redpanda is the cleanest expression of "new but
proven": it speaks the Kafka 4.x protocol, ships one binary, and removes the JVM
from your laptop. Debezium's Postgres connector reads `pgoutput` logical
replication — that is CDC in the literal sense the rubric means.

The pipeline, and the 10-point demo:

```
BFF write ──► Postgres (row + outbox row, one tx)
                   │
                   ├─ logical replication (pgoutput)
                   ▼
              Debezium ──► Redpanda topic: domain.events.v1
                                │
              ┌─────────────────┼──────────────────┬─────────────────┐
              ▼                 ▼                  ▼                 ▼
        cache-invalidator  mongo-projector   sse-fanout        audit/analytics
              │                 │                  │
              ▼                 ▼                  ▼
          Valkey evict      feed documents     browser updates < 500 ms
```

On screen: `psql -c "update orders set status='shipped' where id=…"` → the open
browser updates with no refresh, and the trace shows `postgres → debezium →
redpanda → sse`. That single take is the strongest 30 seconds in the video.

Credibility extras, all cheap: schema registry with Avro/Protobuf, idempotency
key on consumers, DLQ topic + a `/admin/dlq` replay endpoint, AsyncAPI 3
document checked into the repo.

---

## 7. Code review & security scanning

| Option | Fit | Speed | Risk | Wow | Hours | Notes |
|---|---|---|---|---|---|---|
| **Semgrep + CodeQL + Trivy + Gitleaks + zizmor + ZAP + AI review** | 5 | 4 | 5 | 4 | 4 | Every category covered, every finding annotated, merge blocked. |
| Snyk + SonarCloud | 4 | 5 | 4 | 2 | 3 | Commercial dashboards, free-tier limits, less visible configuration. |
| Semgrep only | 3 | 5 | 5 | 2 | 1 | SAST only; misses containers, secrets, IaC. |
| Trivy + Gitleaks + Dependabot | 3 | 5 | 5 | 2 | 2 | No real code review. |
| CodeQL + Dependabot | 3 | 4 | 5 | 2 | 2 | GitHub-native, no container/IaC story. |

**Pick: the full set.** It is four hours and it is the cheapest 10 points on the
board. Concrete workflows:

| Check | Tool | Catches | Gate |
|---|---|---|---|
| SAST (fast) | Semgrep `p/typescript`, `p/react`, `p/owasp-top-ten`, + 3 custom rules | injection, unsafe deserialisation, SSRF | error → block |
| SAST (deep) | CodeQL `security-extended` | dataflow across files | high/critical → block |
| SCA + image | Trivy fs + image + config | CVEs, misconfig, SBOM (CycloneDX) | critical → block |
| Secrets | Gitleaks (PR diff + full history) | keys, tokens | any → block |
| Workflow audit | zizmor | Actions injection, unpinned actions | high → block |
| DAST | OWASP ZAP baseline against preview URL | headers, cookies, error leakage | medium → warn |
| AI review | opencode / Claude PR action with a rules file | logic bugs, missing tests, N+1 | comment |
| Hygiene | Dependabot + Renovate, `npm audit signatures` | stale/vulnerable deps | high → block |

Then: branch protection with **required status checks**, signed commits, CODEOWNERS,
secret scanning + push protection, and an `ARCHITECTURE.md` rule file the AI
reviewer reads (module boundaries, banned imports).

**Demo:** open one PR that adds `const API_KEY = "sk-live-…"` and a string-concat
SQL query. Four checks go red, annotations point at the lines, merge is disabled.
Thirty seconds, unambiguous.

---

## 8. Observability & alerting

| Option | Fit | Speed | Risk | Wow | Hours | Notes |
|---|---|---|---|---|---|---|
| **OTel + SigNoz + Sentry** | 5 | 4 | 4 | 4 | 5 | One pane for traces/logs/metrics, OTel-native, ClickHouse storage, fast to stand up. |
| OTel + Grafana LGTM (Alloy/Prometheus/Loki/Tempo) | 5 | 3 | 4 | 3 | 7 | The enterprise-standard answer; more containers, more config, more credible to some panels. |
| Datadog | 4 | 4 | 4 | 2 | 3 | Costs money, no self-host story, less impressive for a build-from-scratch brief. |
| Elastic / Kibana | 3 | 2 | 3 | 2 | 8 | Heavy, licence complexity. |
| Prometheus + Grafana only | 3 | 4 | 5 | 1 | 3 | No traces, no correlated logs. Loses the "real-time analytics" half. |

**Pick: OTel → SigNoz**, with **Sentry** for browser/mobile RUM.

- **Instrumentation:** `@opentelemetry/auto-instrumentations-node` for HTTP,
  GraphQL, pg, mongodb, kafkajs; manual spans at the domain boundary; W3C
  `traceparent` propagated through Redpanda message headers so the async hop
  joins the same trace. That last detail is the one that makes the waterfall
  look like a senior built it.
- **Logs:** pino → OTel log bridge, with `trace_id` on every line.
- **Metrics:** RED per BFF operation, plus business metrics — cache hit ratio,
  CDC lag (ms), consumer lag (messages), SSE connections, agent token spend.
- **Alerts:** error-rate > 2% for 2 min; p95 > 800 ms for 5 min; consumer lag >
  1000; CDC lag > 5 s; cache hit ratio < 70%. Each routes to a webhook
  (Slack/Telegram) with a runbook URL.
- **LLM tracing (bonus):** Langfuse self-hosted, OTel GenAI semantic conventions.

**Demo:** `docker stop projector` → within 60 s the "consumer lag" alert fires
with the runbook link, and the trace shows the stalled span. Then restart and
show recovery. Alerts that only fire on CPU are not alerting, they're a thermostat.

---

## 9. Deployment & scaling (theory only)

| Option | Fit | Speed | Risk | Wow | Hours | Notes |
|---|---|---|---|---|---|---|
| **k8s + HPA + KEDA + Karpenter, multi-region, k6 evidence** | 5 | 3 | 4 | 5 | 5 | The only option where the diagram and the measured numbers agree. |
| ECS Fargate + ALB + Aurora Global | 4 | 4 | 4 | 3 | 4 | Very defensible, less "peak-hour auto-scaling" nuance (no KEDA). |
| Fly.io multi-region | 3 | 5 | 3 | 4 | 3 | Great DX, weak enterprise HA narrative. |
| Vercel + serverless | 2 | 5 | 4 | 2 | 2 | No stateful/Kafka story; cold starts complicate p95 claims. |
| Single VM + PM2 | 1 | 5 | 5 | 1 | 1 | Fails the row. |

**Pick: k8s + HPA + KEDA + Karpenter**, documented as theory but **evidenced by a
local k3d run**. See `07-SCALING.md` for the full content, including the numbers
table you should fill in.

The differentiator: "theoretical" rows are usually hand-waved. Yours will have a
k6 output, an HPA event log (`Scaled up replica set api-… 2 → 8`), and a cost
table that reconciles with the load. That converts a 7/10 slide into a 10/10.

---

## 10. Legacy integration (theory only)

| Option | Fit | Speed | Risk | Wow | Hours | Notes |
|---|---|---|---|---|---|---|
| **Strangler + Kong + ACL adapter + Debezium + MCP gateway** | 5 | 3 | 4 | 5 | 6 | Covers safe reads, safe writes, AI access, and a migration path. |
| MuleSoft / ESB | 3 | 1 | 2 | 2 | 8 | Licensing, no demo, reads as "bought a product". |
| Kafka Connect only | 3 | 4 | 4 | 3 | 3 | Handles data, not commands, not AI access. |
| GraphQL facade only | 3 | 4 | 4 | 3 | 3 | Good read story, silent on writes and cutover. |
| RPA / screen scraping | 2 | 3 | 2 | 3 | 5 | Fragile, and a panel will ask what happens when the UI changes. |

**Pick: the full pattern set**, with a Dockerised Java/SOAP simulator. See
`06-LEGACY-INTEGRATION.md`.

---

## Cross-cutting decisions

| Concern | Pick | Rejected | Reason |
|---|---|---|---|
| Monorepo | pnpm 12 + Turborepo 2 + `dependency-cruiser` | Nx | Turborepo's remote-cache-free setup is 30 min; dependency-cruiser gives you enforceable boundaries (a real #2/#7 artifact). Nx is better at 10+ packages, slower to onboard solo. |
| Language | TypeScript strict everywhere, Zod at every boundary | Go for services | One language = one context switch. Go buys throughput you don't need at demo scale. |
| Contracts | OpenAPI 3.1 + GraphQL SDL + AsyncAPI 3 + Zod | Hand-written clients | Four contract artifacts is a slide the panel will remember. |
| Auth | Better Auth (web cookie + mobile bearer, passkeys, 2FA) | Keycloak | Better Auth is TS-native and 1 hour; Keycloak is a 4-hour detour. Mention Keycloak/OIDC as the enterprise path in #10. |
| Feature flags | Unleash (self-host) or Flagsmith | LaunchDarkly | Needed for the legacy cutover story (#10); self-host keeps the demo offline. |
| Testing | Vitest + Playwright + Testcontainers + Pact + k6 | Jest/Cypress | Testcontainers proves the CDC path in CI; Pact is your MFE contract test. |
| Deploy (demo) | Docker Compose + Cloudflare Tunnel | Vercel/Render | Venue wifi is the biggest unquantified risk. Compose runs offline; the tunnel gives a public URL when there is network. |
| Deploy (scaling slide) | k3d locally + documented EKS/GKE topology | Real cloud | Real cloud costs money and fails on stage. Local k3d produces the HPA screenshot for free. |
| Mobile builds | EAS Build (dev client) + EAS Update | Local Xcode/Gradle | You cannot afford a signing-certificate afternoon. |
| AI layer | MCP server over domain APIs + Vercel AI SDK 6 + Langfuse | LangChain agents | MCP is the 2026 interop story and directly supports #10's "legacy as tools". |

---

## What NOT to build

- **A design system from scratch.** Use shadcn/ui on web, NativeWind on mobile,
  share tokens. The panel wants architecture, not 40 button variants.
- **Your own auth.** Better Auth or nothing.
- **Service mesh.** Istio/Linkerd earns nothing here and eats a day.
- **Kubernetes for the demo.** Compose for the demo, k3d only for evidence.
- **A custom event bus.** Redpanda exists.
- **Multi-tenant RBAC.** Unless the brief demands it, mention it on the scaling
  slide as a future concern. It is a beautiful time sink.
- **A second AI feature.** One agent with real tools and real traces beats five
  chat boxes.

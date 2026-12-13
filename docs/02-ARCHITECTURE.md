# 02 — Architecture

> **Historical design pack (pre-build).** It describes the generic scaffold, not the shipped
> Heimdall build (it still says Expo and two MFEs). The authoritative design + as-built is
> [`ARCHITECTURE.md`](../ARCHITECTURE.md); current state is [`PROGRESS.md`](../PROGRESS.md).

Domain-agnostic on purpose: replace `Order` / `Customer` with whatever the brief
hands you, and nothing else in this document changes.

---

## 1. System context

```mermaid
flowchart LR
    subgraph Clients["Clients — one codebase, three targets"]
        WEB["Web shell<br/>React 19 + Rspack<br/>MF2 host"]
        MFE1["MFE: Dashboard<br/>remoteEntry.js"]
        MFE2["MFE: Operations<br/>remoteEntry.js"]
        MOB["Expo app<br/>iOS · Android"]
        WEB --> MFE1
        WEB --> MFE2
    end

    subgraph Edge["Edge"]
        CDN["Cloudflare<br/>CDN · WAF · TLS"]
        TUN["Cloudflare Tunnel<br/>no inbound ports"]
    end

    subgraph BFF["BFF tier — Hono on Node 26"]
        BW["bff-web<br/>cookie session · GraphQL<br/>persisted queries · ETag"]
        BM["bff-mobile<br/>bearer · REST/OpenAPI<br/>delta sync · push"]
    end

    subgraph Domain["Domain services"]
        API["core-api<br/>commands · invariants"]
        PROJ["projector<br/>read models"]
        AGENT["agent-service<br/>MCP tools · streaming"]
    end

    subgraph Data["Polyglot persistence"]
        PG[("PostgreSQL 18<br/>system of record<br/>+ outbox")]
        MG[("MongoDB 8<br/>documents · feeds<br/>transcripts")]
        VK[("Valkey 9<br/>cache")]
    end

    subgraph Stream["Event spine"]
        DBZ["Debezium<br/>pgoutput"]
        RP["Redpanda<br/>domain.events.v1<br/>+ schema registry"]
        SSE["sse-fanout"]
    end

    subgraph Ops["Platform"]
        OTEL["OTel Collector"]
        SIG["SigNoz<br/>traces · logs · metrics"]
        GH["GitHub Actions<br/>Semgrep · CodeQL · Trivy<br/>Gitleaks · zizmor · ZAP"]
    end

    WEB --> CDN --> BW
    MOB --> CDN --> BM
    BW --> API
    BM --> API
    BW --> AGENT
    BW --> VK
    BM --> VK
    API --> PG
    API --> MG
    PG --> DBZ --> RP
    MG -.->|change streams| PROJ
    RP --> PROJ
    RP --> SSE
    SSE -->|SSE| BW
    RP -->|invalidate tags| VK
    PROJ --> MG
    BW --> OTEL
    BM --> OTEL
    API --> OTEL
    PROJ --> OTEL
    AGENT --> OTEL
    OTEL --> SIG
    TUN --> API
```

---

## 2. The two decisions that define this build

### 2a. Why two shells instead of one Expo app

Expo Router's web target is real React, but its bundler is Metro. Module
Federation needs a browser bundler with share-scope negotiation, so a *literal*
one-app build cannot host runtime-composed MFEs.

The resolution — and the thing to say out loud in the deck:

> One product, two thin shells, one shared core. `packages/ui` is built on React
> Native primitives and rendered through `react-native-web` on the browser, so
> the same component file produces the web shell and the native screens.
> `packages/domain` holds types, validation and API clients. The shells are
> ~200 lines each; everything that matters is shared.

That is a stronger answer than pretending Metro can federate. It also means the
web shell can be an SPA behind a CDN (great caching story for #4) while the
native app gets OTA updates.

### 2b. Why the event spine is the centre of the architecture

Cache invalidation, Mongo projection, realtime UI, audit trail, agent triggers
and observability all consume the same topic. Build it once, satisfy four rubric
rows, and get a trace that crosses every hop.

---

## 3. Request flow — read path (cache story)

```mermaid
sequenceDiagram
    autonumber
    participant C as Web / Mobile
    participant CDN as Cloudflare
    participant B as bff-web
    participant V as Valkey
    participant P as Postgres
    participant M as Mongo

    C->>CDN: GET /api/feed (If-None-Match: "v42")
    CDN-->>C: HIT (s-maxage=30, SWR=120)  [~15 ms]
    Note over CDN,C: Miss path:
    CDN->>B: GET /graphql (persisted query hash)
    B->>V: MGET feed:tenant:7, feed:tenant:7:meta
    alt cache hit
        V-->>B: payload + etag
        B-->>CDN: 200 / 304 + Cache-Control
    else cache miss (single-flight)
        B->>V: SET lock:feed:7 NX PX 2000
        B->>P: SELECT … (join)
        B->>M: find({tenant:7}).limit(50)
        B->>V: SETEX feed:7 60 (jitter ±10%) + tag index
        B-->>CDN: 200 + ETag
    end
```

Evidence to surface in the video: `x-cache: HIT|MISS`, `x-cache-key`,
`server-timing`, and the `/api/_diag/cache` counters.

---

## 4. Request flow — write path + CDC (the money shot)

```mermaid
sequenceDiagram
    autonumber
    participant U as Browser
    participant B as bff-web
    participant A as core-api
    participant P as Postgres
    participant D as Debezium
    participant R as Redpanda
    participant S as sse-fanout
    participant M as mongo-projector
    participant V as cache-invalidator

    U->>B: mutation shipOrder(id) [idempotency-key]
    B->>A: gRPC/HTTP command
    A->>P: BEGIN; UPDATE orders SET status='shipped'; INSERT outbox; COMMIT
    P-->>A: ok
    A-->>B: 202 + resource
    B-->>U: optimistic UI

    P->>D: logical replication (pgoutput)
    D->>R: produce domain.events.v1 {type, id, payload, traceparent}
    par fan-out
        R->>V: invalidate tags [order:123, feed:7]
        R->>M: upsert read model (idempotent on event_id)
        R->>S: push
        S-->>U: event: order.updated  [< 500 ms end-to-end]
    end
    Note over R,S: traceparent header joins the async hop<br/>to the original HTTP trace
```

Two details that make this defensible:

1. **Outbox in the same transaction** — no dual-write, no lost events.
2. **`traceparent` in the Kafka headers** — the panel sees one waterfall from
   `POST /graphql` through the broker to the SSE frame.

---

## 5. MFE composition

```mermaid
flowchart TB
    subgraph Shell["apps/web-shell (host)"]
        RT["Router + layout"]
        SH["share scope<br/>react 19.2 · react-dom ·<br/>@tanstack/react-query · zod"]
        REG["remote manifest<br/>runtime registry"]
        EB["error boundary +<br/>skeleton fallback"]
        RT --> REG
        REG --> EB
    end

    subgraph R1["apps/mfe-dashboard (remote)"]
        D1["exposes ./App"]
        D2["own deps, own deploy"]
    end

    subgraph R2["apps/mfe-operations (remote)"]
        O1["exposes ./App"]
        O2["own deps, own deploy"]
    end

    subgraph Mobile["apps/mobile (Expo)"]
        MP["mini-app registry<br/>Re.Pack 5"]
    end

    SH --> D1
    SH --> O1
    D1 -.->|same contract| MP
    O1 -.->|same contract| MP
```

Rules that earn the point:

- Each remote has its **own CI job and its own deploy target** (`mfe-dashboard.app…`,
  `mfe-operations.app…`). Two release badges in the deck.
- Shared singletons are declared explicitly, not implicitly. Version mismatch →
  the shell refuses to mount and shows the fallback (visible in the demo).
- **Pact contract tests** between shell and each remote run in CI.
- Remotes are fetched from a **runtime manifest**, not a hard-coded URL, so the
  demo can point at a preview deployment.

---

## 6. Repo layout

```
agentic-hack/
├── apps/
│   ├── web-shell/            # Rspack + MF2 host (React 19)
│   ├── mfe-dashboard/        # MF2 remote, own deploy
│   ├── mfe-operations/       # MF2 remote, own deploy
│   ├── mobile/               # Expo SDK 57, Re.Pack 5 mini-app host
│   ├── bff-web/              # Hono + GraphQL Yoga + Pothos + DataLoader
│   ├── bff-mobile/           # Hono + REST + OpenAPI 3.1
│   ├── core-api/             # commands, invariants, outbox writer
│   ├── projector/            # Kafka consumer → Mongo read models
│   ├── sse-fanout/           # Kafka → SSE / WebSocket
│   ├── agent-service/        # MCP server + streaming agent
│   └── legacy-adapter/       # SOAP/XML ⇄ JSON anti-corruption layer
├── packages/
│   ├── ui/                   # RN primitives + react-native-web
│   ├── domain/               # types, Zod schemas, state machines
│   ├── contracts/            # OpenAPI, GraphQL SDL, AsyncAPI, generated clients
│   ├── cache/                # Valkey client, single-flight, tag invalidation
│   ├── events/               # envelope, producer, consumer, idempotency
│   ├── observability/        # OTel init, pino bridge, trace helpers
│   └── config/               # eslint, tsconfig, tailwind/nativewind presets
├── infra/
│   ├── compose/              # docker-compose.yml + profiles
│   ├── k8s/                  # manifests for the scaling evidence run
│   ├── k6/                   # load scripts
│   └── debezium/             # connector JSON
├── .github/workflows/        # ci, security, mfe-deploy, mobile-eas
├── docs/                     # this pack + ADRs
└── deck/                     # slides + diagrams
```

---

## 7. The ten ADRs you should write (one paragraph each)

The panel will ask "why". An `docs/adr/` folder with ten short records is a
disproportionate win — it is the cheapest evidence of architectural thinking.

1. ADR-001 Two shells over one Expo app (MFE vs single bundler).
2. ADR-002 MF2 on Rspack over Vite (risk tolerance during a timed event).
3. ADR-003 Two BFFs over one gateway.
4. ADR-004 GraphQL for web, REST for mobile.
5. ADR-005 Valkey over Redis (licensing + memory).
6. ADR-006 Mongo for documents, Postgres for invariants.
7. ADR-007 Redpanda over Kafka (JVM-free, single binary, Kafka API).
8. ADR-008 Transactional outbox over dual-write.
9. ADR-009 SigNoz over LGTM (one pane, OTel-native, time-to-first-trace).
10. ADR-010 Strangler Fig with an MCP gateway for legacy AI access.

Each: context → options → decision → consequences. Three sentences per section.

---

## 8. Ports and local topology

| Service | Port | Notes |
|---|---|---|
| web-shell | 3000 | Rspack dev server |
| mfe-dashboard | 3001 | remote entry |
| mfe-operations | 3002 | remote entry |
| bff-web | 4000 | `/graphql`, `/api/*` |
| bff-mobile | 4001 | `/v1/*`, `/openapi.json` |
| core-api | 5000 | internal only |
| projector | — | consumer |
| sse-fanout | 5001 | `/events` |
| agent-service | 5002 | `/agent/stream` |
| Postgres | 5432 | `wal_level=logical` |
| Mongo | 27017 | replica set (change streams need it) |
| Valkey | 6379 | |
| Redpanda | 9092 / 8081 / 8082 | Kafka / schema registry / HTTP proxy |
| Debezium Connect | 8083 | |
| OTel Collector | 4317/4318 | OTLP |
| SigNoz UI | 3301 | |
| Legacy SOAP sim | 8090 | #10 demo |
| Kong | 8000/8001 | #10 facade |

One `make up` brings up everything except the web/mobile dev servers. One
`make demo-seed` inserts the fixture data. **Rehearse `make up` from a cold
machine at least twice** — the first run pulls ~4 GB of images.

---

## 9. Non-functional targets (put these on a slide)

| Property | Target | How it is proven |
|---|---|---|
| p95 read (cached) | < 40 ms | k6 + server-timing |
| p95 read (cold) | < 250 ms | k6 |
| Write → UI visible | < 500 ms | screen recording + trace IDs |
| Cache hit ratio (steady) | > 85% | `/api/_diag/cache` |
| CDC lag | < 2 s p95 | Redpanda consumer group lag |
| Availability (design) | 99.95% | SLO slide, error budget math |
| RPO / RTO (design) | 0 / < 5 min | Aurora Global / Atlas multi-region |
| Security gate | 0 critical, 0 high at submit | CI badge + report artifact |

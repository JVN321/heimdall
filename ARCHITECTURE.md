# Heimdall — Brief #06 Architecture

**Resort Loyalty Rewards, Show Booking & Play-Limit App** · *Agentic AI & Skills HACKATHON*

**Target:** Solo build in **< 24 hours**, aligned 1:1 to [PROBLEM_STATEMENT.md](./PROBLEM_STATEMENT.md) and all 10 rubric rows in [Agentic AI & Skills HACKATHON — Participant Handbook (1).pdf](./Agentic%20AI%20%26%20Skills%20HACKATHON%20%E2%80%94%20Participant%20Handbook%20%281%29.pdf).

> **Design Philosophy:** Build the full 100-point architecture cleanly without over-splitting operational complexity—share domain logic in `packages/core`, share UI/MFEs via Web-first **React 19 + Rspack MF2 + Capacitor**, and keep every claim observable in a live demo.

---

## 1. High-Level System Architecture

```mermaid
flowchart LR
    subgraph Clients["Clients (Web-First + Capacitor Mobile)"]
        direction TB
        Web["Web / PWA (:3000 web-shell) - WebAuthn + Camera QR"]
        Mob["Capacitor Android App - Biometric + QR Plugins"]
        M1["mfe-loyalty (:3001 remoteEntry.js)"]
        M2["mfe-shows (:3002 remoteEntry.js)"]
        M3["mfe-limits (:3003 remoteEntry.js)"]
        Web --> M1
        Web --> M2
        Web --> M3
        Mob --> M1
        Mob --> M2
        Mob --> M3
    end

    subgraph BFFs["Client-Tailored BFFs (Hono on Node 26)"]
        direction TB
        BW["apps/bff-web (:4001) - GraphQL (Yoga + Pothos + DataLoader) - cookie for web, bearer for native - CORS"]
        BM["apps/bff-mobile (:4002) - REST + OpenAPI 3.1 + Scalar /docs, Delta Sync + Staff QR"]
    end

    subgraph Core["Shared Backend Core (packages/core)"]
        direction TB
        Svc["Domain Services + Outbox Writer + Atomic Idempotency"]
        ACL["legacy-adapter (JSON <-> SOAP/XML + Circuit Breaker)"]
    end

    subgraph Data["Polyglot Data & Cache"]
        direction TB
        VK[("Valkey 9 Cache (Tag-Evicted)")]
        PG[("PostgreSQL 18 (ACID + Outbox, wal_level=logical)")]
        MG[("MongoDB 8 rs0 (Preferences + Event Logs)")]
    end

    subgraph Spine["Event Spine & Workers (apps/workers)"]
        direction TB
        DBZ["Debezium Connect (pgoutput + EventRouter)"]
        RP["Redpanda + Console (:8080) - domain.*.v1 + DLQ"]
        W_VK["valkey-invalidator"]
        W_MG["mongo-projector (processed_events dedupe)"]
        W_SSE["sse-fanout"]
        W_LEG["legacy-settler (Async Retries + DLQ)"]
    end

    subgraph Ops["Observability & Legacy Simulator"]
        direction TB
        LGTM["grafana/otel-lgtm (Tempo + Loki + Prometheus + Alerts)"]
        SOAP["apps/legacy-soap (:8090 Java 21 JAX-WS Cage Mainframe)"]
    end

    Web -- "GraphQL + session cookie" --> BW
    Mob -- "GraphQL + bearer / REST" --> BW
    Mob -. "REST /api/v1" .-> BM
    BW --> Svc
    BM --> Svc

    Svc --> VK
    Svc --> PG
    Svc --> MG
    Svc --> ACL --> SOAP

    PG --> DBZ --> RP
    RP --> W_VK --> VK
    RP --> W_MG --> MG
    RP --> W_SSE --> BW
    RP --> W_LEG --> ACL

    BW -. "OTLP" .-> LGTM
    BM -. "OTLP" .-> LGTM
    W_VK -. "OTLP" .-> LGTM
    W_MG -. "OTLP" .-> LGTM
    W_SSE -. "OTLP" .-> LGTM
```

> **Simplified editable diagram:** [`docs/diagrams/heimdall-architecture.excalidraw`](./docs/diagrams/heimdall-architecture.excalidraw)
> (rendered preview: [`heimdall-architecture.svg`](./docs/diagrams/heimdall-architecture.svg)).
> Regenerate with `node scripts/gen-architecture-diagram.mjs`.

---

## 2. Functional Scope & Actor Workflows

Includes guest self-service, venue staff check-in, admin IAM/compliance governance (account creation, KYC/mainframe linking, soft-delete guard against play-limit evasion), and automated CDC/legacy triggers.

```mermaid
flowchart LR
    Platform["Resort Loyalty, Shows & Play-Limit Platform"]

    Platform --> Guest
    Platform --> Staff
    Platform --> Admin
    Platform --> System

    subgraph Guest["1. Guest / Member (Web MFEs + Capacitor Mobile)"]
        direction TB
        G_IAM["Account & Identity"]
        G_IAM --> G_Signup["Self-Register Account (Email + Age 21+ Attestation)"]
        G_IAM --> G_Login["Sign In (Session / Bearer / Fingerprint Passkey)"]
        G_IAM --> G_Passkey["Enroll or Revoke Biometric Passkeys"]
        G_IAM --> G_Profile["Edit Profile & Preferences (Dietary, Seating -> Mongo)"]
        G_IAM --> G_DelReq["Request Account Closure / Deletion"]

        G_Loyalty["Loyalty Wallet MFE"]
        G_Loyalty --> G_Bal["View Tier & Live Points (Valkey Cache)"]
        G_Loyalty --> G_Ledger["View Points & Comp Ledger"]
        G_Loyalty --> G_Redeem["Redeem Points (Tickets, Spa, Dining) - Biometric Confirm"]

        G_Shows["Shows & Dining MFE"]
        G_Shows --> G_Browse["Browse Shows, Tables & Cabanas (Live Seats)"]
        G_Shows --> G_Book["Book Slot (Points or Wallet) -> Issue QR Pass"]
        G_Shows --> G_EarnPrev["See Earn Preview + Property Boost Badge (Web & Mobile)"]
        G_Shows --> G_QRView["View Offline Digital QR Pass"]
        G_Shows --> G_Cancel["Cancel Reservation -> Refund Points/Seat"]

        G_Limits["Play Limits MFE"]
        G_Limits --> G_SetCap["Set Daily Spend Cap & Session Time Reminder"]
        G_Limits --> G_Track["View Live Spend Meter & Session Timer"]
        G_Limits --> G_TopUp["Top Up Gaming Wallet"]
        G_Limits --> G_SelfLock["Instant Self-Lock / Cooling-Off"]

        G_Feed["Live Notifications & Activity Feed (SSE)"]
        G_AI["AI Concierge (Read-Only MCP)"]
    end

    subgraph Staff["2. Venue Staff & Front Desk (Staff Mode)"]
        direction TB
        S_Enroll["Front-Desk Guest Onboarding & ID/KYC Check"]
        S_Scan["Scan Guest QR Pass (Camera Scanner)"]
        S_CheckIn["Validate & Check-In Guest (Show / Cabana / Table)"]
        S_Prefs["View Guest Tier & Dietary Notes"]
        S_Scan --> S_CheckIn --> S_Prefs
    end

    subgraph Admin["3. Resort Admin, IAM & Compliance Ops"]
        direction TB
        A_IAM["Account & RBAC Governance"]
        A_IAM --> A_CreateStaff["Create / Disable Staff & Admin Accounts (RBAC)"]
        A_IAM --> A_VerifyKYC["Approve KYC & Link Legacy Cage Player Card ID"]
        A_IAM --> A_Suspend["Suspend / Freeze / Ban Guest Account"]
        A_IAM --> A_DeleteAcct["Execute Soft-Delete & PII Anonymization (Post Cool-Off)"]

        A_Catalog["Catalog & Loyalty Governance"]
        A_Catalog --> A_ManageShows["Create / Update Shows, Tables, Cabanas & Capacity"]
        A_Catalog --> A_ManagePerks["Configure Reward Perks & Point Pricing"]
        A_Catalog --> A_CompAdj["Manual VIP Point Adjustment / Dispute Refund"]

        A_Portfolio["Multi-Property Portfolio Governance"]
        A_Portfolio --> A_SwitchProp["Switch Scope (Whole Group / Single Casino) - RBAC"]
        A_Portfolio --> A_EarnRules["Configure Earn Rates per Property & Category"]
        A_Portfolio --> A_Boost["Configure Low-Occupancy Boost Bands + Spend Thresholds"]
        A_Portfolio --> A_Occupancy["Set / Override Occupancy Signal (or PMS Feed)"]

        A_Comp["Responsible Gaming Compliance"]
        A_Comp --> A_ViewFlagged["Review Limit-Hit & Flagged Wallets"]
        A_Comp --> A_ForceLock["Force-Lock Member Wallet (Compliance Override)"]
        A_Comp --> A_ApproveInc["Approve / Reject Limit Increase After Cool-Off"]

        A_Ops["Platform Ops & Recovery"]
        A_Ops --> A_Monitor["Inspect Grafana Traces, Valkey Hit Ratio & CDC Lag"]
        A_Ops --> A_DLQ["Inspect & Replay Dead-Letter Queue Events"]
    end

    subgraph System["4. Automated Auth, Event Spine & Legacy Mainframe"]
        direction TB
        Sys_Auth["Auth RBAC, Passkeys & Deletion Guard"]
        Sys_CDC["Postgres Outbox -> Debezium -> Redpanda"]
        Sys_Evict["Evict Valkey Cache (Auth State, Balances, Seats, Limits)"]
        Sys_Mongo["Project Immutable Audit & Event Logs -> MongoDB"]
        Sys_SSE["Push Real-Time SSE Lock / Account / Reward Frames"]
        Sys_Alert["Grafana Alert: Limit-Enforcer Down or CDC Lag > SLA"]
        Sys_Legacy["Legacy Java/SOAP Cage Mainframe (ACL Adapter)"]

        Sys_CDC --> Sys_Evict
        Sys_CDC --> Sys_Mongo
        Sys_CDC --> Sys_SSE
        Sys_CDC -. "Failure / Lag" .-> Sys_Alert
    end

    G_Signup --> Sys_Auth
    S_Enroll --> Sys_Auth
    A_CreateStaff --> Sys_Auth
    G_DelReq --> Sys_Auth
    Sys_Auth -- "Blocks Delete if Active Self-Lock or Non-Zero Balance" --> G_DelReq
    A_DeleteAcct --> Sys_CDC
    A_Suspend --> Sys_CDC
    A_VerifyKYC -. "Maps cage_member_id" .-> Sys_Legacy

    G_Book -. "Generates Signed QR" .-> S_Scan
    S_CheckIn -. "Marks CHECKED_IN" .-> Sys_CDC
    G_Redeem --> Sys_CDC
    A_CompAdj --> Sys_CDC
    G_Redeem -. "Idempotent Comp Settlement" .-> Sys_Legacy
    Sys_Legacy -. "Cage Spend Sync" .-> Sys_CDC

    G_SetCap --> Sys_CDC
    G_SelfLock --> Sys_CDC
    A_ForceLock --> Sys_CDC

    Sys_Evict -. "Updates Active Limit & Session" .-> G_TopUp
    Sys_SSE -. "Instant UI Lock / Alert" .-> G_Feed
    G_TopUp -- "Blocked if Cap Reached, Locked, or Suspended" --> G_Track
```

---

## 3. Technical Areas 1–9: Using vs. Skipped

| # | Technical Area | Currently Using | Skipped / Cut (and Why) |
|---|---|---|---|
| **1** | **Cross-Platform Front End** | **React 19 + TypeScript + PWA** (Service Worker, WebAuthn Passkeys, `getUserMedia` QR) + **Capacitor** (Android APK + native biometric & QR plugins) | **Expo + Re.Pack 5** (slow Hermes/MF2 native debugging under 24h), **Tauri v2** (Rust NDK & CSP friction), **Flutter** (breaks React MF2), **NativeWind / Tamagui** (plugin build risk) |
| **2** | **MFE & BFF Architecture** | **Rspack 2 + Module Federation 2.0** (`web-shell` + 3 role-aware remotes: `mfe-loyalty`, `mfe-shows`, `mfe-limits`) + **2 thin Hono 4 BFFs** (`bff-web`, `bff-mobile`) over `packages/core` | **Separate Admin & Staff MFEs** (5–6 dev servers unneeded; role-aware domain MFEs), **Vite MF / Next.js multi-zone / iframes**, **NestJS** (too heavy for 24h), **Single BFF** (2 thin BFFs over shared `packages/core` wins full points) |
| **3** | **BFF API Protocol** | **`bff-web`:** GraphQL **Yoga 5 + Pothos + DataLoader + Persisted Queries** + SSE `/events` · **`bff-mobile`:** **REST + Zod + OpenAPI 3.1 + Scalar `/docs`** | **tRPC** (weak rubric optics), **Apollo Federation / Hasura** (overkill), **Duplicating all Admin CRUD in REST** (`bff-mobile` exposes mobile/staff subset only) |
| **4** | **Caching Mechanism** | **Valkey 9** (tag-evicted by CDC, versioned keys, singleflight, hit/miss counters) + **TanStack Query v5** + **HTTP `ETag`/`Cache-Control`** + Offline QR cache | **Redis 8** (licensing noise; Valkey is drop-in), **In-process LRU Map** (fails rubric & cross-process eviction), **Cloudflare KV only** |
| **5** | **Polyglot Persistence** | **PostgreSQL 18** (`wal_level=logical`, Drizzle ORM) + **Local Docker MongoDB 8 (`rs0`)** (native Mongo driver + Zod) | **Live MongoDB Atlas** (venue Wi-Fi/latency risk; kept for Slide #9), **Couchbase / DynamoDB / ScyllaDB** (high ops cost), **Postgres JSONB only** (not polyglot) |
| **6** | **Event Streaming & CDC** | **Postgres Transactional Outbox** + **Debezium (`pgoutput` + EventRouter)** + **Redpanda + Console** + KafkaJS workers (`valkey-invalidator`, `mongo-projector`, `sse-fanout`, `legacy-settler`) + DLQ | **Kafka KRaft + ZooKeeper** (heavy JVM/RAM), **RabbitMQ / NATS** (weaker CDC/log story), **Google Pub/Sub** (cloud-only/Wi-Fi risk), **Direct BFF-to-Kafka send** (dual-write bug) |
| **7** | **Code Review & Security Scans** | **CodeRabbit** (`.coderabbit.yaml`) + GitHub Actions (**Semgrep** + custom rule, **Gitleaks**, **Trivy**, **zizmor**, **`dependency-cruiser`**, ESLint, `tsc`, Vitest) + optional **OWASP ZAP** | **CodeQL on every PR** (slow CI feedback; Semgrep covers fast SAST), **Snyk / SonarCloud** (SaaS limits), **Dependabot only** (not code review) |
| **8** | **Observability & Alerting** | **OpenTelemetry JS** (`--import`, W3C `traceparent` across outbox/Redpanda) + **`pino`** JSON logs → **`grafana/otel-lgtm`** (Grafana + Tempo + Loki + Prometheus + Alerts) + **Sentry** RUM | **SigNoz local cluster** (ClickHouse + Zookeeper eats ~2.5–3 GB RAM on 15 GiB host), **Grafana Cloud / Better Stack** (deferred for offline safety; 1-env-var swap) |
| **9** | **Deployment & Scaling Strategy** | **AWS Target Deck:** Route 53 + CloudFront/WAF/S3 + **EKS + HPA + KEDA + Karpenter** + Aurora PG Global + MongoDB Atlas + ElastiCache Valkey + Redpanda (`RF=3`) + **local `k6` load test evidence** | **Local `k3d` + Karpenter cluster** (too much local k8s setup time; `k6` against Docker Compose gives real `p95` evidence for Slide #9) |

---

## 4. Detailed Stack & Design Decisions

### #1 Cross-Platform Front End
* **Frameworks:** **React 19** + **TypeScript** + **PWA** (Web Manifest + Service Worker) + **Capacitor** (Android native wrapper, extensible to iOS).
* **Capabilities:**
  * **Fingerprint / Biometric Auth:** WebAuthn Passkeys (`navigator.credentials`) on Web/PWA; native Capacitor Biometric plugin on Mobile.
  * **Camera QR Scanning:** `getUserMedia` + `jsQR` / `@zxing/browser` on Web; native Capacitor Barcode Scanner plugin on Mobile.
  * **QR encode:** `qrcode-generator` (MIT, byte-mode model-2 symbol, EC level M) renders the signed `hd1:` pass.
  * **QR decode:** `jsqr` (MIT) reads a captured still in the browser, the Capacitor WebView and the pass tests.
  * **Offline Resilience:** Service Worker + TanStack Query persistence / Capacitor local storage keeps issued Digital QR Passes accessible in dead-zone casino basements.
* **Why:** Lets us build **Web-first** cleanly, then wrap the exact same MF2 build into a real installable Android app in ~45 minutes with zero UI rewrite.

### #2 Micro Frontends (MFE) & BFF Architecture
* **MFE Runtime:** **Rspack 2** + **`@module-federation/enhanced` (MF 2.0)**.
  * `apps/web-shell` (`:3000`): Routing, role-isolated navigation (`GUEST` Home/Wallet/Book/Limits; `STAFF` Desk/Events; `PROPERTY_ADMIN` Dashboard/Team/Events/Logs; `GROUP_ADMIN` Overview/Properties/Team/Logs), global SSE listener (`EventSource`), Suspense + Error Boundaries, and Property/Group admin screens.
  * `apps/mfe-loyalty` (`:3001`): Guest loyalty wallet, tier progress, ledger, and perk redemptions (`GUEST` / `Property` earn preview).
  * `apps/mfe-shows` (`:3002`): Shows, dining & cabanas, booking **with earn preview + boost badge**, offline QR pass, plus `STAFF` Desk QR Camera Check-In + Arrivals Roster and Staff Events host/edit workspace.
  * `apps/mfe-limits` (`:3003`): Daily spend cap, session timer, stored-value wallet top-up, self-lock + compliance force-lock.
  * **Strict rules:** Remotes never import each other (enforced by `dependency-cruiser`); `react`, `react-dom`, and `@tanstack/react-query` are MF2 singletons. For offline Capacitor APKs, remote `dist/` bundles copy cleanly under `web-shell/dist/remotes/*`.
  * **Surface layer:** flat obsidian (`#08080A`), near-opaque surfaces, orange (`#F97316`) accents and a **CSS-only ambient gradient** (no WebGL/canvas) + standardized **shadcn/ui-style** primitives (`cn` + `cva` + semantic CSS custom properties) in `@resort/ui`, with a custom accessible dropdown and skeletons (`docs/18-UI-IOS-INDIA-LEGACY-PLAN.md`, `docs/adr/0002-shadcn-and-reactbits-ui.md`). Frontend QR deps: **`qrcode-generator` 2.0.4** (model-2 QR, byte mode, EC M) and **`jsqr` 1.4.0** (still-frame decode in the WebView).
* **BFF Tier (`Hono 4` on Node 26):**
  * **Two thin client-tailored BFFs** over one shared domain package (`packages/core`) so zero business logic is duplicated:
    * `apps/bff-web` (`:4001`): Cookie (`HttpOnly; SameSite=Lax`) + Bearer token auth, GraphQL aggregation (incl. property/group analytics, property CRUD, team delete, audit logs), SSE `/events`.
    * `apps/bff-mobile` (`:4002`): Bearer auth, lean REST payloads, `/api/v1/properties` with coins-per-$1 ratios & offer titles, `/api/v1/staff/*` (arrivals roster + staff event hosting), `/api/v1/reservations/{id}/check-in`.

### #3 BFF API Protocols
* **Web (`bff-web`):** **GraphQL Yoga 5 + Pothos (code-first) + request-scoped DataLoader + Persisted Queries**, including `earnPreview` and an `earn { ... }` field on every booking payload.
  * Eliminates N+1 queries across reservations/shows/wallets, supports GET persisted query caching, and locks out arbitrary expensive queries in production.
* **Mobile / Staff (`bff-mobile`):** **REST + Zod + OpenAPI 3.1 + Scalar UI (`/docs`)**, including `GET /api/v1/properties` (coins/$1 rates & offers), `POST /api/v1/earn/quote`, `GET /api/v1/staff/reservations`, and `POST /api/v1/staff/events`.
  * Generates typed clients cleanly and supports HTTP conditional caching (`ETag`).
* **Contract discipline:** Consistent `{ error: { code, message, details } }` shape and atomic `Idempotency-Key` enforcement on every mutation.

### #4 Caching Mechanism
Three coordinated tiers:
1. **Distributed Cache — `Valkey 9` (Redis-compatible BSD fork):**
   * `wallet:{accountId}:v{ver}`, `shows:list:v{ver}`, `show:{id}:v{ver}`, `limits:{accountId}:v{ver}` (60s/30s + jitter)
   * `session:{tokenHash}`, `acct:status:{accountId}` (15m sliding — evicted via CDC so suspended users lose access in `< 500 ms`)
   * `legacy:cage:{cageMemberId}` (120s — shields slow Java/SOAP mainframe and provides fallback on timeout)
   * `prefs:{accountId}` (5m — speeds up Staff QR check-in)
   * `gql:pq:{sha256}` (persisted GraphQL query cache) + live `metrics:cache:hits` / `misses` counters.
   * **Safeguards:** Tag-based CDC invalidation (`SADD tag:...`), versioned keys (`:v{ver}`), and in-process singleflight stampede locking.
   * **As built (2026-12-13, lane C1):** read-through cache in `packages/core/src/cache` + `apps/bff-web/src/graphql/cache.ts` — `v1:properties:group:<groupId>:{live|all}`, `v1:shows:<propertyId>`, `v1:perks:<propertyId|global>`, `v1:earn:<propertyId>:<category>:<amountCents>:<tier>` (30 s) and `v1:analytics:{property|group}:<id>` (20 s); fail-open on Valkey errors, JSON values, `{cache:"hit"|"miss",key,ms}` logs. Evidence: `docs/CACHE-PROOF.md`.
2. **HTTP / Edge:** `ETag` + `If-None-Match` (`304`) on mobile REST; `immutable` hashed MFE chunks vs. `no-cache` `remoteEntry.js`.
3. **Client Cache:** Shared MF2 singleton **TanStack Query v5** (busted live by SSE) + offline QR pass storage.
* **Explicitly NEVER cached:** Money/point writes, play-limit enforcement checks (`topUpWallet`, `redeemPerk`, `bookShow`), and Staff QR `CHECKED_IN` validation—all verified inside Postgres ACID transactions.

### #5 Polyglot Persistence
* **PostgreSQL 18 (`wal_level=logical`, Drizzle ORM):** System of record for strict ACID invariants and concurrency locks (`SELECT ... FOR UPDATE`, `CHECK >= 0`):
  * `accounts`, `passkeys`, `loyalty_wallets`, `loyalty_ledger`, `perks`, `shows`, `reservations`, `play_limits`, `wallet_topups`, `idempotency_keys`, `outbox`, `processed_events`.
  * Multi-property & earning: `resort_groups`, `properties`, `property_metrics`, `earn_rules`, `earn_thresholds`, `boost_bands` (see §5).
* **MongoDB 8 (Local Docker `--replSet rs0`):** Flexible document store & projected timelines:
  * `guest_preferences` (variable dining/cabana/spa/VIP notes read at Staff check-in)
  * `resort_event_logs` (polymorphic audit & activity timeline projected from Redpanda)
* **Consistency Rule:** Zero dual-writes from request handlers. Handlers commit only to Postgres + `outbox`; MongoDB event logs are projected asynchronously and idempotently via Redpanda (`processed_events` dedupe).

### #6 Event Streaming & CDC
* **Pipeline:** Postgres `outbox` → **Debezium Connect (`pgoutput` + `EventRouter`)** → **Redpanda + Console (`:8080`)** on `domain.<aggregate>.v1`:
  * `domain.account.v1` · `domain.wallet.v1` · `domain.reservation.v1` · `domain.limit.v1` · `domain.cage.v1` · `domain.property.v1` (earn rules, boost bands, occupancy) · `domain.show.v1` · `domain.dlq.v1`
* **Consumers (`apps/workers`):**
  1. `valkey-invalidator`: Evicts stale cache tags in `< 500 ms`.
  2. `mongo-projector`: Deduplicates via `processed_events` and upserts `resort_event_logs`.
  3. `sse-fanout`: Pushes live frames to `bff-web /events` (`Last-Event-ID` resumable).
  4. `legacy-settler`: Settles comp redemptions against Java/SOAP asynchronously with retries + DLQ (`/admin/dlq/replay`).
* **Safety Fallback Ladder:** Debezium → `pg_logical_slot_get_changes` poller → Postgres `LISTEN/NOTIFY` → 2s polling.

### #7 Automated Code Review & Security
* **Automated Code Review:** **CodeRabbit** (`.coderabbit.yaml` with custom Brief #06 architecture rules) + ESLint + `tsc` + Vitest + **`dependency-cruiser`** + `CODEOWNERS`.
* **Cybersecurity CI (`.github/workflows/`):**
  * **Semgrep** (`p/owasp-top-ten` + custom `.semgrep/` rule checking `Idempotency-Key` and raw SQL)
  * **Gitleaks** (secret scanning in PR diffs)
  * **Trivy** (`fs` + container + SARIF upload)
  * **zizmor** (GitHub Actions workflow hardening)
  * **OWASP ZAP Baseline** (optional DAST report artifact)
* **App Security:** HMAC-SHA256 signed single-use QR tokens, WebAuthn step-up on redemptions/limit changes, deletion block on active self-exclusion, Valkey rate limiting.
* **Demo Proof:** A staged PR (`demo/planted-vuln`) blocked by required checks with inline CodeRabbit + Semgrep + Gitleaks annotations.

### #8 Observability & Alerting
* **Stack:** **OpenTelemetry JS** (`--import` pre-load) + **`pino` structured JSON logs** → **`grafana/otel-lgtm`** (single container: Grafana + Tempo + Loki + Prometheus + Alerting) + **Sentry** (client RUM).
* **End-to-End Trace:** `traceparent` injected into `outbox.payload` and extracted by Redpanda consumers (`propagation.extract()`), stitching HTTP → Postgres → Redpanda → Worker → SSE into **one trace waterfall**.
* **4 Live Alerts:**
  1. Limit-enforcement / projector worker down (`docker stop workers` demo fires in < 60s)
  2. CDC lag > 1,000 ms (matches Brief #06 verbatim)
  3. Legacy SOAP error spike / circuit breaker open
  4. Cache hit ratio < 60% or BFF 5xx spike

### #9 Deployment & Scaling Strategy *(PPT + Measured Proof)*
* **AWS Production Topology:** Route 53 → CloudFront + WAF + S3 (independent MFE origins) → EKS + Karpenter → HPA (`bff-web`, `bff-mobile`) & KEDA on Redpanda lag (`apps/workers`, capped by 12+ `accountId`-keyed partitions) → Aurora PostgreSQL Global (vertical primary + horizontal read replicas) + MongoDB Atlas Multi-Region (hashed shard on `accountId`) + ElastiCache Valkey Cluster + Redpanda (`RF=3`) + Direct Connect / Outbound Tunnel to on-prem resort cage.
* **Casino Peak Handling:** Scheduled pre-scaling ahead of 19:00 show doors / weekend gaming peaks + edge/Valkey absorption + priority protection for play-limit invariants.
* **Measured Evidence:** Local **`k6`** load test comparing Cold Postgres vs. Warm Valkey `p50`/`p95` latency and throughput embedded on Slide #9.

### #10 Legacy System Integration *(PPT + Working Java SOAP Simulator)*
* **Target System:** On-premise resort loyalty & cage-accounting mainframe (Java/SOAP, slow 300ms–2s XML, no cloud scaling, no AI/streaming).
* **Patterns:** Outbound-only DMZ tunnel (zero inbound firewall ports) + Kong/APISIX facade + **Anti-Corruption Layer (`legacy-adapter`: JSON ⇄ SOAP/XML, circuit breaker, bulkhead)** + Valkey read shielding + async Redpanda settlement + Strangler Fig feature flags + read-only-by-default **MCP Gateway** for AI Resort Concierge.
* **Working Proof (`apps/legacy-soap`):** ~80-line Dockerized **Java 21 JAX-WS SOAP server** (`getMemberBalance`, `postCompSettlement`) + simulated physical floor spend sync into `play_limits`.

---

## 5. Loyalty Earning Model — Multi-Property, Demand Boost & Earn-at-Purchase

### 5.1 The model: one member, one wallet, many properties

A **resort group** operates N **properties** (casinos). Real programs (MGM Rewards, Caesars Rewards) work this way, and it is also the right schema:

* **Group-scoped:** `accounts`, `loyalty_wallets`, tier status, play limits, idempotency.
* **Property-scoped:** `shows`, `reservations`, dining/cabanas, perks, earn rules, occupancy.
* **Property-tagged but group-owned:** every `loyalty_ledger` row carries `property_id`, so accrual, liability and promo spend are reportable per casino while the member stays one member.
* **Play limits are never scoped by property.** A cap hit or self-lock at Marina Bay blocks top-ups at Riverbend within `< 500 ms` — that is the whole point of the CDC enforcement story in #6.
* **RBAC scope:** `GROUP_ADMIN` sees all properties; `PROPERTY_ADMIN` and `STAFF` are pinned to `account.property_id`. The property switcher is a session-scope field, not a client-supplied `propertyId` (no IDOR, Semgrep rule covers it).

### 5.2 How guests earn

| Source | Reported by | Base rate (demo defaults) | Category |
| --- | --- | --- | --- |
| **Hotel folio** (room, resort fee, minibar) | PMS → `domain.property.v1`, or our `reservations` | 1 pt / \$1 | `ROOM` |
| **Dining / spa / retail** | POS ingest (service token) | 1 pt / \$1 | `DINING` · `SPA` |
| **Shows, tables, cabanas** | Our `reservations`, credited at `CHECKED_IN` | 0.5 pts / \$1 | `SHOW` · `TABLE` |
| **Rated slot/table play** | Legacy cage via SOAP / `domain.cage.v1` | 1 pt / \$5 coin-in · 1 pt / \$1 theo | `GAMING` |
| **Promotions** | Marketing rules (signup, birthday, 2× nights) | flat or multiplier | `PROMO` |
| **Admin comp** | `A_CompAdj` (audited, reason required) | flat | `COMP` |

Formula:

```
points = floor(money_cents × (base_rate_bps + tier_bonus_bps) × multiplier_bps / 100_000_000)
```

`100 bps = 1 point per $1` (so 1 pt/\$1 = `100`), `10_000 multiplier_bps = 1×`. Tier is computed from **rolling 12-month tier credits**, group-wide: Silver 0 · Gold 25k · Platinum 75k · Chairman 200k, with `tier_bonus` adding bps on top of base.

### 5.3 The new requirement: demand-based boost for quiet casinos

Each property carries an **occupancy signal**; bands turn it into a multiplier, with optional **spend thresholds** adding a flat bonus on top:

| Occupancy | Band | Multiplier | Intent |
| --- | --- | --- | --- |
| `< 70%` | **Fill** | 1.5× | soft midweek |
| `< 50%` | **Push** | 2× | underperforming property |
| `< 35%` | **Rescue** | 3× | empty tower |

| Spend threshold (per booking/folio) | Bonus |
| --- | --- |
| ≥ \$500 | +250 pts |
| ≥ \$1,000 | +750 pts |
| ≥ \$2,500 | +2,000 pts |

Rules that make this defensible rather than gimmicky:

1. **Highest matching band wins, never cumulative.** 3× is the hard cap (`CHECK multiplier_bps BETWEEN 10000 AND 30000`).
2. **Non-gaming only.** Boosts apply to rooms, dining, shows, spa, cabanas — **never `GAMING`**. Paying extra to gamble at a property the operator admits is failing is exactly the harm responsible-gaming rules exist to prevent. Say this out loud on the slide; it reads as judgement, not a gap.
3. **Boost belongs to the spend, not the member.** The guest keeps their normal tier bonus; the property multiplier stacks on top of base + tier only.
4. **Budget guard.** Each band has `daily_cap_points`; when exhausted, quotes fall back to base and the UI drops the badge (`boostExhausted: true`) instead of promising points we won't pay.
5. **Quote is frozen at commit.** The reservation stores `earn_rule_id`, `boost_band_id`, `multiplier_bps`, `points_quoted`. Points credit at settlement (room checkout / show check-in) using the frozen snapshot, so tomorrow's occupancy change cannot retroactively re-price or void what the guest was shown.
6. **Occupancy is an input, not a truth we invent.** In production a PMS/legacy feed writes `property_metrics`; in the demo an admin override (or a "simulate low season" button on the legacy simulator) does it — and that override is audited and versioned.

### 5.4 Points shown at the moment of purchase

Preview is not cosmetic: **one pure function powers both quote and commit**, so the number on the button cannot drift from the number in the ledger.

```ts
// packages/core/src/earn/quote.ts — single source of truth
quoteEarn({ propertyId, category, amountCents, tier, at })
// -> { basePoints, tierBonusPoints, multiplierBps, thresholdBonus, totalPoints,
//      boostLabel, ruleId, bandId, boostExhausted }
```

| Surface | Shape |
| --- | --- |
| **Web browse / cart** | GraphQL `earnPreview(propertyId, category, amountCents)` → "Up to **3×** points at Marina Bay" badge |
| **Web checkout** | "You'll earn **3,750 pts** — 1 pt/\$1 × 3× low-occupancy (= 3,000) + \$1k threshold bonus (750)" (itemised, not a single mystery number) |
| **Web confirmation** | Mutation payload `earn { totalPoints, multiplierBps, boostLabel, adjusted }` → toast "+3,750 pts · Gold 68% → 71%" |
| **Mobile browse** | `GET /api/v1/properties/{slug}/earn-rates` (ETag-cached, offline-safe) |
| **Mobile checkout** | `POST /api/v1/earn/quote`, then the `201` booking body carries `earn{...}` |
| **Receipt / ledger** | Each ledger row renders property, category, `×3` badge and the money that produced it |

**No-drift contract:** commit re-runs `quoteEarn()` inside the same Postgres transaction as the booking + ledger write and persists the result. If rules or budget changed between preview and confirm, the response sets `earnAdjusted: true` and the UI explains it ("boost ended — base rate applied") instead of silently paying less. `earn_adjusted_total` is an alertable metric; steady state is ~0.

### 5.5 Schema (additive — no rewrites)

```sql
CREATE TABLE resort_groups (
  id         uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  name       text NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE properties (
  id         uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  group_id   uuid NOT NULL REFERENCES resort_groups(id),
  slug       text NOT NULL UNIQUE,
  name       text NOT NULL,
  timezone   text NOT NULL DEFAULT 'UTC',
  currency   char(3) NOT NULL DEFAULT 'USD',
  status     text NOT NULL DEFAULT 'ACTIVE' CHECK (status IN ('ACTIVE','PAUSED','ARCHIVED'))
);

-- Occupancy signal (PMS in prod, admin override / simulator in demo)
CREATE TABLE property_metrics (
  property_id   uuid PRIMARY KEY REFERENCES properties(id),
  occupancy_pct numeric(5,2) NOT NULL CHECK (occupancy_pct BETWEEN 0 AND 100),
  source        text NOT NULL CHECK (source IN ('PMS','ADMIN','SIM')),
  measured_at   timestamptz NOT NULL DEFAULT now(),
  version       bigint NOT NULL DEFAULT 1      -- bump on change -> CDC tag invalidation
);

-- Base earn rate per category. 100 bps = 1 point per $1.
CREATE TABLE earn_rules (
  id            uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  property_id   uuid NOT NULL REFERENCES properties(id),
  category      text NOT NULL CHECK (category IN ('ROOM','DINING','SHOW','TABLE','SPA','GAMING','PROMO','COMP')),
  base_rate_bps integer NOT NULL CHECK (base_rate_bps >= 0),
  tier_bonus    jsonb NOT NULL DEFAULT '{}',   -- {"GOLD":25,"PLATINUM":50,"CHAIRMAN":100} extra bps
  valid_from    timestamptz NOT NULL DEFAULT now(),
  valid_to      timestamptz,
  UNIQUE (property_id, category, valid_from)
);

-- Occupancy bands. Highest matching band wins.
CREATE TABLE boost_bands (
  id                  uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  property_id         uuid NOT NULL REFERENCES properties(id),
  occupancy_below_pct numeric(5,2) NOT NULL,
  multiplier_bps      integer NOT NULL CHECK (multiplier_bps BETWEEN 10000 AND 30000),
  daily_cap_points    integer,                 -- promo budget guard, per property/day
  valid_from          timestamptz NOT NULL DEFAULT now(),
  valid_to            timestamptz,
  UNIQUE (property_id, occupancy_below_pct)
);

-- Flat bonuses by spend threshold (the "threshold values" lever)
CREATE TABLE earn_thresholds (
  id               uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  property_id      uuid NOT NULL REFERENCES properties(id),
  category         text NOT NULL,
  min_amount_cents integer NOT NULL,
  bonus_points     integer NOT NULL,
  valid_from       timestamptz NOT NULL DEFAULT now(),
  valid_to         timestamptz,
  UNIQUE (property_id, category, min_amount_cents)
);

-- Property tagging + frozen earn snapshot on every purchase
ALTER TABLE shows        ADD COLUMN property_id uuid NOT NULL REFERENCES properties(id);
ALTER TABLE perks        ADD COLUMN property_id uuid REFERENCES properties(id);  -- NULL = group-wide perk
ALTER TABLE reservations
  ADD COLUMN property_id        uuid NOT NULL REFERENCES properties(id),
  ADD COLUMN earn_rule_id       uuid REFERENCES earn_rules(id),
  ADD COLUMN boost_band_id      uuid REFERENCES boost_bands(id),
  ADD COLUMN earn_multiplier_bps integer NOT NULL DEFAULT 10000,
  ADD COLUMN points_quoted      integer,     -- what the guest was shown
  ADD COLUMN points_earned      integer;     -- what the ledger credited

-- Append-only, property-tagged ledger (wallet stays one row per member)
CREATE TABLE loyalty_ledger (
  id              uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  account_id      uuid NOT NULL REFERENCES accounts(id),
  property_id     uuid NOT NULL REFERENCES properties(id),
  entry_type      text NOT NULL CHECK (entry_type IN ('CREDIT','DEBIT')),
  source          text NOT NULL CHECK (source IN ('GAMING','ROOM','DINING','SHOW','TABLE','SPA','PROMO','COMP','REFUND')),
  points          integer NOT NULL CHECK (points > 0),
  tier_credits    integer NOT NULL DEFAULT 0,
  multiplier_bps  integer NOT NULL DEFAULT 10000,
  money_cents     integer,                   -- settled spend that produced it
  ref_type        text,
  ref_id          text,
  idempotency_key text NOT NULL UNIQUE,
  created_at      timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX loyalty_ledger_account_idx  ON loyalty_ledger (account_id, created_at DESC);
CREATE INDEX loyalty_ledger_property_idx ON loyalty_ledger (property_id, created_at DESC);
```

Wallet update is always `ledger INSERT` + `UPDATE loyalty_wallets SET points = points + n, version = version + 1 WHERE account_id = $1 AND points + n >= 0` in one transaction with `SELECT ... FOR UPDATE`. No ledger row → no balance change. Refunds post a mirror `DEBIT` with the same multiplier, never a silent edit.

### 5.6 Cache, events, observability

* **Cache:** `earn:{propertyId}:v{ver}` (5 min + tag eviction) and `property:{slug}:v{ver}` (10 min). Earn rules are read on every product page — the hottest read after seat availability.
* **Events:** new topic `domain.property.v1` — `earn_rule.changed`, `boost_band.changed`, `occupancy.updated` → `valkey-invalidator` drops the tag, `sse-fanout` pushes `property.boost.changed`, and every open booking screen repaints its badge without a refresh. Ledger credits ride the existing `domain.wallet.v1`.
* **Idempotency keys:** `room:{reservationId}`, `show:{reservationId}`, `cage:{txnId}`, `folio:{folioId}` — replay-safe under Debezium/DLQ retries.
* **Panels/alerts:** `points_issued_total{property,category}`, `boost_points_issued_total` vs `daily_cap_points` (promo liability), `earn_quote_p95_ms`, `earn_adjusted_total` (preview/commit drift, expected ~0).

### 5.7 Demo beats (≈15 seconds each)

1. **Admin sets Marina Bay occupancy to 32%** → band becomes 3× → open guest screen repaints "**3× points** this week" without reload (CDC → Valkey evict → SSE).
2. **Guest books a \$1,000 room** → checkout itemises "1,000 base × 3× = 3,000 + 1,000-threshold 750 = **3,750 pts**" and locks the snapshot.
3. **Staff scans the QR at check-in** → ledger credits 3,750 → phone toast "+3,750 pts · Gold 68% → 71%", ledger row shows `3×` and the property.

### 5.8 Cost

≈ **3–4 h**: 6 tables + 2 columns, `packages/core/earn`, 1 GraphQL field, 1 REST route, 1 admin panel, 1 SSE frame, 1 badge component. The ledger, outbox, workers and cache-invalidation paths already exist — this rides them with zero rewrites, and it strengthens #2 (role-aware MFEs + property scoping), #4 (hot rule cache), #5 (schema), #6 (new topic), #8 (promo-liability metric).

---

## 6. What We Intentionally Skipped (and Why)

| Original Pack Option | Replaced With / Skipped | Reason Under `< 24h` & `15 GiB RAM` | Panel Defense |
|---|---|---|---|
| **Expo + Re.Pack 5 native MFEs** | Web-first **Rspack MF2 + PWA + Capacitor** | Re.Pack 5 + native Hermes debugging risks 6–10h; Capacitor wraps the exact MF2 app into a real Android APK in ~45m with native biometric/QR plugins. | One codebase, Web + Mobile + native device plugins, true runtime MF2 everywhere. |
| **Tauri v2 Mobile** | Skipped (use **Capacitor**) | Rust/Android NDK cross-compile + CSP friction with MF2 remotes costs hours for no extra rubric points. | Capacitor is purpose-built for Web-first apps targeting iOS/Android. |
| **Separate Admin & Staff MFEs** | **3 domain MFEs** (role-aware) + shell IAM/Ops | Running 5–6 Rspack dev servers wastes setup/demo complexity; MFEs split by bounded context, not user role. | Bounded-context MFE design matches Brief #06's 3 named MFEs. |
| **NativeWind / Tamagui** | Standard React Web CSS / tokens | Avoids Babel/PostCSS/Rspack build clashes across MF2 remotes. | Zero styling build friction; fast UI delivery. |
| **SigNoz (ClickHouse + Zookeeper)** | **`grafana/otel-lgtm`** (1 container) | SigNoz uses ~2.5–3 GB RAM across 4–5 containers on a 15 GiB host alongside Docker data + Android Emulator; `otel-lgtm` uses ~600 MB with identical OTel SDK code. | Vendor-neutral OTel (`OTEL_EXPORTER_OTLP_ENDPOINT` swaps to SigNoz/Grafana Cloud with 1 env var). |
| **MongoDB Atlas (during live demo)** | **Local Docker MongoDB 8 (`rs0`)** | Zero venue Wi-Fi/firewall risk and 1–3 ms local CDC latency; Atlas Multi-Region stays on Slide #9. | Offline-proof `docker compose up` reproducibility for judges. |
| **Local `k3d` + Karpenter cluster** | `docker-compose` + **`k6`** benchmark + AWS EKS diagram | Avoids burning hours on local k8s networking while still backing Slide #9 with real measured `k6` `p95` numbers. | Slide #9 is explicitly theoretical; real `k6` evidence exceeds rubric expectations. |
| **Duplicating all Admin CRUD in `bff-mobile`** | Domain logic once in `packages/core`; `bff-mobile` exposes mobile/staff subset only | Zero duplicated SQL/outbox code; each BFF serves only what its client needs. | Textbook client-tailored BFF separation. |
| **Wallet per property (fragmented balances)** | **One group wallet + property-tagged ledger** | Multiplies redemption/settlement edge cases (points split across casinos) for zero rubric value; real programs are group-wide too. | Matches MGM/Caesars semantics; per-property liability still reportable from the ledger. |
| **Live PMS occupancy feed** | `property_metrics` with `source='ADMIN'`/`'SIM'` override (+ legacy simulator button) | No PMS exists in the venue; the table and CDC path are production-shaped, only the writer is stubbed. | Same schema/events a real PMS integration would use — one adapter swap. |
| **Boosted points on gaming spend** | Boosts limited to `ROOM`/`DINING`/`SHOW`/`TABLE`/`SPA` | Paying extra to gamble at an underperforming property contradicts responsible-gaming safeguards the brief itself demands. | Deliberate policy boundary, stated on the slide — judges read this as judgement. |
| **Per-property tier status** | Tiers computed group-wide from rolling 12-month tier credits | A Gold guest losing status by walking next door is a support nightmare and a worse demo. | Standard industry behaviour; tier progress bar is one query. |

---

## 7. Target Monorepo Layout & Local Ports

```text
.
├── apps/
│   ├── web-shell/        # :3000  Rspack MF2 host + PWA + Capacitor wrapper + Auth/IAM/Ops
│   ├── mfe-loyalty/      # :3001  MF2 remote — Loyalty Wallet, Perks, Admin Comp Adjust
│   ├── mfe-shows/        # :3002  MF2 remote — Shows/Cabanas, QR Pass, Staff QR Scanner
│   ├── mfe-limits/       # :3003  MF2 remote — Play Limits, Top-Up Lock, Compliance Force-Lock
│   ├── bff-web/          # :4001  Hono + GraphQL (Yoga/Pothos/DataLoader/PQ) + SSE /events
│   ├── bff-mobile/       # :4002  Hono + REST + OpenAPI 3.1 + Scalar /docs
│   ├── workers/          #        valkey-invalidator, mongo-projector, sse-fanout, legacy-settler
│   └── legacy-soap/      # :8090  Java cage-accounting SOAP simulator (JDK server; JAX-WS in P7)
├── packages/
│   ├── core/             #        Drizzle schema, earn engine (quoteEarn), wallet/booking/limits, outbox, sessions
│   ├── contracts/        #        Zod vocabulary: tiers, categories, thresholds, boost rules
│   ├── domain/           #        Shared client transport + TanStack Query client/keys
│   ├── ui/               #        Shared React components & design tokens
│   └── observability/    #        OTel SDK bootstrap + pino logger
├── .github/workflows/    #        ci.yml (typecheck/lint/test); security workflows land in P9
├── .coderabbit.yaml      #        AI PR review rules (P9)
└── docker-compose.yml    #        Postgres 18, Mongo 8 rs0, Valkey 9, Redpanda, Connect, otel-lgtm
```

---

## 8. As built (Heimdall, 2026-12-12)

This section describes what actually runs, not the target design. `PROGRESS.md` owns the
state/estimate view; this section owns the technical contract. Update it in the same commit as
any schema, API, port or worker change.

### 8.1 Running services

| Port | Service | Notes |
| --- | --- | --- |
| 3000 | `web-shell` | Rspack MF2 host + PWA; dev proxy `/graphql` → 4001, `/events` → 4010 |
| 3001–3003 | `mfe-loyalty` · `mfe-shows` · `mfe-limits` | independent `remoteEntry.js`, CORS |
| 4001 | `bff-web` | GraphQL Yoga 6 + Pothos 4, HttpOnly cookie session |
| 4002 | `bff-mobile` | REST + OpenAPI 3.1 + Scalar `/docs`, bearer session |
| 4010 | `sse-fanout` | `text/event-stream`, heartbeat 25 s |
| 5432 / 27017 / 6379 / 9092 | Postgres 18 / Mongo 8 `rs0` / Valkey 9 / Redpanda | compose services |
| 8080 / 8083 | Redpanda Console / Debezium Connect | connector `resort-outbox` |
| 8090 | `legacy-soap` | JDK HttpServer SOAP stub (JAX-WS in P7) |
| 3005 · 4317/4318 | Grafana · OTLP | `otel-lgtm`, profile `observe` |

### 8.2 Data model (Postgres, 18 tables + additive `0002_slow_post.sql`)

`resort_groups`, `properties` (incl. `offer_title`), `property_metrics`, `accounts`, `passkeys`, `loyalty_wallets`,
`loyalty_ledger`, `earn_rules`, `boost_bands`, `earn_thresholds`, `shows`, `perks`,
`reservations`, `play_limits`, `wallet_topups`, `idempotency_keys`, `outbox`, `processed_events`.

Invariants enforced in the database and/or services:

- `loyalty_ledger` is append-only; points `> 0`; `idempotency_key` unique.
- A wallet update always shares a transaction with its ledger row and an `outbox` row.
- `loyalty_wallets.points >= 0` and `tier_credits >= 0` (check constraints).
- `boost_bands.multiplier_bps` is `10000..30000`; gaming is never boosted in the engine.
- `reservations` freezes `earn_rule_id`, `boost_band_id`, `earn_multiplier_bps`, `points_quoted`.
- `play_limits` has **no** `property_id`: caps and locks are group-wide.
- `packages/core` owns property CRUD/rate writes (`property/service.ts`) and earnings/group/audit reads (`analytics/service.ts`).

### 8.3 API surface

**GraphQL (`bff-web`)** — queries: `me`, `wallet`, `ledger(limit)`, `properties` (incl. `status`, `baseCoinsPerDollar`, `boostMultiplier`, `effectiveCoinsPerDollar`, `offerTitle`), `shows(propertyId)`,
`perks(propertyId)`, `earnPreview(propertyId, category, amountCents)`, `reservations`, `limits`,
`team(propertyId?)` (excludes `DELETED`), `propertyEarnings(propertyId)`, `groupDashboard`, `auditLogs(propertyId?, limit?)`, `propertyReservations(propertyId)`.
Mutations: `login`, `loginWithToken`, `logout`, `signUp(email, password, displayName)`,
`signUpWithToken`, `bookShow`, `cancelReservation`,
`checkInReservation(id, passToken?)`, `redeemPerk`, `setLimits`, `simulateSpend`, `topUp`, `setOccupancy`,
`createTeamMember(email, password, displayName, role, propertyId)`, `updateTeamMember`, `deleteTeamMember(accountId)`,
`setTeamMemberActive(accountId, active)`, `createVenue(propertyId, title, kind, startsAt, capacity, priceCents)`, `updateVenue`, `deleteVenue`,
`createProperty`, `updateProperty`, `deleteProperty`, `setPropertyCoinsOffer`, `updateProfile`, `changePassword`.
Errors carry `extensions.code` (`sold_out`, `insufficient_points`, `not_found`, `invalid_state`,
`unauthorized`, `forbidden`, `pass_invalid`, `pass_expired`). Persisted queries: 4 registered
operations; strict mode off by default.

`loginWithToken` / `signUpWithToken` return `AuthSession { token, account }` and are the native
path: the bundled Android WebView is a different origin (`https://localhost`) so the HttpOnly
cookie is not sent. The same signed session token is accepted from `Authorization: Bearer` and
from the cookie; role and property scope are always re-read from Postgres. `/graphql` reflects
the caller origin in CORS and allows `Authorization` + `Idempotency-Key`.

`signUp` always creates a `GUEST` in the demo group with an empty wallet and an `account.created`
outbox row. `team` is admin-only and property-scoped for `PROPERTY_ADMIN`; `createTeamMember`
allows `STAFF`/`PROPERTY_ADMIN` only; `deleteTeamMember` marks status `DELETED`, revokes sessions,
and writes `account.deleted` to the outbox (`setTeamMemberActive`/`deleteTeamMember` cannot target self or a `GROUP_ADMIN`).
`createVenue` / `updateVenue` work for `GROUP_ADMIN`, `PROPERTY_ADMIN` (own property), and `STAFF` (own property event hosting);
`deleteVenue` remains admin-only (`PROPERTY_ADMIN` / `GROUP_ADMIN`) and is refused while any reservation references the venue.
`createProperty` / `updateProperty` / `deleteProperty` / `setPropertyCoinsOffer` and `groupDashboard` are `GROUP_ADMIN`-only;
`propertyEarnings` and `auditLogs` require `PROPERTY_ADMIN` (own property) or `GROUP_ADMIN`; `propertyReservations` is readable by `STAFF`, `PROPERTY_ADMIN`, and `GROUP_ADMIN` within property scope.

Admin editing and stored value: `updateTeamMember` (name/role/password; property admin cannot assign roles),
`changePassword` / `updateProfile` (self), `updateVenue` / `deleteVenue` (sold-seat guard; delete refused while a
reservation references the venue), and `topUp(amountCents)` → `wallet_topups` + `loyalty_wallets.cash_balance_cents`
with the group-wide lock/cap checked in the same transaction (`wallet.topup` outbox). `Show` exposes `capacity`;
`Wallet` exposes `cashBalanceCents`. `Reservation.expiredPassToken` is a genuinely expired signed token used only to
preview the expired UI state (the server rejects it with `pass_expired`).

`Reservation` also exposes `passToken` and `passExpiresAt` while the status is `HELD`/`CONFIRMED`.
The payload is `hd1:<reservationId>:<expEpoch>:<hexMac>`, HMAC-SHA256 over
`reservationId|accountId|propertyId|expEpoch` (secret: `PASS_TOKEN_SECRET`, falling back to
`QR_SIGNING_SECRET`), TTL 24 h, computed in `apps/bff-web/src/graphql/pass-token.ts`. The token is
stateless; replay protection is the atomic `CHECKED_IN` transition. `checkInReservation` verifies a
presented token before touching state.

**REST (`bff-mobile`)** — `/api/v1/auth/login`, `/me`, `/wallet`, `/ledger`, `/properties` (incl. `baseCoinsPerDollar`, `boostMultiplier`, `effectiveCoinsPerDollar`, `offerTitle`),
`/properties/{slug}/earn-rates`, `/shows`, `/earn/quote`, `/limits`, `/reservations`
(+ `/{id}/check-in`, `/{id}/cancel`), `/staff/reservations`, `/staff/events`, `/demo/spend`. `ETag`/`304` on the two catalog reads.
OpenAPI at `/openapi.json`, Scalar at `/docs`.

### 8.4 Event spine

`outbox` → Debezium 3 (`pgoutput`, EventRouter) → `domain.<aggregate>.v1`:
`account` (incl. `account.deleted`), `wallet`, `reservation`, `limit`, `cage`, `property`, and `show` (`show.created` / `show.updated` / `show.deleted`) are consumed by `apps/workers`, plus `dlq`.
Each payload carries `eventId`, `eventType`, `aggregateType`, `occurredAt`.

| Consumer | Group | Effect |
| --- | --- | --- |
| `valkey-invalidator` | `valkey-invalidator` | SCAN + UNLINK of `v1:properties:*`, `v1:shows:*`, `v1:perks:*`, `v1:earn:*`, `v1:analytics:*`, `wallet:*`, `ledger:*`, `limits:*`, `session:*`, `acct:status:*` (legacy tags retained), plus account-deletion catalogue revocation |
| `mongo-projector` | `mongo-projector` | `resort_event_logs` upsert with `_id = eventId` (surfaces in Admin Audit Logs) |
| `sse-fanout` | `sse-fanout` | pushes `{type, payload, receivedAt}` to `:4010` |
| `legacy-settler` | `legacy-settler` | SOAP settlement for comp redemptions, DLQ + 30 s breaker |

Measured: broker hop **462–932 ms** (warm–cold) in `pnpm cdc:smoke` (3/3 hops).

### 8.5 Gates

```
pnpm gate:0    typecheck:scripts + typecheck + lint + test + doctor:env
pnpm gate:p1   db:reset + db:seed + core DB tests + earn tests
pnpm gate:p4   cdc:register + cdc:smoke (broker, mongo, valkey)
pnpm test:all  gates + unit/integration + mobile unit + stack + API + UI + admin checks
```

Workspace at this snapshot: **typecheck 13/13, lint 13/13, test 13/13 (225+ tests across core 103 · bff-web 83 · bff-mobile 9 · workers 4 · shell/MFEs/mobile), build 13/13**;
API smoke 12/12; pass unit 18/18; pass E2E 16/16; feature E2E 30/30; UI E2E 37/37; admin E2E 14/14; wiring 14/14 (headless Chrome). `RUNBOOK.md` owns the operational detail.
PWA: `dist/manifest.webmanifest` + `dist/sw.js` (network-only for `/graphql`, `/events`,
`remoteEntry.js`). APK: `android/app/build/outputs/apk/debug/app-debug.apk` (Heimdall).

### 8.6 Deviations from the design text (accepted)

1. `bff-web`/`bff-mobile` share read/write domain helpers in `packages/core` (`property`, `analytics`, `team`, `venue`), though some catalog queries remain thin SQL queries.
2. `LedgerEntry` exposes no `propertyId`; ledger rows cannot show the property name.
3. Persisted queries cover 4 operations; strict mode stays off for the demo.
4. No self-lock mutation; the limits UI exposes stored-value top-up, personal spend cap/timer controls, and server-enforced cap locks.
5. **Resolved:** Group admins can edit base coins-per-$1 earn rates, boost multipliers, and offer headlines via `setPropertyCoinsOffer` alongside property occupancy overrides.
6. Check-in emits `wallet.credited` + `reservation.checked_in` → two toasts (capped at 5).
7. `legacy-soap` is a JDK HttpServer stub; JAX-WS + the anti-corruption adapter land in P7.
8. Observability is partial: OTel package + `otel-lgtm` profile exist; wiring/alerts land in P8.
9. Security workflows are deferred until the prototype freeze (P9), per build request.
10. **Resolved (Luxury Noir / R7 waves):** the bundled APK uses the runtime resolver (`packages/ui/src/runtime.ts`), defaults to `http://10.0.2.2:4001`, derives SSE on `:4010`, and uses `loginWithToken` + `Authorization: Bearer`. `verify-wiring.mjs` validates both cookie and bearer paths.
11. Product brand is **Heimdall**; internal scope `@resort/*`, DB `resort`, app id `com.resort.rewards` are retained deliberately.
12. **Resolved (R7 wave):** Full CRUD exists across team members (create/edit/suspend/delete), venues/events (create/edit/delete; staff host/edit), and resort properties (create/edit/archive/delete + coins/$1 & boost rate config).

### 8.7 Commands that reproduce the demo

```bash
pnpm docker:up && pnpm db:reset && pnpm db:seed && pnpm cdc:register
pnpm --filter @resort/workers start
pnpm --filter @resort/bff-web start
pnpm --filter @resort/bff-mobile start
pnpm --filter @resort/web-shell dev
pnpm --filter @resort/mfe-loyalty dev
pnpm --filter @resort/mfe-shows dev
pnpm --filter @resort/mfe-limits dev
```

Demo users (password `demo1234`): guests `guest@demo.resort` (Ava, 12,400/GOLD) and `vip@demo.resort` (Marcus, 4,145/SILVER); staff `staff@demo.resort` / `staff.riverbend@` / `staff.summit@`; property admins `padmin@demo.resort` / `padmin.riverbend@` / `padmin.summit@`; group admin `admin@demo.resort`. The login quick-access dropdown groups all nine.

### 8.8 Design system as built (Grainient Obsidian + shadcn/ui)

| Concern | Where | Notes |
| --- | --- | --- |
| Tokens & shadcn/ui | `packages/ui/src/tokens.ts`, `lib/utils.ts`, `components/ui/` | Flat obsidian `#08080A`, surface `#111116`, orange `#F97316`; no card blur; `cn` + `cva`, semantic CSS vars; primitives include `DropdownMenu` (portal listbox, keyboard) and `Skeleton`/`SkeletonText`/`SkeletonCard` |
| Background | `packages/ui/src/backgrounds/AmbientBackground.tsx` | Pure CSS layered radial/linear gradients + one slow compositor-only drift; `GrainientPattern` remains a deprecated alias; no canvas, no rAF, reduced-motion safe |
| Theme & Mark | `packages/ui/src/theme.tsx`, `BrandMark.tsx`, `apps/web-shell/public/{logo,icon}.svg` | `bootstrapTheme()`, `useTheme`, `ThemeToggle`; dark obsidian default, light mode supported |
| Runtime transport | `packages/ui/src/runtime.ts` | API base (stored → native bridge → emulator default), derived SSE base, bearer token |
| Role Shell | `apps/web-shell/src/shell/{Shell,nav,theme}.ts(x)`, `components/*`, `screens/*` | Role-isolated nav, `PropertyDashboardScreen`, `GroupDashboardScreen`, `PropertiesPanel`, `TeamPanel`, `EventsPanel`, `LogsPanel`, `PropertyPicker` with coins/$1 rates |
| MFE surfaces | `apps/mfe-*/` | Flat obsidian/orange surfaces, skeletons, no card blur across `Wallet`, `Book` (incl. `STAFF` Desk QR + Staff Events workspace), and `Limits` |
| Pass | `apps/mfe-shows/src/lib/qr.ts`, `components/PassMatrix.tsx`, `StaffCheckIn.tsx` | Real QR on a white quiet zone + signed one-time token + scan + arrivals roster |

The component architecture decision is `docs/adr/0002-shadcn-and-reactbits-ui.md`; current plans are `docs/18`/`docs/19` (historical: `docs/12`, `docs/15`, `docs/16`, `docs/17`).

### 8.9 Runtime transport (web + native)

| Situation | API base | Auth | SSE |
| --- | --- | --- | --- |
| Browser / PWA | `""` (same origin; Rspack proxy → `:4001`) | HttpOnly `session` cookie | `/events` (proxy → `:4010`) |
| Live APK (`CAP_SERVER_URL`) | `""` (loaded from the dev server) | cookie | `/events` on that origin |
| Bundled APK, emulator | `http://10.0.2.2:4001` (default) | `Authorization: Bearer` from `loginWithToken` | `http://10.0.2.2:4010/events` |
| Bundled APK, device | LAN origin set in Account → Connection | bearer | derived `:4010` |

The APK is built with `androidScheme: "http"`, `usesCleartextTraffic="true"` and
`network_security_config.xml` so the `http://localhost` WebView can reach the emulator host
without mixed-content blocking; production would terminate TLS at the edge.

### 8.10 iOS target (generated, not compiled)

`apps/mobile-capacitor/ios` is a real Capacitor 9 Xcode project (Swift Package Manager, no CocoaPods):
`@capacitor/ios@9.2.0`, product `App`, bundle id `com.resort.rewards`, display name Heimdall,
deployment target iOS 16. `pnpm --filter @resort/mobile cap:sync:ios` copies the same `www/`
shell+remotes bundle the APK uses; `build:ios` guards on macOS and runs `xcodebuild` for the
simulator. Generated and synced on Linux on 2026-12-13; **compile, signing and simulator run are
unverified** (no Xcode). `ios.contentInset: "never"` plus `viewport-fit=cover` /
`env(safe-area-inset-*)` makes the web layer own insets; iPhone is locked to portrait. `Info.plist`
adds local-network ATS, camera/photo and local-network usage strings. Runbook: `docs/IOS.md`.

The resolver lives in `packages/ui/src/runtime.ts`; every shell/MFE GraphQL transport calls
`apiUrl("/graphql")` and adds `authHeaders()`. `setRuntimeApiBase()` persists the override and
clears the derived SSE base so the pair cannot drift. `scripts/verify-wiring.mjs` proves both
paths against the live stack; `scripts/verify-mobile.mjs` proves 390×844 centring, fit, the 9-role
quick-access dropdown, role nav and centred modals. **Demo caveat:** the native bearer token lives in `localStorage`
because a cross-site cookie is not sent from the bundled WebView; a production build would keep
it in the Android Keystore and use a short-lived refresh token.

### 8.11 Read-through cache (as built)

`packages/core/src/cache` + `apps/bff-web/src/graphql/cache.ts` wrap six read surfaces:
`properties` (`v1:properties:group:<groupId>:{live|all}`), `shows:<propertyId>`,
`perks:<propertyId|global>`, `earnPreview`, `propertyEarnings` and `groupDashboard` (30 s catalog /
20 s analytics). The cache is fail-open, JSON-only, versioned and singleflighted per process.
`valkey-invalidator` deletes `v1:properties:*`, `v1:shows:*`, `v1:perks:*`, `v1:earn:*`,
`v1:analytics:*` plus the legacy tags on the matching domain event. `pnpm test:cache` proves
1 miss + 9 hits, a 690–721 ms CDC invalidation and a fresh post-invalidation miss; the full
evidence is `docs/CACHE-PROOF.md`.

### 8.12 Observability & alerts (as built)

`@resort/observability` initialises OTLP only when `OTEL_EXPORTER_OTLP_ENDPOINT` is set. bff-web,
bff-mobile and workers export HTTP, wallet, booking, limit, Kafka, SSE and cache metrics; the
outbox injects `traceparent` so worker `kafka.consume` spans link back to the request. Grafana
provisioning lives in `infra/grafana/provisioning` (RED + business dashboards, p95 and SSE alert
rules) and is mounted by the `observe` profile. `node scripts/observe-check.mjs` and
`scripts/observe-drill.mjs` provide repeatable evidence; runbook `docs/OBSERVABILITY.md`.

### 8.13 Security & legacy cage (as built)

`.github/workflows/security.yml` runs Semgrep, Gitleaks, Trivy, zizmor and CodeQL; `.coderabbit.yaml`
defines review rules. The local blocked-PR proof is the unmerged `security-demo/sql-injection`
branch and `docs/security/BLOCKED-PR.md` (Semgrep exits 1 on it). The legacy cage simulator
(`tools/legacy-cage` + `scripts/legacy-cage-server.mjs`) posts to
`POST /api/v1/legacy/game-play` on bff-mobile with `x-legacy-key`; one Postgres transaction applies
spend, a GAMING credit, a `gamesPlayed` count and `wallet.credited`/`game.play` outbox events.
Replays are idempotent on `x-idempotency-key`. Evidence: `docs/security/SCAN-REPORT.md`,
`.swarm/logs/2026-12-13-legacy.md`, and `docs/QR-PROOF.md` for the pass path.

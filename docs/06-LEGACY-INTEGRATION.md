# 06 — Legacy System Integration (rubric #10, theory)

The rubric sentence:

> *"Illustrate how your application integrates safely with an on-premise legacy
> system built on traditional Java/APIs that lacks cloud scalability or modern AI
> capabilities."*

Three graded words: **safely**, **on-premise**, **lacks cloud scale / lacks AI**.
Most submissions draw "API Gateway → Legacy API". That answers neither *safely*
nor *lacks AI*. This one does.

---

## 1. Legacy reality (state it, don't skip it)

| Dimension | Legacy system | Consequence for the design |
|---|---|---|
| Runtime | Java 8 / J2EE app server, on-prem, single data centre | No horizontal scale; the DB is the real bottleneck |
| Interface | SOAP/XML over HTTPS, plus a few proprietary TCP calls | No JSON, no streaming, no pagination, chatty |
| Data | Oracle / SQL Server, no logical replication slots exposed | CDC needs a different mechanism (LogMiner / CDC tables / vendor connector) |
| Auth | LDAP + WS-Security, per-service accounts | Token translation required, no OIDC |
| Change rate | Quarterly release train, change board | You cannot "just add an endpoint" |
| SLA | Business hours, 300 ms–2 s per call | Read amplification is dangerous |
| Blast radius | Billing / fulfilment | A bad write is a financial incident |

The design constraint that follows: **the legacy system must not see more load
than it sees today, and must never see a write it cannot reverse.**

---

## 2. Target architecture

```mermaid
flowchart TB
    subgraph Cloud["Cloud (multi-region)"]
        CDN["CDN + WAF"]
        BFF["BFF / domain services"]
        ADAPTER["legacy-adapter<br/>anti-corruption layer<br/>SOAP ⇄ JSON<br/>circuit breaker · bulkhead · cache"]
        MCP["MCP gateway<br/>policy · approvals · audit"]
        RP[("Redpanda")]
        PG[("Postgres<br/>read model")]
        FLAGS["Feature flags<br/>route % per capability"]
    end

    subgraph OnPrem["On-premise (DMZ)"]
        KONG["Kong / APISIX facade<br/>mTLS · rate limit · schema guard"]
        SOAP["Legacy Java / SOAP<br/>J2EE · Oracle"]
        CDC["CDC agent<br/>LogMiner / Debezium Oracle<br/>read-only, low-watermark"]
        TUN["Outbound-only tunnel<br/>(Cloudflare Tunnel / WireGuard)"]
    end

    CDN --> BFF --> ADAPTER
    BFF --> MCP --> ADAPTER
    BFF --> PG
    ADAPTER -->|mTLS, rate-limited| KONG --> SOAP
    SOAP --> CDC --> TUN --> RP
    RP --> PG
    FLAGS -.->|canary %| ADAPTER
    ADAPTER -.->|shadow reads| PG
```

Three properties worth pointing at on the slide:

1. **No inbound firewall rule.** The on-prem side dials out through a tunnel. That
   is the single most credible "safely" argument you can make to an enterprise
   panel.
2. **The adapter is the only thing that speaks SOAP.** Nothing else in the
   platform knows XML exists. That is the anti-corruption layer.
3. **Reads and writes take different paths.** Reads: CDC into the cloud read
   model. Writes: queued commands through the facade with idempotency keys.

---

## 3. The five integration patterns

| Concern | Pattern | Why |
|---|---|---|
| Replacing the monolith | **Strangler Fig** | Capability-by-capability cutover behind a facade; the legacy system shrinks instead of being rewritten |
| Isolating the legacy model | **Anti-Corruption Layer** | Translate SOAP/XML and legacy semantics into the domain model; prevents legacy concepts leaking into your code |
| Read path | **CDC + read model** | Zero added read load on the legacy DB; the cloud serves its own copy |
| Write path | **Idempotent command + saga/compensation** | No distributed transactions; every write is retryable and reversible |
| AI access | **MCP gateway with policy** | Agents get typed tools, not shell access to the mainframe |

Supporting patterns that belong on the same slide, named: **circuit breaker**,
**bulkhead**, **timeout + bounded retry with jitter**, **dead-letter queue**,
**backpressure**, **shadow reads**, **canary routing**, **feature flags**.

---

## 4. Read path — CDC instead of API hammering

```
Legacy DB ──► CDC agent (LogMiner / Oracle connector, read-only)
          ──► tunnel (outbound only)
          ──► Redpanda topic  legacy.customer.v1, legacy.invoice.v1
          ──► projector ──► Postgres read model
          ──► BFF serves it at < 40 ms
```

Why this is the right answer:

- **Load:** the legacy DB already writes its redo log; reading it adds ~2–5%
  overhead versus N× API calls.
- **Latency:** cloud reads stop depending on a 2-second SOAP call over a VPN.
- **Resilience:** if the tunnel drops, the cloud keeps serving the last known
  state with a `data_freshness` field — degraded, not down.
- **Safety:** strictly read-only. Nothing you do can corrupt the ledger.

Say the magic sentence: *"We never put a user request on the legacy system's
critical path."*

---

## 5. Write path — commands, not RPC

```mermaid
sequenceDiagram
    autonumber
    participant U as User
    participant A as legacy-adapter
    participant Q as Redpanda (commands)
    participant W as Command worker
    participant K as Kong facade
    participant L as Legacy SOAP

    U->>A: POST /commands/invoice/settle {idempotency-key}
    A->>A: validate + persist intent (status=accepted)
    A->>Q: produce legacy.cmd.invoice.settle.v1
    A-->>U: 202 Accepted + tracking id

    Q->>W: consume (at-least-once)
    W->>W: dedupe on idempotency-key
    W->>K: SOAP settle (mTLS, timeout 3s, circuit breaker)
    K->>L: legacy call (rate-limited, off-peak window)
    alt success
        L-->>W: ACK + legacy reference
        W->>Q: legacy.cmd.result.v1 {ok, ref}
        W->>A: update intent → settled
    else timeout / 5xx
        W->>Q: retry topic (exponential, max 5) → DLQ
        W->>A: update intent → needs_attention
    end
```

Properties to name out loud:

- **Idempotency key** end-to-end. At-least-once delivery is fine if the write is
  idempotent; that is the whole trick.
- **202 + tracking id**, not a blocking SOAP call. The UI polls or subscribes.
- **Bounded retry + DLQ + `needs_attention`** state. A failed write is visible,
  not lost.
- **Compensation**, not rollback: if the legacy side succeeded but the cloud
  commit failed, the saga issues a compensating command (`invoice.reverse`).
- **Rate limit at the facade**, sized to the legacy system's existing peak — the
  cloud must never be able to exceed it.

---

## 6. AI access — the MCP gateway

This is the part that answers "lacks modern AI capabilities", and it is where
most submissions have nothing.

| Layer | What it does |
|---|---|
| **Tool surface** | 3–5 typed tools, not a generic SQL/SOAP passthrough: `legacy.getCustomer`, `legacy.listInvoices`, `legacy.getShipmentStatus`, `legacy.createTicket` |
| **Policy** | Read-only by default. Mutating tools require an approval step with a human-in-the-loop prompt and a reason string |
| **Rate + budget** | Per-agent token budget, per-tool QPS, per-tenant quota |
| **Redaction** | PII stripped before the payload reaches the model; field allow-list per tool |
| **Audit** | Every tool call: who, what, arguments hash, result hash, latency, trace ID |
| **Grounding** | RAG over legacy manuals/schemas in `pgvector`, so the agent knows what the fields mean |
| **Fallback** | If the model is unavailable, the gateway degrades to a deterministic "search + form" flow |

The panel question you are inviting: *"How do you stop the agent from doing
something stupid?"* Answer in one breath:

> "Three layers: the tool surface is deliberately narrow — no generic execute; the
> gateway enforces read-only by default with human approval for mutations; and
> every call is rate-limited, redacted and audited with a trace ID. The agent
> cannot express an operation we did not define."

---

## 7. Migration roadmap (this is the slide that earns the point)

| Phase | Duration | What moves | Gate to proceed | Rollback |
|---|---|---|---|---|
| 0. Observe | 2 weeks | Nothing. CDC on, shadow reads, compare outputs | Read parity ≥ 99.9% for 7 days | Disable CDC |
| 1. Read APIs | 4 weeks | Customer, invoice, shipment read paths | p95 < 150 ms, error rate < 0.1%, zero legacy read increase | Flag back to SOAP |
| 2. Write-behind | 6 weeks | Low-risk writes (tickets, notes) via command channel | 1,000 commands, 0 duplicates, DLQ empty | Stop consumer, legacy unchanged |
| 3. Domain extraction | 8 weeks | Ownership of 2 bounded contexts; legacy becomes a system of record for the rest | Dual-run reconciliation for 30 days | Route back to facade |
| 4. Decommission | quarterly | Retire one legacy module at a time | No traffic for 30 days | Keep read replica 90 days |

Say the gate discipline out loud: **"every phase has a numeric exit criterion and
a named rollback. No phase is time-boxed into production."**

---

## 8. Safety matrix (put this on the slide)

| Risk | Control |
|---|---|
| Cloud outage takes down billing | Legacy keeps running; cloud is additive. No shared runtime. |
| Agent mutates financial data | Read-only tools; approval workflow; immutable audit |
| Retry storm on legacy | Token-bucket at facade + exponential backoff + circuit breaker |
| Partial write across systems | Outbox + saga + compensation; never 2PC |
| PII leaks to an LLM | Field allow-list + redaction at the gateway, before the model |
| VPN compromise | Outbound-only tunnel, mTLS, per-service identity, no shared credentials |
| Legacy schema change breaks the adapter | Contract tests against a recorded SOAP fixture; adapter versioned separately |
| Data residency | Legacy data stays on-prem; only derived, redacted fields replicate |

---

## 9. Panel Q&A — rehearse these five

**"Why not just call the SOAP API?"**
> "Because then every user request inherits a 2-second cross-VPN call and the
> legacy DB gets N× the read load it has today. CDC moves reads off the critical
> path at roughly the cost of reading a redo log that is already being written."

**"Why not use an ESB / MuleSoft?"**
> "An ESB centralises the translation but also centralises the failure domain and
> the licence. We need one adapter and five tools; a 200-line service with a
> circuit breaker is cheaper to reason about. If the estate grows to 40
> integrations, an ESB or a proper iPaaS becomes the right call — and the facade
> means we can adopt it without touching the domain services."

**"What if the legacy system can't expose CDC?"**
> "Then we fall back to a polling adapter with a high-watermark column and a
> 60-second cadence, and we accept staleness. The architecture does not change —
> only the freshness SLA does."

**"How do you guarantee no double-write?"**
> "We do not use distributed transactions. The intent is persisted with an
> idempotency key, the command is delivered at-least-once, and the legacy call is
> deduped by that key. If the cloud commit fails after the legacy success, the
> saga issues a compensating command. Worst case is a visible `needs_attention`
> record, never a silent double charge."

**"Where does the AI actually help?"**
> "Three places: natural-language access to legacy data through narrow tools, RAG
> over the legacy schema and manuals so support staff stop guessing field names,
> and anomaly detection on the CDC stream. Not autonomous writes."

---

## 10. What to build for the demo (the 40 seconds in B9)

1. `infra/legacy/soap-sim` — a tiny Java/Spring or Node SOAP service with two
   operations and a fixed WSDL. ~80 lines. It must be *slow* (artificial 300 ms)
   so the adapter's timeout/circuit breaker is visible.
2. `apps/legacy-adapter` — WSDL client, XML→JSON mapper, circuit breaker,
   cache-aside, one REST endpoint + one MCP tool.
3. A recorded `curl` showing: SOAP envelope in, JSON out, `x-adapter-cache: HIT`
   on the second call, and a forced failure showing the circuit breaker open.

That turns "theoretical" into "demonstrated", which is exactly the asymmetry to
exploit.

---

## 11. As built (2026-12-13) — what is real, what is still target

The design above is the target. Three working pieces exist in the repo:

| Piece | Where | What it does |
| --- | --- | --- |
| Cage game-play ingress | `apps/bff-mobile/src/api/routes/legacy.ts` → `POST /api/v1/legacy/game-play` | `x-legacy-key` auth (SHA-256 + `timingSafeEqual`), Zod body, one Postgres transaction records spend, credits GAMING points, increments `gamesPlayed` and writes `wallet.credited`/`game.play` to the outbox. `x-idempotency-key` replays the stored snapshot; wrong key → 401; blocked play → 409. |
| HTML cage simulator | `tools/legacy-cage/index.html` + `scripts/legacy-cage-server.mjs` (`:8095`) | Standalone page that posts real game-play events and renders points, games, spend, remaining and lock state. |
| SOAP stub + settler | `apps/legacy-soap` (`:8090`) + `apps/workers/src/consumers/legacy-settler.ts` | JDK `HttpServer` SOAP/XML stub (`getMemberBalance`, `postCompSettlement`); comp redemptions settle asynchronously with a 30 s circuit breaker and DLQ. |

Verified: a guest play credits points once, replay is byte-identical, the wallet/limit snapshot
updates, and the DB has exactly one GAMING ledger row. `pnpm legacy:cage` serves the page at
`:8095`; `curl` to `/api/v1/legacy/game-play` without the key returns an error.

**Still target design, not built:** a JSON⇄SOAP `legacy-adapter` service, a standalone
circuit-breaker/bulkhead module, legacy read-path CDC, and an MCP gateway. The SOAP stub is
deliberately a JDK server, not JAX-WS; do not claim a real WSDL. The simulator does not emit a
pass QR in this build. Present these as the target and show the working ingress/settler as the
proof that the integration path is exercised.

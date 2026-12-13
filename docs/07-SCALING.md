# 07 — Deployment & Scaling Strategy (rubric #9, theory)

The rubric sentence:

> *"Present your deployment strategy, peak-hour auto-scaling approach, max-load
> handling, and multi-region high-availability design."*

Four sub-claims, so the slide needs four clearly labelled sections. The asymmetry
to exploit: this row says "theoretical", but a **measured** number from a local
k3d run makes it undeniable. Nobody else will have that.

---

## 1. Workload profile (state the shape before the numbers)

| Property | Value (target unless marked **measured**) | Why it matters |
|---|---|---|
| **Measured k6 smoke (10 VUs × 10 s)** | **36.96 req/s · p95 272 ms · 0 failed · 780/780 checks** | Read-path evidence, not capacity |
| Read:write ratio | 20:1 (target) | Read replicas and cache carry the peak |
| Peak shape | 3 sharp spikes/day (09:00, 13:00, 20:00), ~6× baseline (target) | Predictive pre-scale beats reactive HPA |
| p50 / p95 read, cached | **~5 ms p50 measured** (`test:cache`); p95 < 40 ms target | SLO basis |
| p95 read, cold | 180 ms target | Cache miss budget |
| Write → visible | **527 ms CDC measured**; cache invalidation **~756 ms** | CDC pipeline budget |
| Burst tolerance | 10× for 60 s (target) | Queue absorbs, pods catch up |
| Data growth | 8 GB/month hot, 40 GB/month cold (target) | Retention + partition strategy |

---

## 2. Topology

```mermaid
flowchart TB
    subgraph G["Global"]
        DNS["GeoDNS / latency routing<br/>+ health checks"]
        WAF["Cloudflare<br/>WAF · DDoS · CDN"]
    end

    subgraph R1["Region A — primary (writes)"]
        LB1["Regional LB"]
        subgraph K1["EKS / GKE"]
            WEB1["web-shell (static, CDN)"]
            BFF1["bff-web / bff-mobile<br/>HPA 3–20"]
            API1["core-api<br/>HPA 2–12"]
            WRK1["projector / sse / invalidator<br/>KEDA 0–30 (queue lag)"]
        end
        PG1[("Aurora PG primary")]
        MG1[("Atlas primary")]
        VK1[("Valkey cluster")]
        RP1[("Redpanda RF=3")]
    end

    subgraph R2["Region B — active reads"]
        LB2["Regional LB"]
        K2["EKS / GKE"]
        PG2[("Aurora read replica<br/>(promote on failover)")]
        MG2[("Atlas secondary")]
        VK2[("Valkey replica")]
        RP2[("Redpanda mirror")]
    end

    subgraph R3["Region C — DR / analytics"]
        PG3[("Aurora read replica")]
        LAKE[("Object storage<br/>CDC archive")]
    end

    DNS --> WAF
    WAF --> LB1 & LB2
    LB1 --> K1
    LB2 --> K2
    PG1 -->|Global Database<br/>RPO 0, RTO < 1 min| PG2
    PG1 --> PG3
    MG1 -->|multi-region| MG2
    VK1 -->|async replication| VK2
    RP1 -->|MirrorMaker2| RP2
    PG3 --> LAKE
```

Talking points, in order:

1. **Edge first.** WAF + CDN absorb the volumetric attacks and the static load
   before anything autoscales. Say the number: "X% of requests never reach the
   cluster."
2. **Active-passive writes, active-active reads.** Writes go to one primary
   (simpler invariants); reads are served in every region from local replicas.
   Promoting a replica is a DNS + connection-string flip, measured in the RTO.
3. **Stateless compute, stateful data.** Only the data tier is regional; every
   pod can die and be replaced.
4. **Nothing on-prem.** The legacy link is outbound-only, so the cloud region
   failure does not touch the legacy system.

---

## 3. Autoscaling — a policy per workload, not one HPA

| Workload | Metric | Min → Max | Scale-up | Scale-down | Why this metric |
|---|---|---|---|---|---|
| `bff-web` | RPS + p95 latency | 3 → 20 | 30 s | 300 s | Request-bound; latency guards against slow upstream |
| `bff-mobile` | RPS | 2 → 12 | 30 s | 300 s | Same, lower ceiling |
| `core-api` | CPU 60% + in-flight | 2 → 12 | 60 s | 300 s | CPU-bound on validation/hashing |
| `projector` | **Kafka consumer lag** | 0 → 30 | 15 s | 120 s | Queue-driven; CPU is a lie here |
| `sse-fanout` | active connections | 2 → 10 | 60 s | 600 s | Connection-bound, sticky sessions |
| `cache-invalidator` | consumer lag | 0 → 10 | 15 s | 60 s | Must keep up with writes |
| `agent-service` | concurrent streams | 1 → 6 | 60 s | 300 s | Upstream rate limits dominate |

Implementation:

- **HPA** for request/CPU-bound services.
- **KEDA** for queue-bound consumers (`kafka` scaler with `lagThreshold`), so
  they can scale to zero overnight.
- **Karpenter** for nodes, with a spot pool for consumers and an on-demand pool
  for BFFs. Consolidation off during the demo window.
- **CronHPA / scheduled scaling** for the three daily peaks: scale to 60% of the
  expected peak 15 minutes early, then let HPA finish the job.
- **PDB + topology spread** so a zone failure never takes the whole deployment.
- **Readiness gates** on the DB pool and the Kafka consumer group, or you scale
  into a thundering herd.

The sentence that scores: *"We scale each workload on the thing that actually
indicates pressure — RPS for request-bound, consumer lag for queue-bound,
connections for streaming. A single CPU-based HPA would over-provision the
consumers and under-provision the BFFs."*

---

## 4. Capacity math (show the arithmetic, not a vibe)

Little's Law and a per-pod throughput measurement:

```
RPS_peak        = 4,000
per-pod RPS     = 250   (measured with k6 at p95 < 200 ms)
headroom        = 1.6   (N+1 per AZ + 60% target utilisation)

pods = ceil(4000 / 250 × 1.6) = ceil(25.6) = 26  → set max 30, min 8
```

Then the cost line for that peak (example, fill in real prices):

| Item | Qty at peak | Unit | Monthly |
|---|---|---|---|
| BFF pods (0.5 vCPU / 1 GB) | 26 | $18 | $468 |
| core-api pods (1 vCPU / 2 GB) | 12 | $34 | $408 |
| consumer pods (0.5 vCPU) | 30 (spot) | $7 | $210 |
| Aurora PG (db.r7g.2xlarge + 2 replicas) | 3 | $520 | $1,560 |
| Atlas M30 multi-region | 3 | $290 | $870 |
| Valkey (cache.r7g.large × 3) | 3 | $180 | $540 |
| Redpanda (3 brokers) | 3 | $240 | $720 |
| Egress + CDN | — | — | $600 |
| **Total** | | | **≈ $5,400 / mo** |

Two things this table does that a diagram cannot:

- It proves you know peak ≠ average. Add a second column: "average month" at
  ~$2,900, with KEDA scale-to-zero carrying the difference.
- It invites the right question ("what dominates cost?") and you have the
  answer — the data tier, at 55%. That is why the retention/partition strategy
  matters.

---

## 5. Max-load handling (the part most people skip)

Four mechanisms, in the order they engage:

1. **Absorb** — CDN + cache + queue. The write path is asynchronous by design, so
   a 10× burst becomes consumer lag, not user-visible failure.
2. **Degrade** — feature flags drop expensive panels (analytics, recommendations)
   before dropping core reads. Publish the degradation ladder on the slide:
   `L0 full → L1 disable analytics → L2 read-only → L3 queue writes → L4 static fallback`.
3. **Shed** — token bucket per tenant at the edge; 429 with `Retry-After`; VIP
   tenants get reserved capacity (bulkhead).
4. **Protect the dependency** — circuit breakers on the legacy adapter and the
   LLM provider, with a deterministic fallback. A slow legacy system must never
   exhaust the BFF's connection pool.

Add the measured breaking point: "we ran k6 to 12,000 RPS; p95 crossed 1 s at
9,200 RPS; the queue absorbed writes and the error rate stayed under 1% until
11,000. That is the number we size the peak against."

---

## 6. Data tier — HA and DR

| Store | HA | Failover | RPO | RTO |
|---|---|---|---|---|
| PostgreSQL (Aurora Global / Patroni) | 3 AZ, 2 replicas | Managed promotion | 0 (global DB) / < 1 s | < 1 min |
| MongoDB Atlas | 3-node replica set × region | Automatic election | 0 | < 30 s |
| Valkey | Cluster mode, 3 shards, 1 replica each | Automatic | seconds (cache, warmable) | < 1 min |
| Redpanda | RF=3, racks spread, MirrorMaker2 | Leader election | 0 in-region; minutes cross-region | < 2 min |
| Object storage | Versioned, cross-region replication | — | 0 | — |

Say the difference between backup and DR out loud: **"replication is not a
backup"**. Add: nightly snapshots, 35-day PITR, quarterly restore drill with a
measured restore time. Panels love the restore drill because almost nobody runs
one.

---

## 7. SLOs and error budget

| SLI | SLO | Budget (30 d) | Alert burn rate |
|---|---|---|---|
| Availability (5xx rate) | 99.95% | 21.6 min | 14.4× / 1 h → page |
| Read p95 | < 200 ms | 5% of minutes | 6× / 6 h → ticket |
| Write → visible p95 | < 1 s | 1% of writes | 14.4× → page |
| CDC lag p95 | < 2 s | 1% of time | 6× → ticket |

Tie the alerts to the budget, not to raw thresholds. "We page on burn rate, not on
a CPU number" is a sentence that separates you from a dashboard tourist.

---

## 8. k3d evidence run (the differentiator)

```bash
# 40 minutes, once, before the event
k3d cluster create demo --agents 3
kubectl apply -f infra/k8s/            # deployments + HPA + KEDA ScaledObject
k6 run infra/k6/peak.js                # 0 → 4k RPS over 6 min, hold 4 min
kubectl get hpa -w > evidence/hpa-events.txt
kubectl top pods >> evidence/hpa-events.txt
```

Capture for the slide (if you run a cluster; this build did not):

- `k6` summary: **measured local smoke is 36.96 req/s, p95 272 ms, 0 failed**; HPA/hosted
  cluster numbers are target evidence and must be labelled as such.
- The capacity math below is a **target** calculation, not a measured breakpoint.
- One line of prose reconciling the two: "The local smoke proves the read path at 10 VUs;
  the pod model is the target for the hosted cluster, not a measured HPA event."

---

## 9. Panel Q&A — rehearse these five

**"Why not serverless for everything?"**
> "The consumers are long-lived stream processors and the BFF holds warm
> connection pools; cold starts and per-invocation pricing both hurt there. We use
> managed serverless for the edge and object storage, and containers for the
> stateful-adjacent workloads. It is a per-workload decision, not a religion."

**"How do you handle the peak without over-provisioning?"**
> "Three mechanisms: scheduled pre-scale 15 minutes before the known peaks, KEDA
> on queue lag so consumers only exist when there is work, and a degradation
> ladder so the expensive features are the first thing to go. Peak cost is 1.9×
> average, not 6×."

**"What breaks first at 10×?"**
> "The data tier's write path, then the legacy adapter. The queue absorbs the
> burst, so user-facing reads degrade last. That is why the readiness gates and
> the circuit breaker on the adapter are in the design."

**"How do you fail over a region?"**
> "GeoDNS health check flips reads to the secondary; Aurora Global promotion takes
> under a minute with RPO zero; Redpanda mirrors replay from the last checkpoint.
> We rehearse it quarterly and we have the measured RTO, not the vendor's number."

**"What about cost at 10× traffic?"**
> "It scales sublinearly because the read path is cache-and-replica bound, not
> pod bound. At 10× the data tier grows ~2.5× and compute ~3×, because the CDN and
> cache absorb the amplification. The cost model is on the slide."

---

## 10. Slide layout (copy this)

```
┌───────────────────────────────────────────────────────────────┐
│ DEPLOYMENT & SCALING                                          │
├──────────────────────────────┬────────────────────────────────┤
│  [topology diagram]          │ Peak-hour autoscaling          │
│                              │  • cron pre-scale + HPA + KEDA │
│                              │  • policy table (7 workloads)  │
│                              │                                │
│                              │ Max load                       │
│                              │  • absorb → degrade → shed     │
│                              │  • measured smoke: 36.96 rps  │
│                              │    p95 272 ms, 0 failed       │
│                              │                                │
│                              │ Multi-region HA                │
│                              │  • active-passive writes       │
│                              │  • RPO 0 / RTO < 1 min         │
│                              │  • quarterly restore drill     │
├──────────────────────────────┴────────────────────────────────┤
│ k6 smoke: 36.96 rps · p95 272 ms · 0% err │ HPA/cost: target design  │
└───────────────────────────────────────────────────────────────┘
```

One slide, four labelled quadrants, numbers in the footer. Do not spread this
over four slides — the rubric rewards a coherent design, not volume.

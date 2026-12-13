# 05 — Demo Script (current build)

> **Status:** rewritten 2026-12-13 against the running build. The old draft described a
> different app (Expo/iOS, two remotes, delta sync, a Valkey cache that did not exist, SigNoz,
> security gates and a legacy adapter that were not implemented). Do not use it.
>
> **Format:** deck first, then live app; one voice; 15 minutes. The rubric is ten 10-point
> claims, so the deck has one slide per row and the live demo proves the product.
>
> **Evidence owners:** `PROGRESS.md`, `ARCHITECTURE.md` §8, `docs/CACHE-PROOF.md`,
> `docs/PERF-PROOF.md`, `docs/OBSERVABILITY.md`, `docs/security/SCAN-REPORT.md`,
> `docs/14-FEATURE-COMPLETION-PLAN.md`, `docs/state/RUBRIC-CHECK-2026-12-13.md`.

---

## Recording setup

| Item | Setting |
| --- | --- |
| Resolution / fps | 1920×1080, 30 fps |
| Voice | USB/headset, −12 dB peaks, no music over speech |
| Browser | one window, no extensions, bookmarks hidden, zoom 110% |
| Terminal | 18 pt, dark, no transparency |
| Tabs pre-opened | app `:3000`, GraphiQL `:4001/graphql`, Scalar `:4002/docs`, Redpanda `:8080`, Grafana `:3005`, legacy cage `:8095`, GitHub/security report, deck |
| Notifications | Do Not Disturb, phone silent |
| Recorder | OBS: deck / app / terminal / Grafana scenes |

Record segment by segment. Reset the seed before the final take:
`pnpm db:reset && pnpm db:seed`.

---

## Part A — Deck walkthrough (≈8:00)

Lead with the **claim**, then point at the **artifact**. Do not read the slide.

| Time | Slide | Say | Show |
| --- | --- | --- | --- |
| 0:00 | **0. Cold open** | "Heimdall is one resort product across web, Android and a generated iOS target: three micro-frontends, two BFFs, Postgres + Mongo, a CDC spine, a read-through cache, security scans and Grafana alerts. Every claim has a command." | Architecture map |
| 0:30 | **1. Problem & scope** | "Guests do not know their points or perks, and operators need self-set spend/time limits. The domain is loyalty, booking and responsible play — not a generic CRUD app." | Brief → domain nouns |
| 1:05 | **2. Cross-platform** | "One React/TS codebase: web shell + three federated remotes, a verified Android APK, and a generated Capacitor iOS Xcode target. Shared UI/domain packages; platform code only for camera, biometrics and storage." | Phone + desktop side by side; APK; iOS project tree. Say **iOS target generated, not compiled** unless you have a Mac run. |
| 2:00 | **3. MFE + BFF** | "Three remotes load at runtime from `remoteEntry.js`; the shell survives a dead remote with an error boundary. Two BFFs because the clients differ: cookie/GraphQL on web, bearer/REST/OpenAPI on mobile." | Network tab: `:3001–:3003`, shell `:3000`; two `/healthz`; remote fallback |
| 2:50 | **4. API protocol** | "GraphQL Yoga/Pothos with DataLoader and a persisted-query plugin; REST OpenAPI 3.1 with Scalar and Zod at the boundary. Structured contracts, stable error codes." | GraphiQL + Scalar; one persisted hash |
| 3:35 | **5. Caching** | "This is a real read-through cache, not just an invalidator: six catalogue/analytics surfaces in Valkey, 30/20 s TTLs, singleflight, fail-open. A property update deletes the key through CDC in under a second." | `pnpm test:cache` output: 1 miss + 9 hits, ~756 ms invalidation, next read miss; `docs/CACHE-PROOF.md` |
| 4:25 | **6. Polyglot** | "Postgres owns money, limits and the outbox; Mongo owns the append-only event log read by the audit and analytics surfaces. The projector is idempotent on `eventId`; there is no dual write." | `psql` wallet/ledger; `mongosh` `resort_event_logs`; audit panel |
| 5:10 | **7. Streaming + CDC** | "One transaction writes the state change and the outbox row. Debezium reads the WAL, Redpanda fans out to five consumers: invalidate cache, project Mongo, push SSE, settle legacy, count metrics. The smoke is 3/3 hops at ~527 ms." | `pnpm cdc:smoke`; Redpanda topic; live occupancy toast |
| 6:00 | **8. Security** | "Five scan jobs — Semgrep with ten repo rules, Gitleaks, Trivy, zizmor, CodeQL — plus CodeRabbit config. Locally: zero blocking findings. The blocked branch is `security-demo/sql-injection`." | `docs/security/SCAN-REPORT.md`; local Semgrep output on the branch. **Do not claim a GitHub PR** unless pushed. |
| 6:45 | **9. Observability** | "OTel traces and metrics from both BFFs and workers; HTTP spans, Kafka consumer spans with producer links from the outbox `traceparent`, two Grafana dashboards and two alert rules. Both alerts were fired on demand." | Grafana `:3005` RED/business; Tempo trace; alert state; `observe-check` 34 PASS |
| 7:30 | **10. Scaling + legacy** | "The AWS/HPA/KEDA design is the target; the measured part is a k6 read-path smoke at p95 ~272 ms. On legacy, the cage simulator posts a real game-play event into one idempotent Postgres transaction; the JSON⇄SOAP adapter and MCP gateway remain target design." | k6 summary; topology slide; legacy cage `:8095` response |
| 8:00 | **Handoff** | "Now the application, live, in the same order as the rubric." | Cut to app |

**Never cut:** the cache proof, the QR/limit flow, the live CDC/SSE change, or the honest
security/observability evidence.

---

## Part B — Live application (≈6:30)

### B1. Guest: home, rate and wallet (0:50)

1. Sign in as `guest@demo.resort` (Gold, 12,400 pts).
2. Tap the property pill: Palm Cove Goa / Godavari Grand Hyderabad / Himalayan Crest Manali,
   each with **coins/₹1**, occupancy, status and offer.
3. Home: points, tier bar, next booking, limits strip.
4. Wallet: hero, perks, ledger, "how points work".

**Say:** "The rate the guest sees is the rate the quote uses; the tier bonus and occupancy boost
are itemised before the commit."

### B2. Book, QR and offline pass (1:10)

1. Book → *Sunset Ragas* → seats → **Book seats**.
2. Confirmation shows the real QR with a signed `hd1:` payload and the frozen earn breakdown.
3. Passes segment: the same pass; disconnect the network → the pass still renders; reconnect.
4. Bookings → cancel one; the offline pass is removed.

**Say:** "The pass is a signed one-time token bound to reservation, member and property; replay,
tamper and cross-property are rejected server-side."

### B3. Limits, top-up and the server lock (1:00)

1. Limits tab: seeded ₹500 cap, ₹185 spent, 90-minute timer.
2. Before the lock, **Spend simulator → Wallet top-up** → add ₹25; show the cash balance.
3. Simulate spend past the cap (₹250 twice → ₹685). The server sets `locked=true`; the banner
   appears and the top-up input disables.
4. Raise the cap: the lock remains until support resets it.

**Say:** "The lock is written inside the spend transaction, so the numbers and the lock cannot
drift. The top-up re-checks the same group-wide row."

### B4. Staff: Desk and Events (0:50)

1. Sign in as `staff@demo.resort`; only **Desk** and **Events**.
2. Desk: arrivals roster + **Scan pass**; scan the guest QR (or manual id), verdict credits the
   frozen quote; replay says already checked in.
3. Events: host/edit an event; guests list; check in an attendee.

**Say:** "Role workspaces, not hidden tabs: staff cannot reach a guest wallet or an admin console."

### B5. Property admin dashboard (0:50)

1. `padmin@demo.resort`: Dashboard KPI tiles, revenue by venue, earn rate, occupancy override,
   recent activity.
2. Team: create/edit/suspend/delete staff; Events: edit/delete venue with guards; Logs: audit.
3. Change occupancy 32 → 80 in one window; the guest's ×3 pill disappears live in the other.

**Say:** "Occupancy → outbox → Debezium → Redpanda → SSE → query invalidation. No polling."

### B6. Group admin and the low-revenue boost (0:50)

1. `admin@demo.resort`: Overview totals, per-property share, **Himalayan Crest Manali** flagged
   **Low Revenue**.
2. Boost coins/₹1 + multiplier + offer title; return to the guest picker and show the new rate.
3. Properties: edit/pause/archive; a property with history must be archived, not deleted.

**Say:** "The offer is a real write to the earn rules and `property_metrics`; the guest quote picks
it up on the next read."

### B7. Proofs in the terminal (0:50)

```bash
pnpm test:cache
pnpm cdc:smoke
pnpm security:scan
pnpm observe:up && node scripts/observe-check.mjs
pnpm k6:smoke
pnpm legacy:cage      # :8095, play one hand
```

Show the cache miss/hit/invalidation, the 3/3 CDC hops, the zero-finding scan summary, the
Grafana dashboards / alert state, the k6 p95, and the cage response (points, games, spend,
remaining).

---

## Honest claim boundaries

Say this if asked; it builds more trust than overclaiming.

| Topic | Say |
| --- | --- |
| iOS | "Target generated and typechecked; compile/simulator needs macOS. Web/PWA and Android are verified." |
| Security CI | "Workflows and local scans are in the repo and pass; there is no remote, so no GitHub PR/branch-protection run is claimed." |
| Cache | "Read-through Valkey with CDC invalidation and measured hit/miss; no `x-cache` header yet." |
| Observability | "Two dashboards and two alerts, both fired on demand; Sentry is not installed. Async uses producer links, not one parent span." |
| k6 | "Read-path smoke at 10 VUs; HPA/KEDA sizing and the cost model are target design." |
| Legacy | "Cage ingress + simulator + idempotent transaction are built; the JSON⇄SOAP adapter, circuit breaker and MCP gateway are target design." |
| MFE deploy | "Runtime composition is real; the production PWA/APK assembles remotes same-origin." |
| Pace Coach / agent | "Not built; the rubric does not require them." |

---

## Failure playbook

| Failure | Do | Say |
| --- | --- | --- |
| Worker/broker down | Show the recorded `cdc:smoke`/SSE clip, then the fallback | "The event spine is down; here is the recorded proof and the fallback path." |
| Remote 404 | Let the shell show the error-boundary skeleton | "This is the failure mode I designed for." |
| Alert does not fire | Use `observe-drill.mjs` / show the captured firing state | "I recorded this firing on demand." |
| Emulator unavailable | Show the APK artifact + earlier device capture | "Native is on the device here; the build and wiring are verified." |
| Security scanner unavailable | Show `docs/security/SCAN-REPORT.md` and the local summary | "Docker was unavailable here; the pinned local run is in the report." |

Never debug live. Narrate the fallback and move on.

---

## Post-production

- [ ] 1080p, audio normalised, no music over speech
- [ ] Deck PDF with fonts embedded; chapters at deck/demo
- [ ] Video description maps every rubric row to a timestamp
- [ ] README links the video and deck
- [ ] Reset the seed and remove test accounts before the final take

# Heimdall — Feature & Rubric Audit

**Updated:** 2026-12-13 (IST) · **HEAD:** `1e793bc` + working tree
**Scope:** every user-facing feature in the current build, then the ten 10-point rubric rows
against the code that actually runs.
**Method:** read the current source, ran the live stack and the gates below. Claims in
`README.md` / `ARCHITECTURE.md` were treated as hypotheses, not evidence.

---

## 0. Bottom line

The **product** is substantially ahead of the first prototype: role-isolated workspaces,
property/group analytics, coins-per-dollar offers, team/property/venue CRUD, audit logs, real QR
passes, stored-value top-ups, biometric step-up, and a wired Android transport.

The **rubric coverage is uneven**. Four rows are not backed by working artifacts:

| Rubric row | Reality |
| --- | --- |
| **#4 Caching** | No server-side cache exists. ETag/304 and a Valkey *invalidator* exist, but no code ever **writes** cache keys. |
| **#7 Code review + security scans** | `.github/workflows/ci.yml` runs typecheck/lint/test only. No Semgrep/Gitleaks/Trivy/CodeQL/CodeRabbit; no planted PR. |
| **#8 Observability + alerting** | Pino logs + an OTel tracer init in `bff-web`. No dashboards, no alerts, no trace propagation through CDC/Kafka, no runbooks. |
| **#10 Legacy** | Strong theory doc + a SOAP simulator + an async settler. No JSON⇄SOAP adapter, circuit breaker, read-path CDC, or MCP gateway that the docs describe. |

Two more are partial: **#1** has web + Android but no iOS target; **#9** is a strong theory doc
but has no measured k6/HPA evidence.

**Indicative score today: ~60–70 / 100.** It is subjective, but the pattern is clear: rows
2/3/5/6 are strong; rows 4/7/8 are the points left on the table; 9/10 can be defended as theory
but should stop overclaiming artifacts.

**Fastest path to ~85+:** a real read-through cache with hit/miss evidence, the four security
scans plus one blocked PR, and one end-to-end trace + two firing alerts. Details in §4.

---

## 1. Features that work right now

Verified by source + live smoke runs (counts in §5).

### Guest (`GUEST`)

| Area | What works |
| --- | --- |
| Entry | Email/password login, public sign-up with auto-login, bearer `loginWithToken`, four quick-access accounts, demo password `demo1234` |
| Home | Points/tier balance, tier progress, effective **coins/$1**, live offer badge, next booking, group-wide limits strip, property picker |
| Wallet | Hero balance, tier progress, perks, redeem with biometric/WebAuthn step-up, ledger teaser + full ledger, "how points work" |
| Book | Property-filtered venues, kind filters, seat stepper, earn preview (base/tier/boost/threshold), booking, signed QR pass, offline passes, cancel, sold-out handling |
| Limits | Daily cap, session timer, spend meter, spend simulator, real stored-value top-up, server lock at cap, step-up on limit save, top-up guard |
| Account | Display-name edit, self password change, theme, property switcher, connection probe (native) |
| Offline/PWA | Manifest, service worker, offline pass storage, SSE reconnect, resume invalidation |

### Staff (`STAFF`)

| Area | What works |
| --- | --- |
| Desk | Camera QR scan (native bridge on APK / `BarcodeDetector` / still capture), manual reservation-id check-in, verdicts (`credited`, `already checked in`, `pass_invalid`, `pass_expired`, forbidden), property arrivals roster |
| Events | Host a new event at the assigned property, edit own-property venues, view attendees and check them in |
| Scope | No guest Wallet/Book/Limits; cross-property writes rejected |

### Property Admin (`PROPERTY_ADMIN`)

| Area | What works |
| --- | --- |
| Dashboard | Gross/checked-in revenue, bookings, points issued, active staff, upcoming events, revenue by venue kind, earn rate, occupancy override, recent activity |
| Team | Property-scoped create/edit/suspend/reactivate/**soft delete**, password reset, no self/group-admin target |
| Events | Property-scoped create/edit/delete, capacity guard, delete refused while reservations exist |
| Logs | Property-scoped audit trail (Postgres outbox + Mongo event log) |

### Group Admin (`GROUP_ADMIN`)

| Area | What works |
| --- | --- |
| Overview | Group revenue, bookings, points issued, active properties, average revenue, per-property share, **Low Revenue** flag, inline **coins/$1 + boost + offer title** override |
| Properties | Create, edit, pause, archive/restore, delete (guarded), base coins/$1, offer title |
| Team | Cross-property team administration (same CRUD) |
| Logs | Group or property-filtered audit trail |

### Platform

- **Web:** shell + 3 federated remotes (`mfe-loyalty`, `mfe-shows`, `mfe-limits`), runtime
  `remoteEntry.js`, singleton React/Query, remote error boundaries.
- **BFFs:** `bff-web` GraphQL (Yoga + Pothos + DataLoader + persisted-query plugin) and
  `bff-mobile` REST (OpenAPI 3.1 + Scalar + ETag + staff routes).
- **Data:** Postgres 18 (wallet/ledger/bookings/limits/properties/outbox), Mongo 8
  (`resort_event_logs`, read by the audit/analytics API), Valkey 9 (invalidation consumer only),
  Redpanda + Debezium.
- **Async:** transactional outbox → Debezium → Redpanda → 4 consumers (cache invalidator, Mongo
  projector, SSE fan-out, legacy settler) + DLQ.
- **Mobile:** Capacitor Android APK; native camera plugin, `BiometricBridge`, bearer login, CORS,
  runtime server override, cleartext network-security config for dev.
- **UI:** shadcn primitives, obsidian/glass system, WebGL2 Grainient background, centered modals,
  light/dark, role-specific tabs, responsive rail/tab bar.

### Not built (do not claim)

iOS native target · email-based forgot-password · card payments · push notifications ·
multi-currency · Pace Coach forecast · agent/MCP concierge · real JAX-WS service ·
observability dashboards/alerts · security-scanning workflows · separate MFE production deploy.

---

## 2. Rubric matrix (10 × 10 points)

| # | Rubric | Status | Indicative | Evidence | Gap / action |
| --- | --- | --- | --- | --- | --- |
| 1 | Cross-platform front end | 🟡 Partial | 7 | Single React/TS codebase; web shell + PWA; Capacitor Android APK; shared `packages/ui`/`packages/domain`; `verify:wiring` 19/19 | No `ios/` target, no iOS simulator footage. Add a Capacitor iOS target or show the PWA installed on iOS; never claim three native builds. |
| 2 | MFE + BFF | ✅ Strong | 9 | 3 remotes on 3001–3003 served as `remoteEntry.js` (HTTP 200); shell imports at runtime; two BFFs with different auth/contracts; role-isolated workspaces | Production build copies remotes into `/remotes/*` on one origin, so "independent deploy URL" is dev-only. Show the dev origins; add per-remote CI/deploy if claiming independent release. |
| 3 | BFF API protocol | ✅ Strong | 10 | GraphQL Yoga/Pothos + DataLoader + persisted-query plugin; REST OpenAPI 3.1 + Scalar; Zod validation; stable error codes | Persisted-query strict mode is off and the registry is only 4 old operations. Turn strict on for the demo or present GraphQL as the contract (not APQ). |
| 4 | Caching | 🔴 At risk | 4–5 | TanStack Query client cache with SSE invalidation; mobile catalog `ETag`/304 (`private, max-age=0`); Valkey invalidator deletes `wallet:*`, `ledger:*`, `limits:*`, `shows:*` | **No server-side cache.** No BFF reads/writes Valkey; invalidation runs against keys no producer creates; no hit/miss or p50/p95. Build a Valkey cache-aside for wallet/ledger/properties/shows/limits, add `x-cache`, counters, stampede lock, and a live miss→hit→invalidate demo. Client cache alone will not survive a "show me the hit ratio" question. |
| 5 | Polyglot persistence | ✅ Strong | 9 | Postgres = invariants/transactions/outbox; Mongo = event log (`resort_event_logs`, 2.5k docs) read by audit/analytics; outbox→projector, no dual write | Guest preferences are not stored in Mongo (brief mentions them). Add a small preferences document or state that event logs are the NoSQL use case. |
| 6 | Event streaming + CDC | ✅ Strong | 9 | Outbox → Debezium → Redpanda; 4 consumers; SSE; DLQ; `cdc:smoke` 3/3 warm **657 ms** (cold 1149 ms); UI live occupancy proof | Warm latency is >500 ms; cold start exceeds the 1 s smoke threshold. Tune Debezium/heartbeat or claim <1 s; warm the pipeline before recording. |
| 7 | Code review + security scans | 🔴 At risk | 1 | Only `.github/workflows/ci.yml`: install, typecheck, lint, test | Add Semgrep + Gitleaks + Trivy (and CodeQL or zizmor), required checks, branch protection, and one planted-vulnerability PR. This is a full 10-point row. |
| 8 | Observability + alerting | 🟡 Partial | 3–4 | Pino JSON logger; OTel NodeSDK + HTTP instrumentation in both BFFs; optional `grafana/otel-lgtm` profile | No dashboards, alerts, runbooks, business metrics, Kafka/worker spans, or trace propagation. Add `traceparent` through outbox/Kafka, instrument core/workers/SSE, provision one dashboard + 2–4 alerts, demo a killed consumer. |
| 9 | Deployment + scaling (theory) | 🟡 Partial | 6–7 | `docs/07-SCALING.md`: topology, per-workload HPA/KEDA, capacity math, cost table, multi-region/RPO/RTO; architecture diagram | Numbers are placeholders ("fill in from k6"); no k6/HPA artifact; doc names services that do not exist (`core-api`, `agent-service`, KEDA). Label as target design and add one measured k6 p95 or a stack-derived number. |
| 10 | Legacy integration (theory) | 🟡 Partial | 5–6 | `docs/06`: ACL, strangler, outbound tunnel, CDC read path, idempotent writes, MCP policy; working JDK SOAP simulator + async `legacy-settler` with DLQ | No JSON⇄SOAP adapter service, circuit breaker/bulkhead/cache, legacy read-path CDC, or MCP gateway. Add a minimal adapter + one read-only MCP tool, or trim the claims and demo the simulator + settler honestly. |

**Indicative total:** ~60–70/100. Rows 4, 7, 8 account for most of the missing points; 1/9/10 are
evidence gaps rather than product failures.

---

## 3. Claim vs code (what not to say on camera)

| Claim in docs/README | Code reality |
| --- | --- |
| "Valkey 9 tag-evicted by CDC" cache layer | Only an **invalidator**; no cache-aside reads or writes. |
| "MongoDB … preferences/event log" | Event log only; no preference document path. |
| "OpenTelemetry + pino → otel-lgtm + Sentry RUM" | OTel init in both BFFs; no Sentry package, no dashboards/alerts. |
| "Semgrep · Gitleaks · Trivy · zizmor · CodeRabbit" | Deferred; only basic CI exists. |
| "AWS target deck … `k6` evidence" | `docs/07` theory + placeholders; no k6 run. |
| "Anti-corruption layer + … MCP gateway" | Theory doc + SOAP simulator + settler worker; no adapter/MCP. |
| "Web, iOS, Android" | Web + Android; no iOS target. |
| "19 wiring checks" | **True** — `pnpm verify:wiring` 19/19. |
| Role-isolated workspaces, coins/$1, analytics, CRUD, QR, top-up, biometric | **True** — verified by tests and UI smokes. |

The docs are strongest where they describe the domain and event spine; they are weakest where
they describe ops/security and the legacy adapter as if they were finished.

---

## 4. Points-first plan

Ordered by points per hour.

1. **Cache layer (row 4, 10 pts, ~3–4 h).** Add Valkey cache-aside in `bff-web` for `wallet`,
   `ledger`, `properties`, `shows`, `limits`; versioned keys; TTL; single-flight lock; `x-cache:
   HIT|MISS`; counters; invalidate on the existing CDC events. Demo: miss → hit (same payload,
   lower latency) → admin mutation → next read MISS with fresh data. Without this, the
   invalidation consumer is architecture theater.
2. **Security CI (row 7, 10 pts, ~2 h).** Add workflows for Semgrep, Gitleaks, Trivy, and
   CodeQL or zizmor; make them required; add branch protection; open one PR with a planted secret
   + SQLi and show all checks red + merge blocked. Pre-open the PR for the recording.
3. **Observability (row 8, 10 pts, ~3 h).** Propagate `traceparent` from HTTP → outbox → Kafka
   headers → workers → SSE; instrument core DB calls and consumers; provision one Grafana
   dashboard (p95, CDC lag, SSE clients, DLQ depth) and 2–4 alerts with runbook links; demo
   `docker stop projector` → alert. This also makes row 6's latency claim defensible.
4. **iOS evidence (row 1, ~1 h if macOS available).** `npx cap add ios`, run the same shell in a
   simulator, capture one screen. If no Mac, show the installed PWA on an iPhone/iPad and say
   "web + PWA on iOS; native Android verified" — honest and still visual.
5. **Legacy adapter (row 10, ~2 h).** A small `legacy-adapter` service that wraps the SOAP
   simulator with JSON in/out, timeout + circuit breaker, and one read-only MCP-style tool. Or
   remove the MCP/adapter claims from the deck and show the simulator + settler + DLQ replay.
6. **Scaling evidence (row 9, ~1 h).** Run a 60-second k6 smoke against the BFFs, put p50/p95 on
   the slide, and replace the placeholder capacity numbers. If no k6, derive the numbers from
   measured per-pod throughput and label them as estimates.
7. **MFE independent deploy (row 2, ~1 h).** Add a remote manifest with per-remote URLs and a
   separate build artifact, or explicitly say "runtime composition; production assembly is
   same-origin for the PWA/APK". Show the dev origins in the network panel.
8. **Mongo preferences (row 5, ~30 min).** Persist one real preference document (e.g. preferred
   property/venue) and read it in Home; this turns "event log" into "guest preferences + event
   log" exactly as the brief words it.

---

## 5. Verification log

Run on 2026-12-13 IST against the live stack.

| Command | Result |
| --- | --- |
| `pnpm verify:wiring` | **19/19** — BFF health, CORS, cookie login, bearer for all 9 demo accounts, SSE, shell + 3 remotes |
| `pnpm smoke:features` | **30/30** — signup, top-up/replay/guard, team scope/suspend, staff event, venue, booking, check-in |
| `pnpm smoke:admin` | **14/14** — property dashboard, team create/edit/delete, venue create/edit/delete, profile/password, group overview/low-revenue/properties |
| `pnpm smoke:ui` | **37/37** — guest, signup, guest top-up/lock, staff Desk/Events, property Dashboard/Team/Logs, group Overview |
| `pnpm smoke:api` | **11/11** — web/mobile health, PWA, login, wallet 12,400/GOLD, properties, bearer, SSE |
| `pnpm cdc:smoke` | **3/3** warm (657 ms); cold run 1149 ms exceeded the 1 s threshold |
| `pnpm test` (fresh, no cache) | core **103**, bff-web **83**, bff-mobile **9**, workers **4**, web-shell **4**, mfe-loyalty **11**, mfe-shows **6**, mfe-limits **6**, mobile **3** — **229** tests, all green |
| Mongo | `resort.resort_event_logs` = **2,516** docs; latest `limit.locked`, `show.created/updated` |
| Remotes | `:3001/:3002/:3003/remoteEntry.js` = HTTP 200 (~1.08 MB each) |
| iOS | no `apps/mobile-capacitor/ios` target |
| Security config | only `.github/workflows/ci.yml`; no Semgrep/Gitleaks/Trivy/CodeQL/CodeRabbit files |
| Observability | `grafana/otel-lgtm` profile defined; no dashboards/alerts provisioned |
| k6 | no k6 scripts/artifacts |

**Live seed:** 3 properties, **9 seeded accounts** (2 guests, 3 staff, 3 property admins, 1
group admin: `guest`, `vip`, `staff`, `staff.riverbend`, `staff.summit`, `padmin`,
`padmin.riverbend`, `padmin.summit`, `admin`), 7 venues, 3 perks, 7 ledger rows, 6 reservations.
`vip@demo.resort` is new (SILVER, 4,145 pts, booking history) and drives the admin dashboards;
Summit's $180 gross is the seeded **Low Revenue** flag.

---

## 6. Recommended demo framing

- Lead with the **working product**: role workspaces → coins/$1 → booking + QR → check-in →
  limits/top-up → property dashboard → group low-revenue boost.
- For rows 4/7/8, either build the artifact or **scope the claim**: "the invalidator is wired;
  the cache read path is the next step" is better than showing a dashboard that does not exist.
- For rows 9/10, say "target design" and show the real simulator/settler. The rubric calls them
  theoretical; honesty is cheaper than a panel question you cannot answer.
- Do not cut the CDC demo, the blocked PR (once built), the alert (once built), or the QR/limit
  flow.

# Rubric check — Heimdall (Brief #06)

**Date:** 2026-12-13, 03:30 IST · **Lane:** K1 (independent, read-only) · **Checker:** DeepSeek V4.1 Flash
**Tree:** `649699f` + 186 uncommitted/untracked paths (all plan-18/19 lanes are still working-tree changes).
**Stack:** docker compose (postgres, mongo, valkey, redpanda, debezium, console, otel-lgtm) + 7 app
processes restarted from the current tree at 03:15 IST with
`OTEL_EXPORTER_OTLP_ENDPOINT=http://localhost:4318` and `OBSERVE_FAULT_ENABLED=true`.
**Database:** `pnpm db:reset && pnpm db:seed` immediately before the gates; reseeded again after every
mutating suite and at the end. Final state: guest `12,400` points, 7 seed outbox rows, 1 seeded GAMING
ledger row, 3 properties (INR), 9 accounts.

**Method:** read the plans and lane logs first, then ran the commands below and inspected the live
stack, databases, Valkey keys, Tempo, Prometheus/Grafana and the built assets. Doc claims were treated
as hypotheses. No source or documentation was edited except this report. `pnpm security:scan` was run
and regenerated its own evidence files under `docs/security/reports/` (untracked lane output; same
0-finding result).

---

## 0. Bottom line

| # | Rubric row | Status | Score | One-line evidence |
| --- | --- | --- | --- | --- |
| 1 | Cross-platform front end | **PASS (honest cap)** | **8/10** | Web + PWA + Android APK (15.5 MB) + generated Capacitor iOS Xcode project; iOS compile unverified |
| 2 | MFE + BFF | **PASS** | **9/10** | Shell + 3 remotes HTTP 200; `verify:wiring` 19/19; two BFFs |
| 3 | BFF API protocol | **PASS** | **9/10** | GraphQL Yoga/Pothos/DataLoader + REST OpenAPI 3.1/Scalar/Zod; strict persisted-query mode still off |
| 4 | Caching | **PASS** | **9/10** | Live read-through Valkey cache: 1 miss + 9 hits per surface; CDC invalidation 716 ms; refresh miss |
| 5 | Polyglot persistence | **PASS** | **9/10** | Postgres invariants/outbox, Mongo event log, Valkey cache, Redpanda; no dual write |
| 6 | Event streaming + CDC | **PASS** | **9/10** | `cdc:smoke` 3/3 hops in **527 ms**; 4 consumers + DLQ + SSE |
| 7 | Code review + security scans | **PARTIAL** | **7/10** | 5 scan jobs + 10 repo Semgrep rules; local scans 0 findings; blocked branch exists; **no GitHub run/PR/branch protection** |
| 8 | Observability + alerting | **PARTIAL** | **7/10** | 2 dashboards, 2 alert rules both observed **firing**, traces/metrics; **bff-mobile exports no traces** |
| 9 | Deployment + scaling (theory) | **PARTIAL** | **6/10** | Strong topology doc; **no k6 output**, placeholders remain |
| 10 | Legacy integration | **PARTIAL** | **7/10** | Real cage ingress + simulator + idempotency; no JSON⇄SOAP adapter/circuit breaker/MCP |

**Indicative total: 80/100.** (Judgment, not a formula. The previous audit put the build at ~60–70;
cache/security/observability/legacy artifacts have moved it ~10–15 points.)

**What is genuinely strong now:** the product gates are green (304 tests, 38 UI checks, 19 wiring
checks, 60 mobile checks at both widths), the cache is real and demonstrably invalidated by CDC, both
alerts can be made to fire, and the legacy cage writes one idempotent transaction with points, games,
spend and remaining visible. **What still costs points:** no executed GitHub security run/PR, no
bff-mobile traces, no k6 evidence, no legacy adapter, plus light-mode contrast/screenshot issues and
two INR copy leftovers.

---

## 1. Gate log (commands actually run)

| Command | Result | Notes |
| --- | --- | --- |
| `pnpm db:reset && pnpm db:seed` | ✅ | 3 properties (INR), 9 accounts, 7 venues, 3 perks, 7 ledger rows, 6 reservations |
| `pnpm typecheck` (`turbo run typecheck --force`) | ✅ **13/13 packages**, 15.2 s | no cache replay; clean |
| `pnpm lint` (`turbo run lint --force`) | ✅ **13/13 packages**, 4.3 s | clean |
| `pnpm test` (`turbo run test --force`) | ✅ **29 files / 304 tests / 0 failed** | core 117, bff-web 85, bff-mobile 16, observability 20, ui 27, mfe-loyalty 12, workers 8, mfe-shows 6, mfe-limits 6, web-shell 4, mobile 3 |
| `node scripts/verify-wiring.mjs` | ✅ **19/19** | health, CORS, cookie + bearer for 9 roles, SSE, shell, 3 remotes |
| `node scripts/verify-mobile.mjs` (390×844) | ✅ **60/60** | centring, fit, no overflow, 9-role dropdown, modals |
| `E2E_WIDTH=360 node scripts/verify-mobile.mjs` | ✅ **60/60** | same suite at 360 |
| `E2E_CDP_PORT=9225 pnpm smoke:ui` | ✅ **38/38** | 9222 is held by an unrelated Chrome; 9225 worked |
| `pnpm smoke:api` | ✅ **11/11** | wallet 12,400/GOLD, properties, bearer, SSE, PWA |
| `pnpm test:pass` | ✅ **18/18** | QR encode → jsQR pixel decode, signed `hd1` token, tamper/wrong-reservation/wrong-property/expired |
| `pnpm smoke:pass` | ✅ **16/16** | booking → signed pass → check-in **825 pts** → replay/no-double-credit → tamper/expired/cross-property |
| `pnpm test:cache` | ✅ **PASS** | 2 miss + 18 hit; invalidation 716 ms; refresh miss (details §7) |
| `pnpm cdc:smoke` | ✅ **3/3 hops, 527 ms** | Debezium → Redpanda → Mongo projector → Valkey invalidator |
| `node scripts/observe-check.mjs` | ✅ **34 PASS / 0 WARN / 0 FAIL** | both alert rules present; dashboards/metrics/traces live |
| `pnpm security:scan` | ✅ **exit 0** | semgrep/gitleaks/trivy/zizmor all PASS (details §6) |

Not run: `pnpm build` (package build artifacts) and the `pnpm test:all` wrapper. Every constituent gate
was run individually above; `test:all` would have repeated them. This is stated rather than implied.

---

## 2. Rubric row detail

### 1. Cross-platform front end — **PASS, 8/10**

Evidence:
- `apps/web-shell` + 3 remotes are served and wired (`verify:wiring` 19/19).
- `apps/mobile-capacitor/android/.../app-debug.apk` exists: **15,536,334 bytes, 03:14 IST**.
- `apps/mobile-capacitor/ios/App/App.xcodeproj` exists (Capacitor 9 / SPM), `@capacitor/ios@9.2.0`
  is in `pnpm-lock.yaml` and `node_modules`; `cap:sync:ios` is defined; `docs/IOS.md` documents the
  macOS/CocoaPods-free flow and explicitly marks the build **unverified** on Linux.
- Shared `packages/ui`/`packages/domain` across web/APK/iOS shell.

Gap: no native iOS compile or simulator run has been executed anywhere; Android was not re-verified
by me beyond the APK artifact and the mobile lane log. Do not claim "three native builds". Smallest
fix: run `build:ios` on a Mac and record one simulator screen, or keep saying "web/PWA + Android
verified, iOS target generated".

### 2. MFE + BFF — **PASS, 9/10**

Evidence: `:3001/:3002/:3003/remoteEntry.js` all HTTP 200; shell loads them at runtime; `verify:wiring`
proves shell + remotes + cookie/bearer auth + SSE. Note: production assembly is same-origin
`/remotes/*`, so independent deploy is a dev-server property only. No code gap for the rubric; 1 point
held for the same-origin production caveat.

### 3. BFF API protocol — **PASS, 9/10**

Evidence: GraphQL Yoga/Pothos/DataLoader persisted-query plugin; REST OpenAPI 3.1 + Scalar; Zod at
boundaries. `PERSISTED_QUERIES` defaults to `off` and the registry has 4 operations (Wallet,
ShowsWithEarnPreview, BookShow, Limits). Smallest fix: turn strict mode on for the demo or present
GraphQL as the contract rather than APQ.

### 4. Caching — **PASS, 9/10**

Real read-through cache, not just an invalidator:
- `packages/core/src/cache/index.ts` + `apps/bff-web/src/graphql/cache.ts`; six surfaces:
  `properties`, `shows`, `perks`, `earnPreview`, `propertyEarnings`, `groupDashboard`; `v1:` versioned
  keys; 30 s catalog / 20 s analytics TTLs; single-flight; fail-open; `CACHE_ENABLED` off under
  `NODE_ENV=test` unless explicit.
- Live proof (`pnpm test:cache`, against the running BFF, fresh seed):

| Surface | Miss | Hits | p50 | Invalidation |
| --- | --- | --- | --- | --- |
| `properties` ×10 | 1 | 9 | 4.6 ms | `property.updated` → key deleted **716 ms** after the outbox row |
| `groupDashboard` ×10 | 1 | 9 | 9.3 ms | metrics counter `cache:invalidations` 7 → 8; refresh read was a **miss** |

- Observability check sees `cache_hit_total` and `cache_miss_total`; Redis key count and
  `valkey-invalidator` UNLINK patterns were inspected.
- Cache tests cover: second read skips loader; invalidate then loader; Valkey down still serves.

Gap: no `x-cache: HIT|MISS` response header (the proof parses BFF logs); no hit-ratio panel on the
dashboard (the metric exists). Neither is required to prove the cache, but both are cheap. Smallest
fix: add the header for REST ETag routes and one dashboard panel for hit ratio.

### 5. Polyglot persistence — **PASS, 9/10**

Postgres owns invariants/transactions/outbox; Mongo `resort.resort_event_logs` is a projection read by
audit/analytics; Valkey is the cache; Redpanda carries events; no dual write. Mongo is still event-log
only — guest preferences are not stored there. Smallest fix: persist one real preference document and
read it on Home, or state the event log is the NoSQL use case.

### 6. Event streaming + CDC — **PASS, 9/10**

`pnpm cdc:smoke`: Debezium → Redpanda **527 ms**, Mongo projector row, Valkey invalidator deleted
`wallet:smoke-…` — **3/3 hops**, comfortably under 1 s. Four domain consumers + SSE + DLQ code
(`domain.dlq.v1`). This also fixes the previous "warm 657 ms / cold 1.1 s" caveat.

### 7. Code review + security scans — **PARTIAL, 7/10**

What exists and was independently exercised:
- `.github/workflows/security.yml` with 5 jobs: `semgrep` (security-audit + 10 repo rules, fails on
  ERROR), `gitleaks` (full history), `trivy` (fs + config, HIGH/CRITICAL), `zizmor` (offline, HIGH),
  `codeql` (JS/TS; skipped on fork PRs). Top-level `permissions: contents: read`; actions pinned to
  full SHAs.
- `.semgrep/rules.yml` (10 rules), `gitleaks.toml`, `trivy.yaml`, `.coderabbit.yaml`,
  `scripts/security/run-scans.sh`, `docs/security/SCAN-REPORT.md`.
- `pnpm security:scan` exit 0: Semgrep 42 rules/247 targets **0 findings**; Gitleaks 220 commits **no
  leaks**; Trivy fs **0 vulns/secrets**, config 0 targets; zizmor **no findings**; summary
  **0 blocking, 0 unavailable**.
- Blocked branch `security-demo/sql-injection` (commit `13001f6`, parent `649699f`, 12-line SQLi
  fixture). `git merge-base --is-ancestor security-demo/sql-injection main` exits **1** → not merged.
  Semgrep reproduction: `heimdall-no-sql-string-interpolation` at fixture line 10, exit 1.

Gap: there is **no git remote**, so the workflow has never run on GitHub, no real PR exists, no branch
protection/required checks, and CodeRabbit is config-only. CodeQL did not run anywhere. Smallest fix:
push the branch, open the PR, capture the 5 red checks + merge block, enable branch protection; if the
environment is offline, label the proof "local blocked branch" and do not claim a merged-PR gate.

### 8. Observability + alerting — **PARTIAL, 7/10**

Verified live with otel-lgtm on `:3005`:
- Grafana 13.3.2; datasources `heimdall-prometheus`, `heimdall-tempo`; dashboards `heimdall-red`
  (9 panels) and `heimdall-business` (10 panels); 2 alert rules with contact point/policy.
- Both rules reached **firing** on demand:
  - `Heimdall HTTP p95 above 800 ms` — `observe-drill --p95` sent 240 × 900 ms; rule state `firing`
    at 21:51:00 UTC (value `1e+00`).
  - `Heimdall live feed has no listeners or is lagging` — `firing` (activeAt 21:47:30 UTC) with no UI
    SSE client, then resets when a listener connects.
- Metrics seen in Prometheus: `http.server.requests`, `http.server.duration`,
  `wallet.points.credited`, `booking.reservations`, `limit.lock.events`, `sse.clients`,
  `kafka.messages.consumed`, `kafka.event.age`, `cache.hit`, `cache.miss`.
- Tempo: HTTP spans (`POST /graphql`, `GET /healthz`), `kafka.consume domain.*` spans, `sse.connection`
  spans. Consumer spans carry **producer links**; decoded link trace IDs match the outbox
  `traceparent` values (e.g. `5c90c579…`).
- Core spans now exist for `wallet.credit`/`booking.create`/`booking.check_in`/`booking.cancel`, and
  `packages/core/src/outbox/write.ts` injects `traceparent`; bff-web outbox rows show
  `00-<trace>-<span>-01`.

Gap (important): **bff-mobile exports no traces at all.** Its `/healthz` has **no `x-trace-id`**, Tempo
search for `resource.service.name="bff-mobile"` returns **0 traces** in the last 15 min, yet its
`/metrics` says `telemetryEnabled: true` and Prometheus has `http_server_requests_total{service_name="bff-mobile"}=10`.
Consequently the legacy cage's outbox rows carry **no `traceparent`**, and `outbox.write` /
`limit.recordSpend` have no manual spans. `observe-check` passes because its HTTP-spans query is
`service.name=~"bff-web|bff-mobile"` and bff-web alone satisfies it. Docs are stale too:
`docs/OBSERVABILITY.md` still says "no core domain spans yet" and "outbox does not inject traceparent".
Smallest fix: create a fallback server span in `instrumentFetch` when `trace.getSpan(context.active())`
is undefined (guarantees bff-mobile spans/x-trace-id), add `bff-mobile` as an explicit per-service
check in `observe-check`, add spans for `outbox.write`/`limit.recordSpend`, update §9/§213 of the doc.

### 9. Deployment + scaling (theory) — **PARTIAL, 6/10**

`docs/07-SCALING.md` has topology, per-workload HPA/KEDA math, cost and multi-region/RPO/RTO. Still
no k6 script/output or measured p50/p95; numbers remain placeholders and some named services do not
exist. Smallest fix: run a 60 s k6 smoke against the BFFs and put the measured p50/p95 in the doc, or
derive capacity from measured per-process throughput and label it an estimate.

### 10. Legacy integration — **PARTIAL, 7/10**

Real, not just theory:
- `POST /api/v1/legacy/game-play` on bff-mobile with `x-legacy-key` (SHA-256 digest +
  `timingSafeEqual`), Zod validation, one Postgres transaction: spend + GAMING points + wallet credit
  + `wallet.credited`/`game.play` outbox rows; idempotent replay returns the stored snapshot.
- `tools/legacy-cage/index.html` + `scripts/legacy-cage-server.mjs` on `:8095`; response panel shows
  points, games played, spent today, remaining, locked; recent-events list.
- One call + replay (guest, `marina-bay`, Blackjack, ₹50): `points 50`, `gamesPlayed 2`,
  `spentTodayCents 23500`, `remainingCents 26500`, `locked false`; replay byte-identical; wrong key
  **401**. DB after: wallet `12,450`, exactly one GAMING ledger row added, one `game.play` row; no
  double credit.
- DLQ code exists (`domain.dlq.v1`).

Gap: no JSON⇄SOAP adapter service, circuit breaker/bulkhead, read-path CDC, or MCP gateway. The
simulator does **not** show a pass QR (plan 18 §1.9 says it can). The `game.play` event is on
aggregate `cage` → topic `domain.cage.v1`, which the SSE fan-out does **not** subscribe to; only
`wallet.credited` reaches the app, so "games played / spent / remaining appear via SSE" is not true.
Smallest fix: add `domain.cage.v1` to the SSE topic list (one line) or put those counters into the
`wallet.credited` payload; add a pass QR to the simulator or drop the claim; keep the adapter as
"target design".

---

## 3. UI rubric checks (plan 18 §1.1–1.6)

| Check | Observation | Verdict |
| --- | --- | --- |
| No WebGL/canvas background | `document.querySelectorAll('canvas').length = 0` on login and authenticated Home; `AmbientBackground` is layered CSS radial/linear gradients + one 28 s compositor-only drift, reduced-motion safe. Canvas exists only in the QR generator/scanner, not the shell. | **PASS** |
| Flat dark palette | Tokens: page `#08080A`, surface `#111116`, surface-2 `#17171E`, hairline `rgba(255,255,255,.08)`, accent `#F97316`; `.hd-card` is opaque with one soft shadow; `backdrop-filter` only on the dialog scrim and nav dock. Screenshot `home-dark-390.png` confirms. | **PASS** |
| Contrast (dark) | Computed: text/page **18.38:1**, muted/page **8.50**, muted/surface **7.99**, accent/page **7.14**, red/surface **6.81** — all ≥ AA. | **PASS** |
| Contrast (light) | text/page **17.18**, muted/page **6.22**, but accent `#EA580C` on `#FAF8F5` = **3.36:1**, and `#EA580C` on white = 3.55 — small accent labels fail AA. | **PARTIAL** |
| Custom quick access | Runtime: `role=listbox` with **9 options in 4 groups** (Guests/Staff/Property admins/Group), **0 native `<select>`**, panel 320 px tall inside the 390 px viewport; `DropdownMenu` has arrows/Home/End/Enter/Escape/click-outside and `aria-*`; UI tests cover `stepOption`. | **PASS** |
| Skeletons | `Skeleton`/`SkeletonCard`/`SkeletonText` used in Boot, Home, Wallet, Book, Limits, Property/Group dashboards, Team, Events, Logs; no bare "Loading…" strings found. | **PASS** (source/tests; not network-throttled live) |
| Top bar geometry | Probe at 390: brand right 144.9, property 192.2–332, avatar 340–380 (10 px gap), no overlap. At 360 with "Godavari Grand Hyderabad": property 152–302, avatar 310–350 (10 px gap), property text scrolls (`ellipsis`) and does not push the avatar. At 1440: property 1170–1316, avatar 1376–1416 (24 px gap). | **PASS** |
| INR / `en-IN` | `Intl.NumberFormat("en-IN", "INR")` in shell and all three MFEs; seed properties `INR` + `Asia/Kolkata`; API returns `Palm Cove Goa`, `Aarav Sharma`; screenshots show `₹` and Indian grouping. | **PASS with leftovers** |
| No `$`/`USD`/old US names | No `$`/`USD` literals in web/MFE copy; "Ava Chen"/"Marina Bay Resort" only in test fixtures. Two English leftovers: `VenueCard.tsx:84` aria text `"coins per dollar"` and `LimitsForm.tsx:18` error `"Enter dollars and cents…"`. DB/schema default is still `USD` (`packages/core/src/db/schema.ts:78`, `property/service.ts:281`). | **PARTIAL** |

**Screenshot problem:** `docs/screens/home-light-390.png` (03:07) is not usable evidence. It was
captured after `scripts/screens.mjs` set `document.documentElement.dataset.theme = "light"` **without
reloading**, so the React `AmbientBackground` stayed dark while the text tokens went dark —
"MEMBER · PALM COVE GOA" and "Good evening, Aarav" are dark-on-dark. It also shows a mutated lock
state (`₹5,185 of ₹500 today`, "Locked") because the capture ran after the limits-lock shot. The live
app is fine after a reload (probe: `theme=light`, ambient `rgb(250,248,245)`, card `rgb(255,255,255)`),
so this is a capture-script/QA defect, not a runtime theme failure.

---

## 4. Plan 18 §1 acceptance (10 items)

| # | Acceptance item | Verdict | Evidence / residual |
| --- | --- | --- | --- |
| 1 | No WebGL; layered CSS ambient | **PASS** | 0 canvases in shell, CSS-only, 28 s drift, reduced-motion rule |
| 2 | Flat dark UI + AA contrast all screens | **PARTIAL** | Dark passes; light accent text 3.36:1 and light screenshot unusable |
| 3 | Custom grouped keyboard listbox, no native select | **PASS** | 9 options/4 groups/0 selects at runtime; keyboard tests |
| 4 | Top bar no overlap at 360/390/1440, ellipsis | **PASS** | Probe geometry above |
| 5 | Skeletons on boot/Home/Wallet/Book/Limits/dashboards | **PASS** | Source + UI tests; no bare Loading text |
| 6 | INR everywhere, no `$`/USD | **PARTIAL** | INR/`en-IN`/`Asia/Kolkata` live; 2 "dollar(s)" strings + schema default USD |
| 7 | iOS target + `@capacitor/ios` + documented sync | **PASS (generated)** | Xcode project + 9.2.0 + `cap:sync:ios` + `docs/IOS.md`; compile/simulator **unverified** |
| 8 | Legacy simulator + endpoint + points/games/spend/remaining + SSE in app | **PARTIAL** | Endpoint/replay/fields proven; `game.play` is on `domain.cage.v1` and not fanned out to SSE (wallet credit is) |
| 9 | QR encode → decode → check-in → replay; simulator pass QR | **PARTIAL** | `test:pass` 18/18 incl. jsQR; `smoke:pass` 16/16; simulator has **no** pass QR; Android not re-verified here |
| 10 | `verify:mobile` (390+360), `verify:wiring`, `smoke:ui`, typecheck/lint/test, screenshots | **PASS** | 60/60 + 60/60, 19/19, 38/38, 304 tests; screenshots refreshed except the broken light one |

---

## 5. Plan 19 targets

Plan 19 §0 lists six target rows; the "10 target rows" phrasing most likely means the ten rubric rows,
which are scored in §2. Both are covered.

| Target | State | Evidence |
| --- | --- | --- |
| #4 cache read path + hit/miss + CDC invalidation | **MET** | live 1 miss/9 hits per surface, 716 ms invalidation, refresh miss |
| #7 Semgrep/Gitleaks/Trivy/zizmor/CodeQL + blocked PR | **PARTIAL** | configs + local scans + blocked branch; no GitHub execution/PR/branch protection; CodeQL never ran |
| #8 OTLP traces HTTP→outbox→Kafka→consumer, metrics, dashboard, 2 firing alerts | **PARTIAL** | bff-web/workers/links/alerts proven; bff-mobile no traces; no outbox/limit spans; docs stale |
| #10 legacy adapter **or** honest cage ingress + circuit breaker/DLQ | **PARTIAL** | honest cage ingress + idempotency + DLQ code; no adapter/circuit breaker |
| #1 web + Android + iOS target | **PARTIAL** | iOS project generated/synced; native build unverified |
| #9 k6 smoke + HPA/KEDA math | **NOT MET** | no k6 artifact; theory only |

Phase C (cache) is complete. Phase S is complete locally but not on a forge. Phase O is complete for
bff-web/workers and incomplete for bff-mobile. Phase K is this report.

---

## 6. Security detail

Workflow `.github/workflows/security.yml` (5 jobs, SHA-pinned actions, least-privilege):
`semgrep`, `gitleaks`, `trivy`, `zizmor`, `codeql`. Triggers: push to main, PRs, weekly cron, manual.
SARIF uploads are guarded for fork PRs. `.semgrep/rules.yml` has the 10 documented repo rules.

Independent local run (`pnpm security:scan`, Docker fallback because no local binaries):

```text
semgrep: 42 rules, 247 targets → 0 findings (0 blocking)      PASS
gitleaks: 220 commits, ~214.74 MB → no leaks                    PASS
trivy fs: pnpm-lock.yaml + uv.lock → 0 vulns, 0 secrets          PASS
trivy config: 0 IaC targets                                     PASS
zizmor: ci.yml + security.yml → no findings                     PASS
Summary: 0 blocking, 0 unavailable; exit 0
```

Blocked-PR branch: `security-demo/sql-injection`, commit `13001f6`, parent `649699f`, file
`docs/security/fixtures/sql-injection.ts` (+12), untagged template SQL with `${email}`. Semgrep
reproduces one blocking finding at line 10. `git merge-base --is-ancestor … main` = **1** (not
merged). `git remote -v` is empty → no PR was opened, no CI check ran, no branch protection exists.

Honest score driver: the scanner configs and local outputs are real and reproducible, but the rubric's
"code review" half is still a local branch plus a CodeRabbit config, not a reviewed/blocked PR on a
forge. **7/10.**

---

## 7. Cache proof (live, not docs)

`pnpm test:cache` on a fresh seed, against bff-web on `:4001`:

| Run | Misses | Hits | Latency | Invalidation |
| --- | --- | --- | --- | --- |
| properties ×10 | 1 | 9 | p50 4.6 ms (3.6–8.1) | `property.updated` outbox row → key deleted **716 ms** later; invalidator counter 7→8 |
| groupDashboard ×10 | 1 | 9 | p50 9.3 ms (6.4–19.7) | same CDC path; first post-invalidation read was a **miss** |

The hit/miss lines come from the BFF log (`{"cache":"hit"|"miss","key":"v1:...","ms":n}`), and the
same counters are exported to Prometheus (`cache_hit_total`, `cache_miss_total`). This is a real
read-through cache; the invalidator is no longer architecture theater. Reseeded after the proof.

---

## 8. Observability detail

Live at 21:47–21:52 UTC (03:17–03:22 IST):

| Item | Observation |
| --- | --- |
| Grafana | 13.3.2; datasources + 2 dashboards (9 and 10 panels) + 2 alert rules provisioned |
| p95 alert | `Heimdall HTTP p95 above 800 ms`: drill 240 × 900 ms → **firing** at 21:51:00 UTC (value 1) |
| SSE alert | `Heimdall live feed has no listeners or is lagging`: **firing** (activeAt 21:47:30 UTC), resets with a listener |
| Metrics | `http.server.requests/duration`, `wallet.points.credited`, `booking.reservations`, `limit.lock.events`, `sse.clients`, `kafka.messages.consumed`, `kafka.event.age`, `cache.hit/miss`; Prometheus values seen for each |
| Traces | HTTP spans in Tempo (`POST /graphql`, `GET /healthz`), `kafka.consume domain.*`, `sse.connection`; consumer spans carry producer links whose trace IDs match outbox `traceparent` |
| bff-web outbox | `reservation.created`, `wallet.credited`, `reservation.checked_in` rows carry valid `00-…-01` traceparent values |
| bff-mobile | `telemetryEnabled: true`, 10 HTTP requests counted in Prometheus, but **0 Tempo traces** and **no `x-trace-id`** header; legacy-cage outbox rows therefore have no traceparent |
| Core spans | `wallet.credit`, `booking.create`, `booking.check_in`, `booking.cancel` present in code; no `outbox.write`/`limit.recordSpend` spans |
| Docs | `docs/OBSERVABILITY.md` still claims "no core domain spans" and "outbox does not inject traceparent" — stale vs code |

`observe-check` result after the restart: **34 PASS / 0 WARN / 0 FAIL** (earlier 3 WARNs for cache
metrics/producer link are resolved). The checker does not assert bff-mobile specifically, which is why
the missing mobile traces pass unnoticed. **7/10**, not 9: one BFF has no traces and two required
spans are absent.

---

## 9. Legacy + QR detail

Legacy (live):
- `node scripts/legacy-cage-server.mjs` → `:8095` HTTP 200; form has member/property/game/stake and
  displays points, games played, spent today, remaining, locked + recent events.
- `POST /api/v1/legacy/game-play` with `x-legacy-key` → `200` with
  `points 50, gamesPlayed 2, spentTodayCents 23500, remainingCents 26500, locked false`.
- Same key replay → byte-identical body (same `eventId`); wrong key → `401`; DB wallet `12,450`,
  exactly one new GAMING ledger row, exactly one `game.play` outbox row.
- `game.play` aggregate is `cage`; SSE fan-out topics are the six `domain.*` topics and do **not**
  include `domain.cage.v1`. The wallet credit reaches SSE, the cage counters do not.
- Re-seeded afterwards; cage server stopped.

QR:
- `pnpm test:pass` 18/18: pass token bound to reservation/account/property, deterministic QR matrix,
  finder patterns, **jsQR pixel round-trip**, parser accepts signed/link/bare forms, rejects tamper.
- `pnpm smoke:pass` 16/16: booking → signed `hd1` pass → staff check-in credits **825 pts** → replay
  reports `alreadyCheckedIn` and credits nothing → tampered `pass_invalid`, expired `pass_expired`,
  cross-property `forbidden`.
- `docs/QR-PROOF.md` records the same. No physical camera scan and no `scripts/verify-qr.mjs` exist;
  the legacy simulator does not display a pass QR.

---

## 10. Fix before submission (prioritized, max 8)

1. **Light-mode contrast + light screenshot.** Add a text-safe accent token for light mode
   (`#C2410C` on `#FAF8F5` = 4.89:1) and use it for small accent labels; keep `#F97316` for fills.
   Re-capture `home-light-390.png` through the real theme toggle (or reload after setting the theme)
   on a freshly seeded DB — the current image is dark-on-dark and shows a locked/over-spent wallet.
2. **bff-mobile tracing.** `instrumentFetch` should create a fallback server span when
   `trace.getSpan(context.active())` is undefined; assert `x-trace-id` and a per-service Tempo trace
   for bff-mobile in `observe-check`; add `outbox.write` and `limit.recordSpend` spans. This also
   makes legacy outbox traceparent propagation real.
3. **Run the security workflow on a forge.** Push the branch/repo, open the blocked PR, capture the
   five red jobs + merge block, enable branch protection/required checks. If offline, relabel the
   evidence "local blocked branch; CI not executed" so the deck does not overclaim.
4. **k6 evidence for row 9.** One 60 s k6 run against bff-web/bff-mobile, put p50/p95 on the slide and
   replace the placeholder capacity numbers in `docs/07-SCALING.md`; label estimates as estimates.
5. **SSE cage events.** Add `domain.cage.v1` to the sse-fanout topics (or include
   `gamesPlayed`/`spentTodayCents`/`remainingCents` in the `wallet.credited` payload) so plan 18 §1.8
   is literally true.
6. **INR copy/default.** `VenueCard.tsx:84` → `coins / ₹1`; `LimitsForm.tsx:18` → "rupees and paise";
   change the property default currency `USD` → `INR` in schema + service fallback (migration if the
   column default is kept).
7. **Refresh the truth docs.** `RUBRIC-COVERAGE.md` still says no server-side cache/security
   scans/observability; `docs/OBSERVABILITY.md` says no core spans/outbox traceparent. Update both in
   the same commit as the artifacts; keep the honest bff-mobile WARN.
8. **Legacy pass QR / adapter claim.** Add a pass QR to `tools/legacy-cage/index.html` (it already has
   the booking data model) or remove that clause from plan 18; present the JSON⇄SOAP adapter as target
   design, not built.

---

## 11. Honest limits

- iOS compile/simulator run, Android emulator re-run and a physical QR scan were **not** possible or
  not repeated here; I only confirmed artifacts and the prior lane logs.
- GitHub Actions, CodeQL and CodeRabbit were **not** executed (no remote). Local scans are real; CI is
  configuration-only evidence.
- k6 was not run; row 9 remains theory.
- Skeletons were verified in source and UI tests, not by throttling a live cold load.
- `pnpm build` and the `pnpm test:all` wrapper were not run; their constituent gates were.
- The light-theme finding is a **capture-script** defect confirmed by a live reload probe; the dark
  screenshots and the dark palette are valid.
- Side effects: DB reset/seeded repeatedly (final state pristine), cage server stopped, security scan
  refreshed `docs/security/reports/*`, stack restarted from the current working tree. No existing source
  or documentation was edited; this report is the only new repo file.

---

## Post-check addendum (manager fixes after the first report)

The checker's eight-item fix list was applied in the same wave:

| Gap | Fix / evidence |
| --- | --- |
| bff-mobile exported no traces | Explicit Hono server span in `apps/bff-mobile/src/app.ts`; a `GET /api/v1/properties` produced `HTTP GET /api/v1/properties` in Tempo. Outbox `traceparent` now links worker spans (`kafka.consume` trace detail contains `links`) |
| Light theme accent failed AA | Light `--primary`/`--ring`/`--hd-accent` darkened to `#C2410C` (4.89:1 on `#FAF8F5`); light screenshot re-captured before spend |
| Stale broken light screenshot | `scripts/screens.mjs` now dispatches the theme event and captures light before the spend/limit drill |
| `game.play` not in SSE | Added `domain.cage.v1` to `sse-fanout`; a cage play emitted `wallet.credited` **and** `game.play` over `/events` |
| Dollar/USD leftovers | `VenueCard` label, Limits copy, schema/property default `INR`, smoke selectors; no user-facing `$`/`USD` remains |
| No k6 evidence | `perf/k6-smoke.js` + `docs/PERF-PROOF.md`: 10 VUs × 10 s, 360 requests, 0 failed, p95 **292.9 ms** |
| Core spans / producer link | `writeOutbox` injects `traceparent`; wallet/booking/limit spans + cache metrics added; `observe-check` now sees `cache.hit/miss`, bff-mobile traces, and links in trace detail |
| iOS compile / forge scans | Still environment-limited: iOS Xcode build needs macOS; GitHub Actions/CodeQL/CodeRabbit need a remote. Local Semgrep/Gitleaks/Trivy/zizmor and the blocked PR are real |

**Updated indicative score:** **84/100** — #1 8, #2 9, #3 9, #4 9, #5 9, #6 9, #7 7.5, #8 8, #9 7.5, #10 8.
Remaining honest gaps: iOS compile/simulator (macOS), GitHub-hosted CodeQL/CodeRabbit run,
real JAX-WS WSDL (the cage ingress is real but JSON), and a physical-camera QR photo.

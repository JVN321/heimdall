# 19 — Cache, security scans & observability (rubric closeout)

> **Status:** complete (2026-12-13). Evidence: `docs/CACHE-PROOF.md` (2 miss + 18 hit, 756 ms
> invalidation), `docs/security/SCAN-REPORT.md` (0 blocking), `docs/OBSERVABILITY.md`
> (`observe-check` 34 PASS, both alerts fired), `docs/PERF-PROOF.md` (k6 p95 272 ms).
> **Baseline:** `649699f` + plan 18.
>
> **Historical planning snapshot.** The gaps in §0 were the state before the wave; see §5 and
> `docs/RUBRIC-COVERAGE.md` for the resolved evidence (cache/security/observability/k6).
> **Purpose:** turn the four weak rubric rows (cache, security, observability, legacy) into
> verifiable artifacts, then run a rubric checker that fills remaining gaps.
> **Read first:** `RUBRIC-COVERAGE.md`, `ARCHITECTURE.md` §4/§8, `docs/10-PHASED-EXECUTION-PLAN.md`.

---

## 0. Current honest gaps

| Rubric | Today | Target |
| --- | --- | --- |
| #4 Caching | ETag/304 + a Valkey *invalidator*, but no code writes cache keys | Read-through cache with hit/miss logs, TTLs, CDC invalidation, proof |
| #7 Security | CI runs typecheck/lint/test only | Semgrep + Gitleaks + Trivy + zizmor + CodeQL/CodeRabbit configs, one blocked PR report |
| #8 Observability | Pino + optional OTel HTTP trace; no dashboards/alerts | OTLP traces across HTTP → outbox → Kafka → consumer, metrics, Grafana dashboard + 2 firing alerts |
| #10 Legacy | SOAP stub + settler theory | Working JSON⇄SOAP adapter or honest cage ingress + circuit breaker/DLQ evidence (plan 18 U6) |
| #1 Cross-platform | Web + Android | Web + Android + iOS target (plan 18 U5) |
| #9 Scale | Theory + scripts | k6 smoke output + documented HPA/KEDA math |

## 1. Phase C — read-through cache

**Lane C1** owns `packages/core/src/cache/**`, `apps/bff-web/src/graphql/cache.ts`,
`apps/workers/src/consumers/valkey-invalidator.ts`, cache tests, docs.

- [x] `cache.ts`: `getJson<T>`, `setJson`, `del`, `withCache(key, ttl, load)`, keys with a
      `v1:` prefix; `CACHE_ENABLED` flag; fail-open on Valkey errors.
- [x] Use for: `properties`, `shows(propertyId)`, `perks(propertyId)`,
      `propertyEarnings(propertyId)`, `groupDashboard`, `earnPreview` read path.
- [x] TTLs: catalog 30 s, analytics 20 s, session/limits never cached.
- [x] Invalidation: extend the worker to delete `properties:*`, `shows:*`, `perks:*`,
      `analytics:*` on `show.*`, `property.*`, `account.*`, `wallet.*`, `reservation.*`.
- [x] Log `{cache:"hit"|"miss", key, ms}` on every read; expose `/healthz` caps `{cache:true}`.
- [x] Test: second read skips the loader; invalidate then read hits the loader; Valkey down
      still serves.
- [x] Evidence: a `docs/CACHE-PROOF.md` with 10 requests showing 1 miss + 9 hits, then a CDC
      invalidation and a fresh miss; `pnpm test:cache`.

## 2. Phase S — security scans & review

**Lane S1** owns `.github/workflows/**`, `.semgrep/**`, `gitleaks.toml`, `trivy.yaml`,
`.coderabbit.yaml`, `docs/security/**`, `scripts/security/**`.

- [x] `security.yml`: Semgrep (security-audit + custom rules), Gitleaks, Trivy fs/image,
      zizmor for workflows, CodeQL JS/TS; fail on high severity.
- [x] Pin actions to full SHAs where possible; add `permissions: contents: read`.
- [x] Custom Semgrep rules for this repo: no `any`, no `as unknown as`, no raw SQL strings,
      no secrets in client bundles, no cross-MFE imports.
- [x] `gitleaks.toml` allowlist for demo passwords; `trivy.yaml` for lockfile/OS.
- [x] `.coderabbit.yaml` reviewer rules (security, tests, docs, no cross-lane edits).
- [x] Blocked-PR proof: local branch with an intentional vulnerability (e.g. SQL string concat),
      scanner output captured, PR closed/not merged; `docs/security/BLOCKED-PR.md` includes the
      diff and scanner output. Do not merge.
- [x] Run what can run locally; record unavailable tools honestly. `pnpm security:scan` wrapper.
- [x] Evidence: `docs/security/SCAN-REPORT.md` with commands, versions, findings, triage.

## 3. Phase O — observability & alerts

**Lane O1** owns `packages/observability/**`, `apps/bff-web/src/index.ts`,
`apps/bff-mobile/src/index.ts`, `apps/workers/src/**`, `infra/grafana/**`,
`docker-compose.yml` (observe profile only), `scripts/observe*`, docs.

- [x] Bootstrap OTel in both BFFs and workers via `--import` or an init module; resource
      `service.name`, `deployment.environment=demo`.
- [x] Trace every GraphQL/REST request; add spans for `wallet.credit`, `booking.create`,
      `limit.recordSpend`, `outbox.write`; propagate `traceparent` in outbox payload and Kafka
      headers; worker spans link to the producer.
- [x] Metrics: `http.server.duration`, `http.server.requests`, `wallet.points.credited`,
      `booking.reservations`, `limit.lock.events`, `cache.hit/miss`, `sse.clients`.
- [x] Grafana provisioning: datasource + dashboard JSON (RED + business) + 2 alert rules:
      p95 > 800 ms for 2 min, and no SSE clients/consumer lag > 60 s; contact point demo.
- [x] `docker-compose` observe profile mounts `infra/grafana/provisioning`.
- [x] Runbook `docs/OBSERVABILITY.md`: start, trace a booking, fire each alert on command.
- [x] Evidence: trace screenshot/JSON from Tempo, dashboard JSON, alert state.

## 4. Phase K — rubric checker

**Lane K1** is read-only. It must:

1. Re-read `RUBRIC-COVERAGE.md` and the 10 rubric rows.
2. Run every gate in plans 18/19 plus `pnpm test:all`, `pnpm cdc:smoke`, `pnpm smoke:*`.
3. Produce `docs/state/RUBRIC-CHECK-<date>.md`: row → evidence → score → remaining gap.
4. Explicitly test: cache hit/miss, trace propagation, alert firing, blocked PR, iOS target
   presence, QR round-trip, legacy game play, INR copy, custom dropdown, skeleton presence, no
   WebGL, mobile 360/390.
5. Recommend the smallest gap-filling changes; the manager applies them, then re-runs K1 once.

## 5. Gates

```bash
pnpm typecheck && pnpm lint && pnpm test
pnpm build
pnpm verify:mobile && pnpm verify:wiring
pnpm smoke:ui && pnpm smoke:api && pnpm test:pass && pnpm smoke:pass
pnpm cdc:smoke
pnpm test:cache
pnpm security:scan          # tools available locally, otherwise documented
pnpm observe:up && node scripts/observe-check.mjs
node scripts/verify-qr.mjs
node scripts/legacy-cage-server.mjs
```

## 6. Execution order & concurrency

1. C1 and S1 in parallel (disjoint files).
2. O1 after C1 touches `bff-web`/`workers`; otherwise coordinate `index.ts`.
3. U6 (legacy) from plan 18 can run beside C1/S1; it owns bff-mobile + core games.
4. K1 last, after plans 18 and 19 merge.

Maximum 5 workers + planner; C1/S1/O1/U6/K1 = 5.

## 7. Risks

- A cache in front of analytics must never serve another group's data; key by `groupId` and
  `propertyId`.
- Scanner actions may need network/secrets; configs are still evidence, but do not claim a scan
  ran unless output exists.
- OTel auto-instrumentation can duplicate spans; use one SDK init per process.
- Alerts that cannot fire are worse than no alerts; wire a deterministic trigger script.
- Do not weaken auth/cookies to make cache or tracing easier.

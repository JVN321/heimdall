# Heimdall — Rubric Coverage & Evidence Map

**Updated:** 2026-12-13 (IST) · **Build:** `de2f6df` + flat-UI/INR/iOS/legacy wave
**Authoritative independent check:** [`docs/state/RUBRIC-CHECK-2026-12-13.md`](./state/RUBRIC-CHECK-2026-12-13.md)
**Product feature inventory:** [`PROGRESS.md`](../PROGRESS.md) §1, [`DEMO-CHECKLIST.md`](./DEMO-CHECKLIST.md)

---

## Current position

| # | Rubric row | Status | Score | Working evidence | Remaining gap |
| --- | --- | --- | --- | --- | --- |
| 1 | Cross-platform front end | ✅ Honest pass | 8 | Web/PWA + 3 remotes; Android APK 15.5 MB; generated Capacitor iOS Xcode target; shared `packages/ui`/`domain` | iOS compile/simulator run requires macOS and is unverified |
| 2 | MFE + BFF | ✅ Pass | 9 | 3 `remoteEntry.js` (3001–3003), runtime shell, two BFFs, role workspaces; `verify:wiring` 19/19 | Production build assembles remotes same-origin, so "independent deploy" is dev-only |
| 3 | BFF API protocol | ✅ Pass | 9 | GraphQL Yoga/Pothos/DataLoader + persisted-query plugin; REST OpenAPI 3.1 + Scalar + Zod | Persisted strict mode off; 4 registered operations |
| 4 | Caching | ✅ Pass | 9 | Read-through Valkey for 6 surfaces; 1 miss + 9 hits; CDC invalidation 690–756 ms; next read miss; fail-open; `test:cache` | No `x-cache` response header or hit-ratio panel yet |
| 5 | Polyglot persistence | ✅ Pass | 9 | Postgres invariants/outbox; Mongo `resort_event_logs` read by audit/analytics; no dual write | No guest-preference document; event log is the NoSQL use case |
| 6 | Event streaming + CDC | ✅ Pass | 9 | Outbox → Debezium → Redpanda; 5 consumers + DLQ + SSE; `cdc:smoke` 3/3 hops in **527 ms** | None material |
| 7 | Code review + security scans | 🟡 Partial | 7.5 | `security.yml` 5 jobs (Semgrep/Gitleaks/Trivy/zizmor/CodeQL), 10 repo rules, CodeRabbit config; local scan 0 blocking; blocked branch `security-demo/sql-injection` | No remote → no GitHub PR run, no branch-protection screenshot; CodeQL never executed |
| 8 | Observability + alerting | 🟡 Partial | 8 | OTLP traces/metrics, 2 dashboards, 2 alert rules both observed firing, `observe-check` 34 PASS, producer links from outbox `traceparent`, bff-mobile explicit server span | `outbox.write`/`limit.recordSpend` explicit spans not added; no log shipping to Loki |
| 9 | Deployment + scaling (theory) | 🟡 Partial | 7.5 | `docs/07` topology/HPA/KEDA/cost/multi-region; measured k6 smoke p95 272 ms / 0 failed | No HPA/KEDA cluster run; capacity numbers are target math |
| 10 | Legacy integration (theory) | 🟡 Partial | 8 | Cage game-play ingress (auth, idempotency, one transaction), HTML simulator `:8095`, SOAP stub + settler/DLQ | No JSON⇄SOAP adapter, circuit breaker module, legacy read CDC, or MCP gateway |

**Indicative total: 84/100** (post-fix independent check; judgment, not a formula).

---

## What is genuinely strong

- **Product flows:** live loyalty/tier/ledger/perks, booking + signed QR + offline pass,
  staff check-in/replay, caps/timer/top-up lock, role-specific dashboards, coins/₹1 offers,
  audit logs, team/venue/property CRUD.
- **Architecture:** three runtime remotes, two client-tailored BFFs, Postgres + Mongo,
  transactional outbox → Debezium → Redpanda → five consumers, SSE, DLQ.
- **Rubric-specific proof:** cache hit/miss + CDC invalidation, 5 security scan jobs with a local
  blocked branch, Grafana dashboards + two firing alerts, cage ingress + simulator, k6 smoke.
- **Platform:** web/PWA, Android APK with bearer transport, generated iOS target, 60-check
  mobile viewport suite at 390 and 360.

## What still costs points / needs care

1. **Security is local, not a GitHub run.** There is no git remote, so no real PR, no required
   checks, no branch protection, no CodeQL execution. Say "local scans pass + blocked branch",
   not "a red PR blocked the merge".
2. **iOS is generated, not compiled.** Web/PWA + Android are the verified targets.
3. **Legacy adapter is target design.** The cage ingress/simulator/settler are real; the
   JSON⇄SOAP adapter, circuit breaker and MCP gateway are not.
4. **k6 is a smoke, not a capacity test.** Use p95 272 ms at 10 VUs; keep HPA/KEDA and the cost
   model labelled as target.
5. **No deck/video yet.** `docs/05-DEMO-SCRIPT.md` is rewritten and truthful; the remaining P10
   work is the deck, recording and rehearsal.
6. **Claim hygiene:** do not claim Sentry, four alerts, a 9× cache hit ratio, or a real JAX-WS/
   MCP service. Those were in the old script/design docs.

## Verification commands

```bash
pnpm typecheck && pnpm lint && pnpm test      # 315 tests
pnpm verify:wiring                             # 19/19
pnpm verify:mobile                             # 60/60 at 390 and 360
pnpm smoke:features && pnpm smoke:admin && pnpm smoke:ui
pnpm test:cache && pnpm cdc:smoke
pnpm security:scan
pnpm observe:up && node scripts/observe-check.mjs
pnpm k6:smoke
pnpm legacy:cage                               # :8095
```

Evidence files: `docs/CACHE-PROOF.md`, `docs/PERF-PROOF.md`, `docs/OBSERVABILITY.md`,
`docs/security/SCAN-REPORT.md`, `docs/IOS.md`, `docs/QR-PROOF.md`, `docs/state/RUBRIC-CHECK-2026-12-13.md`.

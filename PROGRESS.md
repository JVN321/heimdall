# PROGRESS — Heimdall

**What this is:** resort loyalty, show booking and play-limit platform (Brief #06).
**Updated:** 2026-12-12 18:05 IST · manager: DeepSeek · planners: Antigravity (Gemini 4 Hydrogen)

---

## 1. Snapshot

| Area | State | Evidence |
| --- | --- | --- |
| Monorepo + compose stack | ✅ done | 13 packages, 5 containers healthy, `doctor:env` 20/21 |
| Database + earn engine | ✅ done | 17 tables, migration, seed, 14 tests |
| Core write path | ✅ done | wallet/booking/limits/sessions/idempotency, 33 tests |
| Web BFF (GraphQL) | ✅ done | 8 tests, live login/wallet/earn preview |
| Mobile BFF (REST) | ✅ done | 6 tests, OpenAPI 3.1 + Scalar + ETag |
| CDC spine | ✅ done | Debezium → Redpanda, 4 workers, smoke 3/3 hops |
| Web UI (shell + 3 MFEs) | ✅ done | T1–T6a committed, each lane gated |
| PWA + final smoke | ✅ done | T7: 8/8 headless checks; manifest + SW served from :3000 |
| Android wrapper | ✅ final APK + emulator-verified | 13.7 MB bundled; Android 17 emulator: login, wallet, venues, ×3 badge, SSE Live |
| Legacy SOAP | 🟡 stub only | JDK SOAP server runs; real JAX-WS + adapter pending |
| Observability | 🟡 partial | OTel package + `otel-lgtm` profile; traces/dashboards/alerts pending |
| Security CI | ⏸ deferred by request | CI stub (typecheck/lint/test) only |
| Demo + slides + video | ⏳ not started | — |
| Automated tests | ✅ 75 unit + 12 API + 15 UI | `pnpm test:all` green |

**Prototype verdict:** the web app runs end-to-end on the seeded data (login → wallet → booking → check-in → limits → live SSE), and the Android APK is built. **Nothing blocks a demo.** Remaining work is P7–P10: legacy hardening, observability, security CI, and the submission package.

---

## 2. Phase board

| Phase | Scope | State | Remaining |
| --- | --- | --- | --- |
| P0 | repo, compose, doctor, CI stub | ✅ | — |
| P1 | schema, migration, seed, `quoteEarn` | ✅ | — |
| P2 | wallet, booking, limits, auth, idempotency | ✅ | — |
| P3 | `bff-web` GraphQL + `bff-mobile` REST | ✅ | — |
| P4 | Debezium, Redpanda, 4 workers, SSE, DLQ | ✅ | — |
| P5 | shell + loyalty/shows/limits MFEs + SSE | ✅ | — |
| P6 | Capacitor wrapper + APK | ✅ | — |
| P7 | real JAX-WS + `legacy-adapter` + DLQ replay | ⏳ 25% | 45–60 min |
| P8 | OTel traces, Grafana, 4 alerts, k6 | ⏳ 20% | 60–90 min |
| P9 | Semgrep/Gitleaks/Trivy/zizmor + CodeRabbit + blocked PR | ⏳ 0% (deferred) | 45–60 min |
| P10 | deck, video, rehearsals, submission | ⏳ 0% | 90–120 min |

**Estimate to a complete submission:** ~4.5–5.5 h wall clock including one review pass and buffer.
Cut list if time is short: P7 live call → P8 alerts → P9 ZAP (never cut the blocked PR).

---

## 3. Run it

```bash
pnpm install
pnpm docker:up                 # postgres, mongo, redpanda, console, debezium
pnpm db:reset && pnpm db:seed  # pristine demo data
pnpm cdc:register              # once per stack boot
pnpm --filter @resort/workers start          # 4 consumers + SSE :4010
pnpm --filter @resort/bff-web start          # :4001
pnpm --filter @resort/bff-mobile start       # :4002
pnpm --filter @resort/web-shell dev          # :3000
pnpm --filter @resort/mfe-loyalty dev        # :3001
pnpm --filter @resort/mfe-shows dev          # :3002
pnpm --filter @resort/mfe-limits dev         # :3003
```

| Port | Service |
| --- | --- |
| 3000 | web shell (proxy `/graphql` → 4001, `/events` → 4010) |
| 3001–3003 | MF2 remotes |
| 4001 / 4002 | web GraphQL BFF / mobile REST BFF |
| 4010 | SSE fan-out |
| 8080 / 8083 | Redpanda Console / Kafka Connect |
| 5432 / 27017 / 6379 / 9092 | Postgres / Mongo / Valkey / Kafka API |

**Demo accounts** (password `demo1234`): `guest@demo.resort` (GOLD, 12,400 pts),
`staff@demo.resort` (Marina), `admin@demo.resort` (group admin).

**Android:** `JAVA_HOME=/home/jvn/.jdks/jdk-21 ANDROID_HOME=/home/jvn/Android/Sdk pnpm --filter @resort/mobile run build:android`
→ `apps/mobile-capacitor/android/app/build/outputs/apk/debug/app-debug.apk`.

---

## 4. Tests — current pass state

Run everything: `pnpm test:all` (gates → unit → mobile unit → stack up → API smoke → UI smoke).

| Suite | Count | Result | Command |
| --- | --- | --- | --- |
| Unit + integration | **75** | ✅ | `pnpm test` |
| API smoke (incl. CDC) | **12** | ✅ | `pnpm smoke:api --cdc` |
| UI E2E (headless Chrome/CDP) | **15** | ✅ | `pnpm smoke:ui` |
| Mobile `www` assembly | **3** | ✅ | `pnpm --filter @resort/mobile test` |
| Android APK build | 1 | ✅ | `pnpm --filter @resort/mobile run build:android` |
| Android emulator (agent-driven) | 1 flow | ✅ | install + login + wallet/venues + SSE on Android 17 |

Per package: core 33 · bff-web 8 · bff-mobile 6 · workers 3 · web-shell 4 · mfe-loyalty 6 ·
mfe-shows 6 · mfe-limits 6 · mobile 3.

UI E2E checks: title, login cookie, wallet 12,400/GOLD, ×3 badge, venue list, group-wide limits,
SSE `Live`, manifest + SW, offline drawer, empty state, zero uncaught exceptions.

**Not covered yet:** visual regression, cross-browser (Chromium only), native camera/biometric on
a device, load tests (P8), security scans (P9). The emulator run covers the WebView UI;
the native camera/biometric adapters are exported but not wired into the shell yet.

## 5. Known gaps (accepted for the prototype)

1. **BFFs read catalog tables with Drizzle directly** — core has no read API yet. Rule says only
   `packages/core` talks to Postgres; follow-up is a core read module.
2. **`ledger` GraphQL type has no `propertyId`** — ledger rows can't show the property name.
3. **Persisted queries** register 4 operations; strict mode is off for the demo.
4. **No top-up or self-lock mutation** — the limits UI shows an honest blocked-top-up demo.
5. **No admin earn-rate/boost-band editor** — occupancy override is live; rules are read-only.
6. **Check-in emits two SSE events** (`wallet.credited` + `reservation.checked_in`) → two toasts.
7. **APK networking** — the bundled APK has no reachable BFF and shows the offline screen. For live emulator testing, build with `CAP_SERVER_URL=http://localhost:3000` and `adb reverse` 3000–3003 (documented in RUNBOOK).
8. **Internal npm scope is `@resort/*`**, compose project name and DB `resort` unchanged, app id
   `com.resort.rewards`; product brand is **Heimdall** (rename is cosmetic, deferred).
9. **JAX-WS not installed** — `apps/legacy-soap` currently uses the JDK HttpServer stub.
10. **No visual-regression or cross-browser suite**; web E2E is Chromium-only. Android 17 emulator was verified manually/agent-driven; native camera and biometric prompts are not wired into the UI.

---

## 6. Document map (root = source of truth)

| File | Purpose |
| --- | --- |
| `README.md` | what Heimdall is, quick start, demo |
| `ARCHITECTURE.md` | design + §8 as-built (ports, APIs, workers, deviations) |
| `PROGRESS.md` | this file — state, gaps, estimates |
| `PROBLEM_STATEMENT.md` | the hackathon brief, verbatim |
| `RUNBOOK.md` | run, demo, test and troubleshoot commands |
| `docs/DEMO-CHECKLIST.md` | full UI feature checklist + recording run-of-show |
| `AGENTS.md` | build contract + swarm protocol |
| `docs/10-PHASED-EXECUTION-PLAN.md` | phase ladder and lanes |
| `docs/state/LOGBOOK.md` | append-only journal |
| `.swarm/plans/` · `.swarm/logs/` | planner packets, lane logs, run log |

## 7. Update rules

- Every gate: update `PROGRESS.md` snapshot + `docs/state/LOGBOOK.md`.
- Every schema/API/port change: update `ARCHITECTURE.md` §8 in the same commit.
- Every deviation: add it to §4 above and to the lane log.
- Never rename a phase tag; add a new one.

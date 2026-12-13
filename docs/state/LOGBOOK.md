# LOGBOOK — append-only build journal

Rules: newest entry at the bottom. Every entry states **what**, **command**, **result**, **next**.
Never rewrite history; corrections are new entries. This is the manager's audit trail.

---

## 2026-12-12 — Plan approved, P0 started

**Context**
- Problem statement transcribed → `PROBLEM_STATEMENT.md`.
- Architecture locked → `ARCHITECTURE.md` (§5 earn model added).
- Execution plan → `docs/10-PHASED-EXECUTION-PLAN.md`.
- Orchestration state files created.

**Environment audit**

| Check | Result |
| --- | --- |
| node | v26.3.0 |
| pnpm | 12.26.0 |
| docker | 29.10.1 |
| compose | 5.8.0 |
| java | OpenJDK 25.0.5.1 |
| gradle | available (system) |
| RAM / disk | 15 GiB total, 7.9 GiB available / 166 GiB free |
| registry | reachable (`npm view` OK) |
| images | postgres:18-alpine, mongo:8, valkey/valkey:9-alpine, redpandadata/redpanda, grafana/otel-lgtm all resolvable |

**Decision:** TypeScript pinned to 5.9.3, not 7.0.2 — `typescript-eslint@8.75` declares
`typescript <6.1.0`; TS 7 would break lint on day one for zero benefit.
ESLint 10, Vitest 5, Vite 8, React 19.3, Hono 5, GraphQL 17 / Yoga 6, Drizzle 0.45.

**P0 deliverables written**
- Root: `package.json`, `pnpm-workspace.yaml`, `turbo.json`, `tsconfig.base.json`,
  `eslint.config.mjs`, `.prettierrc.json`, `.env.example`, `AGENTS.md`.
- `docker-compose.yml`: postgres 18 (`wal_level=logical`), mongo 8 (`rs0`, 256 MB cache),
  valkey 9 (256 MB LRU), redpanda (1 GB), console, opt-in `otel-lgtm` (profile `observe`).
- `scripts/doctor.ts`: 18 real checks (toolchain, containers, `wal_level`, replica set, ports, capacity).
- `packages/`: contracts (tiers/categories/thresholds), core (config + tests),
  domain (transport + query client), ui (Button), observability (OTel + pino).
- `apps/`: bff-web, bff-mobile, workers, web-shell, mfe-loyalty, mfe-shows, mfe-limits,
  mobile-capacitor, legacy-soap (JDK-only SOAP stub).
- `.github/workflows/ci.yml` stub.

**Next:** `pnpm install` → `pnpm typecheck` / `lint` / `test` → `docker compose up -d --wait` → `pnpm doctor:env`.

---

## 2026-12-12 13:26 IST — Dependencies installed

**What:** installed the full workspace (438 packages) with pnpm 12.
**Command:** `pnpm install`
**Result:** `ERR_PNPM_IGNORED_BUILDS` — pnpm 12 blocks postinstall scripts by default
(`esbuild@0.28.2`, `protobufjs@7.6.6`).
**Fix:** added `onlyBuiltDependencies: [esbuild, protobufjs]` to `pnpm-workspace.yaml`, then
`pnpm approve-builds --all`. Install completed; "Lockfile passes supply-chain policies".
**Note:** pnpm rewrote `pnpm-workspace.yaml` adding `minimumReleaseAgeExclude` entries for
`@capacitor/*` and `eslint@10.17.0`. This is pnpm's supply-chain gate, not drift.

---

## 2026-12-12 13:28 IST — Toolchain green, stack boot failed once

**Commands:** `pnpm typecheck` → 13/13 · `pnpm lint` → 13/13 · `pnpm test` → 12 tests.
**Failure:** `docker compose up -d --wait` → `container resort-postgres is unhealthy`.
**Root cause:** Postgres 18 images changed the data layout. Mounting a volume at
`/var/lib/postgresql/data` is rejected; the supported mount is `/var/lib/postgresql`
(data lives in a versioned subdirectory so `pg_upgrade --link` works).
**Fix:** changed the volume target, removed the one bad volume, re-upped. All five
services healthy (postgres, mongo rs0 PRIMARY, valkey, redpanda, console).

---

## 2026-12-12 13:29 IST — `pnpm doctor` collision

**Symptom:** `pnpm doctor` ran pnpm's built-in doctor, not `scripts/doctor.ts` (20 checks
that would never have run in the gate).
**Fix:** renamed the script to `doctor:env`; updated `AGENTS.md`, the phase plan, and state
files. Lesson: never name a package script after a pnpm subcommand.

---

## 2026-12-12 13:30 IST — Java is a JRE-only host

**Symptom:** `gradle build` failed — no `javac` on the machine, `/usr/lib/jvm/java-25-openjdk`
is a JRE (`Toolchain installation ... does not provide [JAVA_COMPILER]`).
**Fix:** added the Gradle toolchain resolver plugin (`foojay-resolver-convention 1.0.0`) to
`apps/legacy-soap/settings.gradle.kts`, pinned toolchain 21. Gradle auto-provisions the JDK;
`gradle build` is green and produces `CageAccountingServer.class`.
**Verified live:** `java -cp build/classes/java/main ...` → `/healthz` = ok, `POST /cage`
returns a SOAP envelope with `getMemberBalanceResponse`.

---

## 2026-12-12 13:33 IST — P0 gate green, tagged

**Commands and results**
- `pnpm gate:0` → typecheck 13/13, lint 13/13, tests 12/12, doctor 20/21 (0 required failures).
- `bff-web :4001/healthz` → `{"status":"ok","service":"bff-web","version":"0.1.0"}`.
- `bff-mobile :4002/api/v1/health` → `{"status":"ok","api":"v1","version":"0.1.0"}`.
- Only warning: `.env` not created (dev defaults in `packages/core` cover local boot).

**Tag:** `phase-0`.
**Next:** P1 — Drizzle schema + migrations + seed + `quoteEarn()` + invariant tests.
Lane L0 only; children can start once `packages/contracts` freezes.

---

## 2026-12-12 14:33 IST — P1 complete (schema + earning engine)

**Delivered**
- `packages/core/src/db/schema.ts`: 17 tables — resort_groups, properties, property_metrics,
  accounts, passkeys, loyalty_wallets, loyalty_ledger, earn_rules, boost_bands, earn_thresholds,
  shows, perks, reservations (frozen earn snapshot), play_limits (no property_id), idempotency_keys,
  outbox, processed_events. 9 enums, checks for non-negative points and 1x–3x boost range.
- `packages/core/src/earn/quote.ts`: pure `pickRule` / `pickBoostBand` / `pickThreshold` /
  `quoteEarn`; same function will power quote and commit.
- `scripts/db/reset.ts` + `scripts/db/seed.ts`: 3 properties (32% / 55% / 78% occupancy),
  3 accounts (guest Gold 12,400 pts / 62,000 credits, group admin, marina staff), 7 venues,
  3 perks, seeded ledger that sums exactly to the wallet.
- `packages/core/src/db/db.test.ts`: ledger sum, idempotency replay rejected, negative wallet
  rejected by check constraint, play_limits has no property_id, outbox row written.
- Migration: `drizzle/migrations/0000_stale_hellfire_club.sql`.

**Gate:** `pnpm gate:p1` → reset + seed + 5 DB tests + 9 earn tests, all green.

**Bugs found and fixed**
1. `pickBoostBand` sorted descending, returning 1.5x at 32% instead of 3x. Now sorts ascending
   (tightest band above occupancy). Caught by the band-selection test — the reason tests exist.
2. `db:reset` dropped `public` but not the `drizzle` schema where the migration journal lives,
   so `migrate` thought everything was applied and the seed hit `42P01`. Reset now drops both.

**Docs aligned:** base rates in `ARCHITECTURE.md` corrected to 1 pt/$ (so the 3,750-pt
$1,000 / 3x / threshold example is arithmetically true), tier bonus to 25/50/100 bps.

**Tag:** `phase-1`.
**Next:** P2 — write path (wallet credit/debit with ledger + outbox in one transaction, booking,
limits, auth session, idempotency middleware).

---


## 2026-12-12 15:20 IST — P4 complete (CDC spine) + swarm protocol

**Delivered**
- `infra/debezium/postgres-outbox.json`: Postgres connector 3.0 with `pgoutput`, EventRouter to
  `domain.${aggregate_type}.v1`, JSON payload expansion, filtered publication.
- `docker-compose.yml`: `debezium/connect:3.0.0.Final` on :8083 with Connect healthcheck.
- `apps/workers`: four real consumers — `valkey-invalidator` (SCAN + UNLINK tag eviction),
  `mongo-projector` (`_id = eventId`, replay-safe), `sse-fanout` (SSE :4010, heartbeats),
  `legacy-settler` (async SOAP + DLQ + 30s circuit breaker).
- `scripts/cdc/register.ts` (Connect REST, waits for RUNNING) and `scripts/cdc/smoke.ts`
  (outbox INSERT -> broker -> Mongo -> Valkey with deadlines).
- `tsconfig.scripts.json` + `typecheck:scripts`; scripts are now typechecked in `gate:0`.

**Measured (smoke, run 3)**
- Debezium -> Redpanda: **932 ms** (cold consumer group; earlier broker hop was 462 ms).
- mongo-projector: document `_id` present.
- valkey-invalidator: deleted `wallet:smoke-…:v1`, `deleted=1`, worker lag 935 ms.
- `pnpm cdc:smoke` -> **3/3 hops**.

**Bugs found and fixed**
1. EventRouter forwards only the `payload` column, so consumers saw `eventType` missing and the
   invalidator matched no keys. `writeOutbox` now embeds `eventId`, `eventType`,
   `aggregateType`, `occurredAt` in the payload (and reuses the row id as `eventId`).
2. Smoke hung after failure because the Kafka consumer was never disconnected. Now disconnects
   in `finally` and calls `process.exit` after cleanup.
3. Smoke consumer joined the group after producing, so it missed its own event. Subscribes
   `fromBeginning: true` and filters by eventId.

**Swarm process added to AGENTS.md** (required for long-running work): Antigravity
(`antigravity/gemini-4-hydrogen`) plans in T1/T2 packets under `.swarm/plans/`; manager
validates TOUCH disjointness and command gates, dispatches one worker per lane, proves the
gate, commits, updates state. Planner dispatched for P5/P6:
`node:delegated-task:…72bc4628…` (status: starting).

**Tag:** `phase-4` (P3 still in flight in two BFF lanes).

---

## 2026-12-12 15:26 IST — Antigravity plan received, T1 dispatched

**Planner result:** `gemini-4-hydrogen-high` returned 8 packets (T1–T8) for P5/P6.
Saved to `.swarm/plans/p5-p6-web-mobile.md` with dependency order
`T1 -> T2 -> (T3 ∥ T4 ∥ T5) -> T6 -> T7 -> T8`.

**Manager validation**
- TOUCH globs are disjoint within each parallel wave; T3/T4/T5 never overlap.
- Every DONE WHEN is a command; T8 adds the APK artifact check.
- Allowed additions are existing lockfile versions only (`@tanstack/react-query`,
  `@rspack/dev-server`) — no registry fetch.
- Accepted risks: admin earn-rate/boost-band edits are read-only in the prototype
  (occupancy override is live); persisted-query strict mode stays off; Android
  testing deferred.
- Host has Android SDK (`/home/jvn/Android/Sdk`, platforms 35/36/37, build-tools 36),
  so T8 is feasible with `ANDROID_HOME` set in its build script.

**Dispatch:** T1 (Rspack 2 + MF2 foundation) to DeepSeek worker
`ses_d967654f9ffe…`. BFF lanes L2/L3 still in flight; no file overlap.

**Next:** T1 gate -> T2 -> parallel T3/T4/T5 -> T6 -> T7 (P5 done) -> T8 (P6).

---

## 2026-12-12 15:34 IST — L3 (bff-mobile) green + core idempotency fix

**Lane report:** `apps/bff-mobile` now serves 15 routes over bearer auth, with OpenAPI 3.1
at `/openapi.json`, Scalar at `/docs`, ETag/304 on the two catalog reads, structured errors,
and idempotent booking. Gate run by the manager: typecheck 0, 6/6 tests, lint 0.

**Bug found by the lane (real):** `isUniqueViolation` only inspected the top-level error.
Drizzle wraps Postgres `23505` in `DrizzleQueryError.cause`, so a replay threw instead of
returning the stored response. Fixed in L1 by walking the cause chain (max 5 levels) and
added a regression test that claims the same key twice and asserts the stored response.
Core suite is now **32/32**.

**Accepted deviations:** `/api/v1/me` returns `{ account }`; wallet is flat with
`tierProgress`; `internal_error` added for unexpected 500s; the lane re-reads the
idempotency row as a local workaround (harmless now that core is fixed).

**Note:** lane tests leave one CONFIRMED reservation and one idempotency key in the seed DB.
Run `pnpm db:reset && pnpm db:seed` before the pristine demo.

**Next:** wait for L2 (bff-web), then tag `phase-3`; T1 (MF2) is still in flight.

---

## 2026-12-12 15:42 IST — L2 (bff-web) green, phase-3 complete

**Lane report:** GraphQL Yoga + Pothos at `/graphql`; cookie session; 4-operation persisted-query
registry with strict mode; DataLoader per request; 8 tests green. Earn math asserted at
**4,500 points** for Marina Bay ROOM / $1,000 (1,000 base + 250 tier, x3 = 3,750, + 750 threshold).

**Manager gate:** typecheck 0, **8/8 tests**, lint 0. Reset + seed before the run.

**Live proof (curl against the running server):**
- `POST /graphql { login }` -> `{ email: guest@demo.resort, role: GUEST }` with HttpOnly cookie
- `{ wallet }` -> `{ points: 12400, tier: GOLD, tierCredits: 62000 }`
- `{ properties }` -> marina-bay 32, riverbend 55, summit 78
- `bff-mobile POST /api/v1/auth/login` -> bearer token + account

**Accepted deviations**
1. `bff-web` reads `properties`/`shows`/`perks`/`property_metrics` with Drizzle directly (core has no
   read API). Stretches the "only core talks to Postgres" rule; follow-up is a core read module.
2. `PERSISTED_QUERIES` is read from `process.env` in the BFF (not in `loadConfig`). Move to core later.
3. `bookShow` mints a per-request key if the header is missing; web client will always send one.
4. Group-wide perks are tagged with the member's property because `loyalty_ledger.property_id` is NOT NULL.
5. `/events` still 501 — T6 wires SSE into the shell directly from `:4010`.

**Tag:** `phase-3`.

---

## 2026-12-12 15:55 IST — T1 (MF2 foundation) green, T2 dispatched

**T1 report:** Rspack 2 + MF2 configs for shell + 3 remotes; eager host singletons
(react, react-dom, react-query); `RemoteErrorBoundary` + `RemoteLoading`; dev proxy
`/graphql` -> :4001, `/events` -> :4010; prod remotes under `/remotes/*`. Each remote exposes
`./Widget` with `remoteEntry.js` and CORS.

**Manager gate (clean rebuild):** typecheck 0, build 0, lint 0.
Artifacts: `web-shell/dist/index.html` 342 B; `remoteEntry.js` 125,358 / 125,339 / 125,349 B.

**Runtime proof (lane):** headless Chrome renders all three remotes standalone; from :3000
`mfe_loyalty.init({}) -> get("./Widget")` resolves; `curl -I` shows `Access-Control-Allow-Origin: *`;
`POST /graphql` through the shell proxy returns 200.

**Deviation accepted:** remote `main.tsx` uses an async bootstrap (no JSX in the entry) because
non-eager shared React breaks MF2 `loadShareSync` at startup. Host is the only eager side.
`pnpm-lock.yaml` gained +21 lines from an offline install of already-locked versions.

**Tag:** none (T1 is inside P5; phase tag comes after T7).

**Dispatch:** T2 (shell auth, roles, property switcher, remote mounting) to L4 worker
`ses_d966aad1…`. Widgets are mounted without props until T3-T5 widen their signatures; T6
passes the property context.

---

## 2026-12-12 16:05 IST — T2 green, three MFE lanes dispatched

**T2 report:** same-origin GraphQL client (`credentials: include`, typed errors, idempotency key
helper), boot on `me`, Login screen with guest/staff/admin demo buttons, ShellContext with
role-pinned property switching, role-gated dashboard, three remotes mounted via `React.lazy`
named-export mapping inside `RemoteErrorBoundary` + `Suspense`.

**Manager gate:** typecheck 0, lint 0, build 0, dev server 200 with `<title>Resort Rewards</title>`.
Commit `e267df5`.

**Parallel wave:** T3 (mfe-loyalty), T4 (mfe-shows), T5 (mfe-limits) dispatched to three workers
with disjoint globs. Shared prop contract pinned by the manager to prevent signature drift:
`ShellScope { accountId?, role?, propertyId?, propertySlug?, propertyName? }`; widgets default
to marina-bay and degrade to a sign-in card when unauthenticated. T6 passes the real values.

**Next:** gate each MFE lane, then T6 (SSE + offline passes + scope wiring) -> T7 (PWA + smoke)
-> T8 (Capacitor APK).

---

## 2026-12-12 16:18 IST — parallel expansion: 5 workers + 2 planners

**Concurrency now in flight**
| Slot | Agent | Packet |
| --- | --- | --- |
| planner | Antigravity (first) | done: T1-T8 plan |
| planner #2 | Antigravity | integration review (contract matrix, prop/SSE contracts, review checklist) |
| L4 | worker | T3 mfe-loyalty |
| L4 | worker | T4 mfe-shows |
| L4 | worker | T5 mfe-limits |
| L4 | worker | T6a shell SSE + scope wiring + offline drawer |
| L5 | worker | T8 Capacitor APK (JDK 21 at /home/jvn/.jdks/jdk-21, SDK at /home/jvn/Android/Sdk) |

**Communication:** hub-and-spoke. Workers append `.swarm/logs/<lane>-<packet>.md`; the manager
owns `.swarm/logs/2026-12-12-run.md` and consolidates into this logbook. Concurrency ceiling
5 workers + 1 planner, one writer per lane. The first planner dispatch had a template-string
quoting error and was re-driven; both planners are read-only.

**Risk:** T6a rebuilds `web-shell/dist` while T8 copies it. T8's APK is a dry run; a final
rebuild runs after T7. Five workers share 5.7 GiB free RAM; Gradle is the heavy one.

---

## 2026-12-12 16:23 IST — T3 (mfe-loyalty) green

**Lane:** wallet card with tier progress, ledger with ×N badges, perk redemption with
Idempotency-Key, admin occupancy editor with live band preview and an `earnPreview` ROOM probe,
GAMING marked non-boosted. Query keys `wallet`, `ledger`, `perks`, `properties` so T6a
invalidation reaches them. `ShellScope` optional props; sign-in card on unauthorized.

**Manager gate:** typecheck 0, lint 0, build 0; `remoteEntry.js` 125,810 B.

**Deviation:** ledger rows cannot show a property label because the BFF `LedgerEntry` type
exposes no `propertyId`. Accepted for the prototype; the wallet header shows the property.
Follow-up: add `propertyId` to the GraphQL ledger type.

**Commit:** T3 lane.

---

## 2026-12-12 16:28 IST — planner #2 integration review

**Review artifact:** `.swarm/plans/p5-integration-review.md`.

Key findings and decisions:
- **SSE fan-out is global.** The shell must filter account-scoped events by
  `payload.accountId === account.id`; `property.*` goes to everyone. T6a steered to add the
  filter, eventId dedupe (check-in emits `wallet.credited` + `reservation.checked_in`), and
  invalidation of nine root key prefixes (`wallet`, `ledger`, `shows`, `reservations`,
  `limits`, `earnPreview`, `earn-preview`, `properties`, `shell`).
- **Prop contract was not type-safe.** `remotes.d.ts` used `Record<string, unknown>` and
  `selectedPropertyId` is `string | null`. T6a steered to add `src/shell/scope.ts` and typed
  ambient declarations, coercing null to undefined.
- **Contract gaps accepted:** ledger has no `propertyId`; reservations have no show/property
  join; `cancelReservation` returns a bare `Reservation`; `setLimits` cannot unlock and there is
  no top-up/self-lock mutation. T5 must simulate the blocked top-up honestly.
- **T7 refinements:** add `CopyRspackPlugin` for `public/**`, register `sw.js` only outside
  Capacitor, network-only for `/graphql`/`/events`/`remoteEntry.js`, run smoke with
  `PERSISTED_QUERIES` unset.
- **T8 refinements:** `webDir: "www"` plus remoteEntry artifact checks; final APK rebuild after T7.

All items are now in the planner review file and the 10-item commit checklist.

---

## 2026-12-12 16:33 IST — T5 and T8 green

**T5 (mfe-limits)** — live limits query, `setLimits` + `simulateSpend` with Idempotency-Key,
spend meter, session timer, server-authoritative lock banner. No property field in any
document or query key (checklist item 6 passes). No top-up mutation exists, so the "top up"
button is an honest local guard labelled demo. Gate: typecheck/lint/build 0; artifact
125,759 B. Commit `T5`.

**T8 (Capacitor)** — `webDir: "www"`; `assemble-www` copies shell + three remotes into
`www/remotes/*`; camera QR, Preferences pass mirror, App resume lifecycle, WebAuthn biometric
fallback; generated Android project (AGP 9.4.1, Gradle 9.8.2, compileSdk 37).
`app-debug.apk` = 12,496,256 B (SHA-256 `69b4ebe1…6989`), inside-APK assets verified.
Dry run only: final rebuild after T7. Commit `b259172`.

**Still in flight:** T4 (shows) and T6a (shell SSE/scope). Next: their gates, full workspace
typecheck/lint/test, T7 PWA + smoke, final APK.

---

## 2026-12-12 16:40 IST — T6a green (live shell)

**Delivered:** `useLiveEvents(accountId)` opens SSE only when authenticated, filters personal
events by `payload.accountId`, keeps `property.*` global, dedupes by `lastEventId`, keeps a
5-toast strip for 8s, and invalidates nine root prefixes through the shared QueryClient.
Connection dot shows live / connecting / offline. Offline pass drawer reads
`resort.offlinePasses.v1` via a portal (header backdrop-filter creates a containing block).

**Planner corrections applied:** typed `ShellScope` in `src/shell/scope.ts` and
`remotes.d.ts`; `propertyId: selectedPropertyId ?? undefined`; no `Record<string, unknown>`;
dedupe by eventId; all nine prefixes invalidated. Personal-event filter verified by grep.

**Gate:** typecheck 0, lint 0, build 0. Commit `944b7d3`.

**Note:** check-in still produces two distinct toasts (wallet.credited + reservation.checked_in)
because they are distinct eventIds; the 5-toast cap bounds the noise. Accepted for the demo.

**Remaining:** T4 (shows) only. Then workspace-wide typecheck/lint/test, T7 PWA + smoke, final APK.

---

## 2026-12-12 16:56 IST — T4 green, venue-category fix, workspace gate green

**T4 (mfe-shows)** — venue cards, per-venue `earnPreview`, itemised breakdown, xN badge,
idempotent `bookShow`, cancel restoring inventory, deterministic 21x21 SVG pass persisted to
`resort.offlinePasses.v1`, staff check-in with optional BarcodeDetector camera. Live smoke
(headless Chrome): 3 marina venues, 3x badge, preview 220+55+550=825, booking writes a pass,
cancel restores. Gate: typecheck/lint/build 0; artifact 125,749 B. Commit `T4`.

**Correctness fix (manager, L1):** `createReservation` always quoted category `SHOW`, so a
dining or table venue previewed at one rate and committed at another. It now maps venue kind
to `DINING`/`TABLE`/`SHOW` and check-in uses the matched ledger source. Regression test: a
$100 DINING booking quotes 375, not the SHOW-rate 225. Core suite 33/33.

**Full workspace gate:** typecheck 13/13, lint 13/13, test 13/13, build 13/13.

**Dispatch:** T7 (PWA manifest + service worker + CopyRspackPlugin + 8-step smoke) to
`ses_d964fe4d…`. DB reset + seeded pristine before the run.

**Next:** T7 gate, final APK rebuild, tag P5/P6.

---

## 2026-12-12 17:12 IST — rebrand to Heimdall + root documentation

**Brand:** product name is **Heimdall** in every user-facing string: shell header/login/boot,
MFE standalone titles, Capacitor `appName`, manifest/sw (T7 apply), README and docs.
Internal npm scope `@resort/*`, compose project, DB `resort`, Android app id
`com.resort.rewards` are retained on purpose; renaming them is cosmetic and would break
imports, volumes and signing. Recorded in AGENTS.md and ARCHITECTURE §8.6.

**New root docs**
- `PROGRESS.md`: snapshot, phase board, run commands, known gaps, remaining estimates
  (prototype 20–30 min; full submission ~5–6 h).
- `README.md`: rewritten as the Heimdall entry point (what works, stack, quick start, ports,
  layout, docs map).
- `ARCHITECTURE.md` §8 "As built": services/ports, 17-table model + invariants, GraphQL/REST
  surface, event spine, gates, accepted deviations, demo commands.
- `AGENTS.md`: project identity + documentation-maintenance rules (docs update in the same
  commit as the change).

**Gate:** workspace typecheck 13/13, lint 13/13; MFE builds 3/3; mobile typecheck 0.

---

## 2026-12-12 17:28 IST — T7 green, P5/P6 complete

**T7 (PWA + smoke)** — manifest (`Heimdall`, standalone, #0b0b0b), SVG icon, service worker
(`heimdall-shell-v1` / `heimdall-runtime-v1`, network-only for `/graphql`, `/events`,
`remoteEntry.js`, network-first navigation with offline shell), `CopyRspackPlugin`, deferred
registration skipped inside Capacitor. Artifacts: manifest 531 B, sw.js 2,784 B, index 1,204 B.

**8/8 smoke (headless Chrome via CDP, fresh profile):** shell + title + zero console errors;
guest login cookie and `me`; GOLD/12,400 + marina-bay 32% + 3x; three venues with itemised
preview; group-wide limits; manifest/SW fetch + active caches; SSE dot `Live`; offline drawer
auto-opened with `0 passes stored`.

**Manager final check:** shell :3000 returns `<title>Heimdall</title>`, manifest/SW 200,
login + wallet through the shell proxy returns 12,400/GOLD. Workspace gate re-run:
typecheck 13/13, lint 13/13, test 13/13, build 13/13.

**Final APK:** 14,257,711 B, `app_name`/`title_activity_main` = Heimdall, www remotes embedded
(59 files under `assets/public/remotes`), SHA-256 `bbc3dab5…`.
Rebuild: `JAVA_HOME=/home/jvn/.jdks/jdk-21 ANDROID_HOME=/home/jvn/Android/Sdk pnpm --filter @resort/mobile run build:android`.

**Tags:** `phase-5`, `phase-6`. Remaining: P7 legacy, P8 observability, P9 security, P10 demo.

---

## 2026-12-12 17:55 IST — runbook, stack scripts, real UI/mobile tests

**Scripts**
- `scripts/stack.sh up|down|status`: containers → db reset/seed → cdc register → 7 app
  processes with PID files and `.run/logs/*.log`; waits for every port; stops process groups.
- `scripts/smoke-api.sh`: 12 checks incl. login cookie, wallet 12,400/GOLD, properties,
  mobile bearer, PWA assets, SSE, optional CDC.
- `scripts/e2e-ui.mjs`: dependency-free CDP driver for headless Chrome (15 checks).
- `scripts/test-all.sh`: gates → unit → build → mobile unit → stack → API → UI.

**Tests added** (previously UI/mobile had zero automated tests)
- web-shell offline pass parser (4)
- mfe-loyalty tier/boost math (6)
- mfe-shows matrix + pass list (6)
- mfe-limits parse/guards/keys (6)
- mobile `assemble-www` (3) — refactored to an exported function with a CLI guard
- `vitest` pinned as a devDependency in the five app packages

**Bugs found by the tests**
1. `mfe-shows` test destructuring tripped `noUncheckedIndexedAccess`; fixed with a const tuple.
2. E2E SSE selector looked for a leaf node, but the live dot has a child span; switched to
   `[role="status"]` text.
3. `db:reset` dropped the tables inside the CDC publication, leaving it empty → Debezium
   streamed nothing until `ALTER PUBLICATION`. Reset now re-arms the publication after migrate.
4. `stack.sh` restarted too fast and hit its own dying ports; stop now waits/kills the group and
   `up` waits for all app ports to be free.

**Results:** unit **75**, API **12/12**, UI **15/15**, mobile **3/3**, APK build ✅.
`bash scripts/test-all.sh` → exit 0, "All Heimdall checks passed."

---

## 2026-12-12 18:05 IST — Android emulator verification

**Setup:** AVD `Medium_Phone` (Android 17, x86_64) booted on this host; the device panel tool needed
`cmdline-tools/latest` which was missing from the SDK, so it was installed with `sdkmanager`
(outside the repo).

**Bundled APK:** installed and launched. Heimdall renders correctly and shows the honest offline
card ("We could not load your session") because the WebView has no BFF. Branding check found the
monogram still said **RR**; changed to **H**.

**Live dev APK:** built with `CAP_SERVER_URL=http://localhost:3000` plus `adb reverse` for
3000–3003. In the emulator: guest login succeeded, header showed Ava Chen / GUEST / Marina Bay 32%,
SSE dot **LIVE**, wallet GOLD **12,400 pts**, tier progress 62,000/75,000, perks, ledger entries,
venue list with **×3** badge. Screenshots captured.

**Fixes/docs:** `capacitor.config.ts` supports the env-driven dev server (unset in production);
`BrandMark` is now H. RUNBOOK §7 documents both APK modes and the exact env. The production
(bundled) APK was rebuilt afterwards (13,737,331 B, no `server.url`). The dev APK remains
installed on the emulator for manual testing while the stack is up.

**Not verified:** native camera capture and biometric prompts are not wired into the shell yet
(adapters only). The emulator test covers the WebView UI and API, not those plugins.

---

## 2026-12-12 18:45 IST — Redesign wave R0–R6 (Bauhaus, light-first, real QR)

**Design:** `docs/12-DESIGN-LANGUAGE.md` defines "The Watchman": light paper palette, three
primaries as signals (red = stop, yellow = boost, blue = action), 2 px borders, 0–2 px radii,
hard shadows, Space Grotesk + Inter, 20 hand-drawn line icons, and "The Gate" mark. `docs/13-REDESIGN-PLAN.md`
holds the R-ladder and the P7/P8 continuation packets. Planner of record: Hydrogen (plan file at
`.swarm/plans/r1-r6-redesign.md`).

**Shell (R1):** app bar with mark/property/theme/account, role-aware 5-tab phone nav
(Home · Wallet · Book · Limits · Desk for staff), desktop rail, new summary Home, poster login,
account sheet with property switcher and theme toggle (`heimdall.theme`, OS fallback).

**MFEs (R2–R4):** Wallet hero + 3-up perk scroller + collapsed ledger in a sheet; Book segmented
Tonight/Bookings/Passes + filter chips + venue sheet with seat stepper and one blue action;
Limits status sentence + cap bar + timer ring + one "Adjust limit" sheet, demo tools collapsed.
All queries/mutations/idempotency and the group-wide invariant unchanged.

**Pass (R5):** `qrcode-generator` produces real model-2 QR; `hd1:<reservationId>:<exp>:<hmac>` is
HMAC-SHA256 over reservation|account|property|exp, 24 h TTL, verified in the BFF before the atomic
check-in. `jsqr` decodes still frames; scan order is native bridge → BarcodeDetector → file capture
→ manual id. `assemble-www.mjs` injects `native-bridge.js` into the APK so `window.HeimdallNative`
exists at boot.

**Commands / results:**
- `pnpm typecheck` → 13/13 · `pnpm lint` → 13/13 · `pnpm test` → 13/13 packages green
- `pnpm test:pass` → 18/18 (token round-trip, tamper, expiry, wrong scope, QR shape, jsQR round-trip)
- `pnpm smoke:pass` → 15/15 (booking issues token, credit once, replay zero, tamper `pass_invalid`,
  cross-property `forbidden`)
- `pnpm smoke:ui` → 16/16 (Home 12,400/GOLD, ×3, Book, GROUP-WIDE, Live, PWA, Passes)
- `pnpm screens` → 9 captures at 390×844 and 1440×900, light + dark

**Next:** rebuild the APK (bridge injection), one emulator camera photo, `pnpm test:all`, tag the
redesign, then P7/P8.

## 2026-12-12 18:20 IST — Capacitor QR/auth verification (Android 17 emulator)

**APK (live mode B):** rebuilt with `CAP_SERVER_URL=http://localhost:3000`, `adb reverse`
3000–3003, installed on `Medium_Phone`. The WebView loads the light login poster and the new
shell end to end (no offline card).

**Auth:** guest demo chip → cookie session → Home 12,400/GOLD, ×3 boost, SSE `Live`; account
sheet → sign out → staff chip → staff Home/Desk only.

**Camera + check-in:** the first scan attempt said *Camera permission was denied* because the
manifest only declared `INTERNET`. Added `android.permission.CAMERA` +
`<uses-feature android:name="android.hardware.camera" android:required="false"/>`, rebuilt and
re-granted the permission. **Scan pass** then opened the live camera preview in the WebView
(emulator virtual-scene checkerboard). Manual entry checked in a real reservation
(`Checked in · +825 pts`) and the second tap showed **Already checked in** — replay protection
works through the APK, not just the API.

**Evidence:** `docs/screens/desk-checkin-android.png` (1080×2400). APK reverted to the bundled
build afterwards (13,738,247 B). Remaining manual step: biometric prompt and a printed-QR photo
through the emulator camera.

## 2026-12-12 18:30 IST — Redesign gate (final)

```
pnpm typecheck   → 13/13 exit 0
pnpm lint        → 13/13 exit 0
pnpm test        → 13/13 packages green
pnpm test:pass   → 18/18
pnpm smoke:api   → 11/11
pnpm smoke:pass  → 15/15
pnpm smoke:ui    → 16/16
pnpm build       → 13/13
pnpm screens     → 9 web captures (390×844 / 1440×900, light + dark)
```

APK rebuilt bundled (13,738,247 B) after adding `android.permission.CAMERA`; emulator flow
(login/Home/tabs/Desk camera/manual check-in/replay) recorded above. Next: P7 legacy and P8
observability packets in `docs/13-REDESIGN-PLAN.md` §7.

## 2026-12-12 18:40 IST — Checklist re-verified against the feature wave

**Correction to the 18:30 entry:** the UI smoke grew after the F1–F3 feature wave; it now runs
**25 checks**, not 16. Re-ran on a fresh seed:

```
pnpm db:reset && pnpm db:seed   → 3 properties, 4 accounts, 7 venues, 3 perks, 2 ledger rows
pnpm smoke:features             → 25/25
pnpm smoke:pass                 → 15/15
pnpm smoke:ui                   → 25/25
```

`smoke:ui` asserts the **seeded** guest balance of 12,400, so it fails if a check-in already
credited the guest; reset first. One transient Team-panel timeout passed on a clean rerun.
`docs/DEMO-CHECKLIST.md` rewritten as v2 (sign-up, team, venue creation, real QR, Desk, property
admin, theme, mobile bridge).

## 2026-12-12 19:15 IST — Feature completion wave (F1–F6)

**F1 sign-up:** `signUp` creates a GUEST + empty wallet + `account.created` in one transaction and
sets the session cookie. Login screen gains a real sign-up mode; Android emulator signup landed on
Home as SILVER 0.

**F2 team:** `team` / `createTeamMember` / `setTeamMemberActive` with server-enforced scope
(property admin → STAFF at own property only; group admin → STAFF/PROPERTY_ADMIN anywhere; no
GUEST/GROUP_ADMIN creation; no self-lockout). Wallet → Manage → Team. Seeded `padmin@demo.resort`.

**F3 venues:** `createVenue` + admin form; `remaining = capacity`, unique slug, `show.created`
outbox. New venue is immediately bookable.

**F5 native:** `BiometricPlugin` (`BiometricPrompt`, `BIOMETRIC_WEAK | DEVICE_CREDENTIAL`) runs on
the fragment host main thread. `stepUp()` gates limit saves and perk redemption; verified on the
emulator: prompt window appeared, cancel produced "Device check cancelled — the limits were not
changed." `native-bridge.js` now ships in `web-shell/public` and is injected into `www`, so live
and bundled modes both have the bridge. Desk scan opened the native camera, captured a still and
jsQR reported "No QR code found" on a blank scene (honest decode path).

**Gates:** typecheck/lint/test/build 13/13; core 50, bff-web 29; `test:pass` 18;
`smoke:features` 25; `smoke:admin` 3; `smoke:pass` 15; `smoke:ui` 25; `smoke:api` 11;
`pnpm screens` (phone/desktop, light/dark); emulator walkthrough screenshots in `docs/screens/mobile-*.png`.

**Still honest gaps:** password reset/profile edit, venue edit/delete, team role/password change,
payments, push, earn-rate editor.

## 2026-12-12 19:40 IST — Caveat closure wave (F7/F8)

- **Bridge injection** fixed: `NATIVE_BRIDGE_SRC` (detection) vs `NATIVE_BRIDGE_TAG` (real `<script defer>`);
  `web-shell/public/native-bridge.js` is served in live mode and copied into `www`. One tag on disk.
- **Biometric step-up** now gates limit saves and perk redemption; the failure notice renders **inside**
  the limit sheet. Desktop only prompts when a platform authenticator exists; otherwise the sheet says
  "Device check unavailable here" and proceeds. Native unavailable/cancel fails closed.
- **Server override** is functional: **Use this server** navigates the WebView to that origin
  (same-origin GraphQL/SSE/cookies); **Test connection** only probes.
- **Admin editing:** `updateTeamMember` (name/role/password), `changePassword`, `updateProfile`,
  `updateVenue`, `deleteVenue` (+ UI edit/delete and Profile & security).
- **Top-up:** `wallet_topups` + `cash_balance_cents`, `topUp` mutation, limit/cap guard, idempotent replay,
  real Limits panel (not a demo guard).
- **Expired pass:** `Reservation.expiredPassToken` (genuinely expired signed token); Passes → Preview
  expired renders the red state; `smoke:pass` confirms `pass_expired`.
- **Show.capacity** exposed so venue edits prefill the true capacity; sold-seat guard kept.
- **SSE labels:** parse Debezium `event_type` (snake_case) so toasts stop saying `DOMAIN.*.UNKNOWN`.

Gates: core 74, bff-web 51, features 28, pass 16, UI 27, admin 3, API 11; typecheck/lint/test/build 13/13.

## 2026-12-12 19:45 IST — Reviewer feedback closed

- Limit step-up failures now render **inside** the Adjust limit sheet (`sheetNotice`,
  `stepUpPending`), and the sheet shows an explicit info notice when the browser has no platform
  authenticator. Emulator cancel proof: "Device check cancelled — the limits were not changed."
- Top-up locks `play_limits` FOR UPDATE before the wallet (no cap/lock race with `recordSpend`) and
  rejects key reuse with a different amount; +1 core test (75).
- `updateVenue` locks the show row FOR UPDATE (no sold-seat race); capacity is now exposed on
  `Show` so the edit form prefills the true size.
- SSE labels cover `wallet.topup`, `show.*`, `account.*`; no duplicates.
- Checklist later sections updated (edit/delete, server override, counts 28/16/27/9, 163 tests).
- `smoke:admin` is now 9 checks (venue create/edit/delete, member create/edit, profile + password).
- Bundled APK rebuilt (15,535,209 B) with exactly one `<script src="/native-bridge.js" defer>`.

## 2026-12-12 19:55 IST — Checklist v3 (per-screen coverage for F7/F8)

The feature summary at the top of `docs/DEMO-CHECKLIST.md` was already updated, but the
per-screen checks still stopped at the F1–F6 behaviour. Added:

- **A3.6–A3.11** Profile & security: display-name save, wrong current password, 8-char rule,
  change + re-login, self-only scope.
- **B3.5 / B7.19** Step-up prompt, cancel-blocks-write, unsupported-browser fallback.
- **B6.7–B6.8** Preview expired → red pass → `pass_expired` at the Desk.
- **B7.5–B7.8** Real top-up success, cash balance, $1–$5,000 validation, replay (moved before
  the cap lock so the happy path is testable).
- **D3.13–D3.17** Team edit: rename, password reset, group-admin role change, validation.
- **D4.8–D4.13** Venue edit, capacity-below-sold guard, delete, booked-venue delete refusal.
- **G12a–G12d** Step-up cancel, top-up guard, venue-delete guard, team-edit scope.
- Sign-off rows and optional recording inserts for top-up/edit/profile.

Re-verified on a clean seed: `smoke:features` 28/28, `smoke:pass` 16/16, `smoke:admin` 9/9,
`smoke:ui` 27/27. **Caveat:** `smoke:admin` edits/deletes the first upcoming venue; if a
previous smoke booked it, delete correctly refuses and the test reports "row still present".
Reset between the smokes.

## 2026-12-12 20:30 IST — Luxury Noir redesign + native transport (swarm wave)

Manager=DeepSeek (planner fallback; Antigravity not used this wave). Five lanes, file-disjoint:

- **L0 tokens** (manager): `packages/ui/src/tokens.ts` rewritten to Noir + champagne gold +
  `glass`, dark is `:root`, light is Ivory, radii 18/24, soft shadows, Sora + Manrope, no italics.
  Primitives (`Button/Card/Sheet/Segmented/ProgressBar/BrandMark`) re-cut; four `index.html`s,
  manifest, icon and logo updated.
- **L1 shell**: login poster becomes a smoked-glass hero with gold glow; app bar/rail/tab dock/
  account sheet/home re-skinned. Demo accounts and all handlers untouched.
- **L2 loyalty**, **L3 shows**, **L4 limits**: every card/row/input swept to glass; QR kept on a
  white quiet zone; lock stays red. No `2px solid`, offset shadows or radius-2 left.
- **L5 transport** (manager): `packages/ui/src/runtime.ts` resolves the BFF base (stored → native
  bridge → `http://10.0.2.2:4001` for a bundled WebView), derives SSE `:4010`, stores a bearer
  token; all four GraphQL transports call `apiUrl("/graphql")` + `authHeaders()`.
  `bff-web` accepts `Authorization: Bearer`, adds CORS reflecting the caller origin, and exposes
  `loginWithToken` / `signUpWithToken` (`AuthSession { token, account }`). APK allows the
  emulator's cleartext/mixed-content path. Account → Connection applies the base at runtime.
- **L6 docs**: `docs/15`, `docs/16`, ARCHITECTURE §1/§8.3/§8.6/§8.8/§8.9, README, RUNBOOK,
  PROGRESS, this log; simplified `docs/diagrams/heimdall-architecture.excalidraw` + `.svg`.
- **L7 verify**: `scripts/verify-wiring.mjs`.

Gates on a fresh seed: typecheck 13/13, lint 13/13, `pnpm test` 13/13 (bff-web 51), `smoke:ui`
27/27, `smoke:api` 11/11, `test:pass` 18/18, `verify-wiring` 14/14, web + 3 MFE builds green,
APK rebuilt (15 MB).

No failures found; nothing to fix beyond the two doc nits above, which I did not apply.

**Independent L7 re-verification (read-only subagent, same session):** typecheck/lint 13/13
(forced, 0 cache), 163 tests, `verify-wiring` 14/14, `smoke:api` 11/11, `smoke:ui` 27/27,
`test:pass` 18/18, bundled `www` has the shell + 3 remotes, Excalidraw parses (53 elements),
design sweep clean (only intentional 2 px focus rings). Doc nits fixed after the report:
PROGRESS R0 row marked historical, docs/13 source-of-truth line marked superseded, core count 75.
Demo re-seeded.

Next: P7 (real JAX-WS), P8 (OTel wiring/alerts), P9 (security CI), P10 (deck/video).

## 2026-12-12 23:45 IST — Role-based workspaces, Grainient Obsidian & shadcn/ui redesign (R7 wave)

Implemented full role separation, React Bits Grainient + halftone design system, and shadcn/ui component standardization end-to-end:

- **U1 (`@resort/ui` + ADR-0002):** Added `clsx`, `tailwind-merge`, `class-variance-authority`; built `GrainientPattern` (`#120f17/#2a0f0a/#9a3412/#f97316/#fed7aa` gradient + flat halftone grid, no waves); created 12 shadcn/ui primitives + semantic CSS variables with dark obsidian frosted glass and white/orange accents (`Sora` + `Manrope`, zero italics); updated `BrandMark`, PWA SVGs, and `AGENTS.md` production copy rule.
- **B1 (`@resort/core`, Drizzle `0002_slow_post.sql`, `seed.ts`):** Added `properties.offerTitle`, soft-delete `deleteTeamMember`, `property/service.ts` (CRUD + `setPropertyCoinsOffer`), `analytics/service.ts` (`getPropertyEarnings`, `getGroupDashboard`, `listAuditLogs`, `listPropertyReservations`), and differentiated revenue seed data (`vip@demo.resort`, $1,510 Marina / $640 Riverbend / $180 Summit).
- **B2 (`bff-web`, `bff-mobile`, `workers`):** Added GraphQL queries/mutations for property/group dashboards, audit logs, property CRUD, team delete, and `STAFF` own-property venue hosting; added `/api/v1/staff/*` and enriched `/api/v1/properties`; handled `domain.show.v1` and `account.deleted` in `apps/workers`.
- **F1–F4 (`web-shell`, `mfe-loyalty`, `mfe-shows`, `mfe-limits`):** Mounted `GrainientPattern`, swept frosted glass & shadcn/ui across all surfaces, removed prototype/nightmode copy hints, exposed `coins / $1` ratios in `PropertyPicker`/`AccountSheet`, isolated `STAFF` (`Desk` + `Events`), `PROPERTY_ADMIN` (`Dashboard`/`Team`/`Events`/`Logs`), and `GROUP_ADMIN` (`Overview` w/ `Low Revenue` detection & 1-click boost + `Properties`/`Team`/`Logs`).
- **Artifacts & Docs:** Rebuilt bundled Capacitor `www` + `app-debug.apk` (15 MB), regenerated `docs/diagrams/heimdall-architecture.{excalidraw,svg}`, captured 25 dark/role screenshots (`pnpm screens`), added `docs/17-ROLE-AND-SHADCN-REDESIGN.md`, and updated `ARCHITECTURE.md`, `PROGRESS.md`, `README.md`, and `RUNBOOK.md`.

Verified cleanly: `pnpm test` across 13 packages (core 103, bff-web 83, bff-mobile 9, workers 4, shell/MFEs/mobile), `test:pass` 18/18, `smoke:pass` 16/16, `smoke:features` 30/30, `smoke:api --cdc` 12/12, `smoke:ui` 37/37, `smoke:admin` 14/14, `verify:wiring` 14/14.

## 2026-12-13 00:08 IST — Clean WebGL2 Grainient shader (remove background grid mesh)

- Replaced the CSS/halftone dot-and-plus background grid mesh in `packages/ui/src/backgrounds/GrainientPattern.tsx` with a clean WebGL2 FBM gradient + procedural film-grain shader (`#120f17`, `#2a0f0a`, `#9a3412`, `#f97316`, `#fed7aa`) and smooth CSS gradient fallback.
- Updated docs (`ADR-0002`, `docs/17`, `ARCHITECTURE.md`, `PROGRESS.md`, `README.md`, `STATUS.md`), rebuilt bundles/APK, refreshed screenshots, and re-ran full workspace + UI/wiring checks.

## 2026-12-13 00:18 IST — Full-page subdued shader & stronger frosted glass blur

- Balanced `packages/ui/src/backgrounds/GrainientPattern.tsx` shader fields across the full viewport with restrained dark-mode luminosity (`rampPos <= 0.58`) so bright highlights never wash out foreground text.
- Raised frosted-glass blur to `36px–40px` (`packages/ui/src/tokens.ts`, `shell/theme.ts`, `AppBar.tsx`, `theme.tsx`) and anchored dark cards on `rgba(18, 15, 24, 0.64)` obsidian glaze with `--hd-ink-400` (`#B6AFC4`) for crisp text legibility.
- Rebuilt workspace + Android APK (`BUILD SUCCESSFUL`), refreshed `docs/screens/*.png`, and verified `typecheck`/`lint`/`test` (13/13), `smoke:ui` (37/37), and `verify:wiring` (14/14).

## 2026-12-13 00:22 IST — Mobile viewport compaction (fit screens without scrolling)

- Added responsive mobile layout compaction rules (`@media (max-width: 640px)` and `@media (max-width: 799px)`) across `packages/ui/src/tokens.ts` and `apps/web-shell/src/shell/theme.ts`: tighter card/input/button/tabbar sizing, explicit 2-column mobile KPI & form grids, and compact app-bar/shell padding.
- Updated `LoginScreen.tsx` to always render the compact single-row brand header below `800px` with tightened vertical spacing so both Sign-In and Sign-Up fit inside a `390×844` viewport without vertical scroll.
- Tightened `HomeScreen.tsx` (inline wallet trigger + 2-column `.hd-home-pair` for `Next booking` & `Play limits`) and `shared.tsx` (`PageHeader` + `Kpi`) plus MFE spacing facades (`mfe-loyalty`, `mfe-shows`, `mfe-limits`); fixed `scripts/screens.mjs` to reset hash before each role login capture.
- Rebuilt web bundles + Android APK (`BUILD SUCCESSFUL`), removed unused import warning in `HomeScreen.tsx` (0 ESLint warnings), refreshed `docs/screens/*.png`, and verified `typecheck`/`lint`/`test`/`build` (13/13), `smoke:ui` (37/37), and `verify:wiring` (14/14).

## 2026-12-13 01:22 IST — Feature + rubric audit (R7 build)

Added `docs/RUBRIC-COVERAGE.md`: current feature inventory by role, the ten 10-point rubric rows
with evidence, and a points-first gap plan. Key finding: the product surface is strong, but four
rows are not backed by working artifacts — **#4 caching** (Valkey invalidator only; no cache
reads), **#7 security CI** (only typecheck/lint/test), **#8 observability** (OTel init only; no
dashboards/alerts), **#10 legacy** (theory + SOAP simulator/settler, no adapter/MCP). Rows #1
(no iOS target) and #9 (no measured k6) are partial.

Verified on the live stack: `verify:wiring` 14/14; `smoke:features` 30/30; `smoke:admin` 14/14;
`smoke:ui` 37/37; `smoke:api` 11/11; `test:pass` 18/18; `pnpm test --force` 229 tests; CDC smoke
3/3 warm at 657 ms (cold 1149 ms). Seed now has 9 accounts (2 guests incl. `vip`, 3 staff, 3
property admins, group admin), 6 reservations.

`docs/DEMO-CHECKLIST.md` v3 was stale for R7 navigation. Added the current role workspaces
(Staff Desk/Events; Property Dashboard/Team/Events/Logs; Group Overview/Properties/Team/Logs),
R7 delta markers on the old C/D sections, coins/$1 checks, team soft-delete, venue/edit guard
updates, current smoke counts, and the VIP/per-property demo accounts. Remaining docs gap: the
pre-R7 C/D detail below the delta is retained for server behaviour, not as current navigation.

## 2026-12-13 03:30 IST — Flat UI reset, INR/India, iOS, legacy cage, cache/security/observability

Manager=DeepSeek V4.1 Flash. Five parallel lanes + follow-ups:
- **U1** flat obsidian tokens (`#08080A` / `#111116` / `#F97316`), CSS-only `AmbientBackground`
  (WebGL/rAF deleted), custom `DropdownMenu` listbox, `Skeleton` primitives; 27 UI tests.
- **U2** top bar (brand+live | compact property | avatar), custom 9-account quick access, skeletons
  for boot/Home/dashboards, flat surfaces, INR labels; `verify:mobile` 60/60 at 390 + 360.
- **U3** flat MFEs, no card blur, real skeletons for Wallet/Book/Limits; 60/60 mobile checks.
- **U4** INR/`en-IN`/`Asia/Kolkata`, Indian property/guest/venue names, email/password preserved;
  guest still 12,400/GOLD, quotes unchanged.
- **U5** Capacitor 9 iOS Xcode project (SPM), `cap:sync:ios`; macOS build unverified; runtime
  defaults iOS simulator to `127.0.0.1:4001`.
- **U6** legacy cage: `POST /api/v1/legacy/game-play` + HTML simulator at :8095; one transaction
  credits GAMING points, counts games, records spend; idempotent replay.
- **C1** Valkey read-through cache (6 read surfaces, fail-open, CDC invalidation): proof
  1 miss + 9 hits, invalidated in 690–721 ms, refreshed read miss.
- **S1** Semgrep 0, Gitleaks 0, Trivy 0 high/critical, zizmor 0; local blocked PR
  `security-demo/sql-injection` (unmerged).
- **O1** OTLP traces/metrics, Grafana dashboards + 2 live alert rules, `observe-check`
  31 PASS / 3 WARN (producer link/cache metrics need a restart with the new core hooks).
- **QR** `test:pass` 18/18, `smoke:pass` 16/16 (encode → jsQR → signed pass → check-in → replay).

Also fixed: occupancy-only `updateProperty` empty-SET bug (+ regression), cache flush in
`db:reset` (Postgres + Mongo + Valkey), `services.ts` core spans + outbox `traceparent`, audit
seed rows with eventIds, and the old `$` labels in smoke scripts.

Gates: workspace typecheck/lint/test 13/13 (on a clean seed), `smoke:ui` 38/38,
`verify:wiring` 19/19, `verify:mobile` 60/60 ×2, `test:cache` PASS, APK + iOS sync built.

## 2026-12-13 03:55 IST — Rubric checker follow-ups

K1 scored the wave 80/100 and listed 8 gaps. Fixed in-place:
- bff-mobile now exports explicit Hono server spans (verified `HTTP GET /api/v1/properties` in
  Tempo) and outbox `traceparent` links worker consumer spans.
- Light accent darkened to `#C2410C` (4.89:1 on ivory); `screens.mjs` dispatches the theme event
  and captures light before spend.
- `domain.cage.v1` added to SSE fan-out; a cage play emits `wallet.credited` + `game.play`.
- User-facing `$`/`USD` leftovers removed; schema/property default is `INR`.
- k6 smoke added (`perf/k6-smoke.js`, `docs/PERF-PROOF.md`): 10 VUs ×10 s, 360 requests,
  0 failed, p95 292.9 ms.
- `observe-check` now scans multiple consumer traces for producer links; cache/bff-mobile
  metrics pass.
- Remaining honest gaps: iOS compile (macOS), GitHub-hosted CodeQL/CodeRabbit, real JAX-WS
  WSDL, physical-camera QR photo. Post-fix indicative score 84/100.

Gates: forced typecheck/lint/test 13/13, `smoke:ui` 38/38, wiring 19/19, mobile 60/60 ×2,
pass 18/18 + 16/16, cache proof PASS, k6 0 failed; APK + iOS sync rebuilt. Commits `600e1fd`,
`de2f6df`, `3ed92f1`, `5a8dc96`.

## 2026-12-13 08:29 IST — Architecture docs aligned to the platform-score wave

The code and evidence moved ahead of the docs: read-through cache, security workflows, Grafana
dashboards/alerts, legacy cage ingress, iOS target and k6 smoke are implemented. Updated:

- `ARCHITECTURE.md` §4/§8: real cache keys/TTLs and invalidation (no invented session/prefs keys),
  Mongo event-log scope, 5 scan jobs + local blocked branch, OTel stack with 2 alerts (no Sentry),
  k6 smoke p95 272 ms (no fake 3,900 RPS/HPA numbers), legacy cage ingress vs target adapter,
  5 consumers, ports 8095/3005/4318, 304 tests/38 UI/19 wiring/60 mobile.
- `README.md`: stack table matches the build, test commands include cache/security/observe/k6/
  legacy, INR property labels, ports, 5 consumers, 304 tests.
- `RUNBOOK.md`: 5 consumers, INR demo flow with the correct property/venue names, current test
  counts, new commands and observe-check.
- `docs/05-DEMO-SCRIPT.md`: rewritten for this build; the old Expo/SigNoz/Valkey-9x/security-PR/
  k6-HPA/legacy-adapter claims are removed. Honest boundaries: iOS generated only, local security
  branch only, 2 alerts, k6 smoke not capacity, legacy adapter/MCP target.
- `docs/06`, `docs/07`, `docs/18`, `docs/19`, `docs/OBSERVABILITY.md`, `docs/RUBRIC-COVERAGE.md`,
  `docs/state/STATUS.md`: as-built addenda, measured k6 numbers, resolved plan status, current
  rubric 80/100 and remaining gaps.

Verified while updating: `verify:wiring` 19/19, `verify:mobile` 60/60, `test:cache` PASS
(2 miss + 18 hit, 756 ms invalidation), `k6:smoke` p95 272 ms/0 failed, legacy cage `:8095` 200 and
ingress rejects a missing key. No source code changed in this doc pass.

## 2026-12-13 08:45 IST — Light 12-slide deck

Added `docs/deck/heimdall-deck.html` (self-contained, light paper theme, keyboard navigation,
print CSS) and `docs/deck/heimdall-deck.pdf` (12 pages, 13.333×7.5 in). Content: one slide per
rubric row plus product/role/close, current measured numbers (304 tests, 38 UI, 19 wiring,
60 mobile, cache 1+9/756 ms, CDC 527 ms, k6 p95 272 ms), and the honest boundaries (iOS generated,
local security branch, legacy adapter/MCP target, k6 smoke not capacity). `docs/deck/README.md`
has the open/regenerate commands. No source code changed.

## 2026-12-13 IST — Web step-up is native-only (no passkey prompt)

Perk **Redeem** on the web build was opening the browser's "create a passkey" dialog. Root cause:
`stepUp()` fell back to `navigator.credentials.create()` when no native bridge existed. That call
was a UX gesture only — the challenge was client-generated and never verified — and with
`residentKey: "required"` plus a random `user.id` it registered a new discoverable credential on
every click.

- `packages/domain/src/step-up.ts`: removed `supportsWebAuthn` / `randomBytes` / `webauthnStepUp`.
  `stepUp()` now prompts only through the APK's `window.HeimdallNative.authenticate`; a browser gets
  `{ ok: false, method: "unsupported" }`, which `PerksPanel` and the limits `Widget` already treat
  as "proceed". `isStepUpAvailable()` is `false` on web.
- `packages/domain/src/step-up.test.ts` (new): 7 cases — web returns `unsupported`, WebAuthn
  `create` is never called even in a secure context, the native bridge is used in the APK, cancel
  stays a failure, a throwing bridge degrades to `failed`, `isStepUpAvailable` is web-`false`.
- No server change: the BFF never verified a WebAuthn assertion, so redemption semantics are
  unchanged (one ledger row + one outbox event in one transaction, idempotency key replayed).
- Docs: `ARCHITECTURE.md` §2 capabilities + §security claim + test count, `docs/DEMO-CHECKLIST.md`
  (0.2 gap row, B3.5, B7.19, G12a), `docs/deck/heimdall-deck.html` footers, `PROGRESS.md`,
  `README.md`, `RUNBOOK.md`, `docs/RUBRIC-COVERAGE.md`, `docs/state/STATUS.md` (304 → 311 tests).

Verified: `pnpm typecheck` 13/13, `pnpm lint` 13/13, `pnpm test` 30 files / 311 tests. Web: Redeem
debits in one click. APK: biometric prompt still gates the write (`native-bridge.js` early-returns
unless `Capacitor.isNativePlatform()`, so the browser never sees `HeimdallNative`). Next: re-run
`pnpm verify:mobile` before the demo.

## 2026-12-13 IST — Limits page shows both balances

The play-limits screen enforced a cap without ever printing what the guest holds: no points, and
cash only appeared inside the top-up panel after a top-up in that same session.

- `apps/mfe-limits/src/lib/balances.ts` (new): one `wallet { points cashBalanceCents tier
  tierCredits }` read, parsed at the boundary, keyed `["wallet", "balances"]` so the shell's SSE
  sweep (and every `wallet.*` event) refreshes it without colliding with the loyalty remote's
  `["wallet"]` entry.
- `apps/mfe-limits/src/components/BalancesCard.tsx` (new): flat card under the header — tier badge,
  **Points**, **Cash balance**, skeleton while loading, honest "—" plus "Balances unavailable
  right now." on error. No second counter: every figure comes from the wallet row.
- `apps/mfe-limits/src/Widget.tsx`: the query plus the card, rendered above the cap bar; the pending
  frame got a matching skeleton.
- `apps/mfe-limits/src/components/TopUpPanel.tsx`: a successful top-up invalidates the balances key
  so the card takes the server's figure instead of the local echo.
- `apps/mfe-limits/src/lib/format.ts`: local `formatPoints` / `formatTier` (en-IN grouping, parity
  with the wallet hero).
- `apps/mfe-limits/src/lib/balances.test.ts` (new): 4 cases — full read, zero cash is not
  "missing", malformed payloads throw, key stays under the `wallet` root.

Verified: `pnpm typecheck` 13/13, `pnpm lint` 13/13, `pnpm test` 31 files / 315 tests,
`pnpm verify:mobile` 60/60 (one flake on the first run: "timed out waiting for document ready"
during logout-reload; passed on retry). Headless 390×844 proof: card reads "YOUR BALANCES · Gold ·
Points 7,400 · Cash balance ₹1,175.00", matching `query { wallet }`. Docs: `ARCHITECTURE.md` §8.3,
`docs/DEMO-CHECKLIST.md` (B7.1, B7.6, 0.2 gap row), test counts 311 → 315.

## 2026-12-13 11:02 IST — One-command boot, Mermaid canonical, light deck

Docker runs the stateful infrastructure; the seven app processes run on the host. No app image is
built (a custom `Dockerfile.node`/`Dockerfile.web` path could not `pnpm install` inside Docker —
the pnpm binary fetch failed — so it was removed rather than shipped unverified).

- `scripts/stack.sh`: now the single entry point. `up` refreshes containers (`docker compose up -d
  --wait`, or `--profile observe` when asked), resets/seeds, registers the Debezium connector and
  starts/monitors all seven host processes. Added `logs [name]` and `restart`, and the
  `--observe` / `--no-reset` / `--only=name,...` selectors alongside the existing env vars.
  `down --all` still stops the observe profile too.
- `package.json`: added `stack:logs`, `stack:restart`, `stack:up:observe`; removed the unverified
  `docker:apps*` scripts.
- Removed: `docker-compose.apps.yml`, `.dockerignore`, `infra/docker/*`, `scripts/db/seed-if-empty.mjs`.
- Diagrams: Mermaid is canonical — `docs/diagrams/heimdall-architecture.mmd` (logical) and
  `docs/diagrams/runtime-topology.mmd` (the actual `pnpm stack:up` runtime: Docker infra + host
  processes, ports, observe profile, bootstrap/CDC jobs). `heimdall-architecture.svg` /
  `.excalidraw` stay as historical renders.
- Deck: `docs/deck/heimdall-deck.html`, `.pdf` (12 pages), `cover.png`, `README.md` — light paper
  theme, orange accent.
- Docs updated in the same change: `README.md` quick start, `RUNBOOK.md` §2 (one command, variants,
  local scaling), `ARCHITECTURE.md` §8.7 + diagram pointer, `PROGRESS.md` §1/§3, `STATUS.md`,
  `docs/diagrams/README.md`.

Verified: `NO_RESET=1 pnpm stack:up` → containers healthy, connector `resort-outbox` RUNNING, all
seven apps ready; `ONLY=mfe-limits bash scripts/stack.sh up --no-reset` starts only that app (and
`pnpm stack:status` proves the rest are intentionally down); `pnpm stack:status` shows 7/7 PIDs and
7 containers; `pnpm stack:logs` tails the app logs; shell + remotes answer 200 and
`{ properties }` returns the three seeded properties; `pnpm verify:wiring` passes 19/19 against the
booted stack. `pnpm typecheck` 13/13, `pnpm lint` 13/13. Next: record the demo video and rehearse.

## 2026-12-13 11:07 IST — Android build refreshed to v1.1

The checked-in APK predated the balances card and the native-only step-up change; `www/` and the
Gradle output were both stale. Rebuilt from the current working tree instead of shipping an APK two
commits behind the web bundle.

- `apps/mobile-capacitor/android/app/build.gradle`: `versionCode 1 → 2`, `versionName "1.0" → "1.1"`.
- Rebuilt `@resort/web-shell`, `@resort/mfe-loyalty`, `@resort/mfe-shows`, `@resort/mfe-limits`
  (`tsc --noEmit` + rspack), then `prepare:www` + `cap sync android` + `gradlew assembleDebug`.
- New `mfe-limits` widget chunk (`__federation_expose_Widget.725079ea.js`, 123,569 B) contains
  "Your balances" and "Cash balance"; the APK carries the new `index.html` and all three remotes.
- `app-debug.apk`: **13,642,908 B**, `versionCode=2`, `versionName=1.1`, minSdk 26 / targetSdk 37,
  debug-signed, `application-label=Heimdall`; sha256
  `a247db4481ba0b303cbc808d19faff6e2d208b675e43868a92fa703f2792904a`.
- Installed on `emulator-5554` (`adb install -r` → Success; `dumpsys package` reports versionCode 2 /
  versionName 1.1). UI launch/screenshot was skipped because the device is held by another T3
  session (`DEVICE_IN_USE`); install proof only, no emulator UI claim for this build.
- Docs: APK size/version in `README.md`, `PROGRESS.md` ×2, `ARCHITECTURE.md` §8.7, `STATUS.md`.
- Next: when the emulator is free, launch `com.resort.rewards`, confirm the Limits tab shows
  "Your balances", and sign in against the running stack.

## 2026-12-13 11:36 IST — Public landing page on :3004

The app had no public face; everything started at the login screen. Added a standalone marketing
page served beside the stack, built as one build-free HTML file so it cannot disturb the app
toolchain another lane is editing.

- `tools/landing/index.html` (new) — hero with a wallet/limit composition, product columns
  (loyalty, bookings, limits), the quote → pass → gate → ledger flow, the CDC/platform ladder,
  the four role scopes and the demo-account panel. Obsidian `#08080A` + ember `#F97316` tokens
  mirrored from `packages/ui`; Sora/Manrope/JetBrains Mono; CSS-only ambient wash and ≤0.02 grain;
  no canvas. CTAs are rewritten to the visitor's host, so localhost, LAN and tunnels all work.
- `scripts/landing-server.mjs` (new) — byte server on `:3004` with `/healthz`, `no-store`,
  path-traversal guard; same shape as `scripts/legacy-cage-server.mjs`.
- `package.json`: added `pnpm landing`.
- Docs: `ARCHITECTURE.md` §8 port table (`3004`), `RUNBOOK.md` port row + §3.1 + command list.

Verified: `curl :3004/` 200 (49 KB), `/healthz` → `{"ok":true,"service":"landing"}`,
`/../package.json` → 404. Headless Chrome 1440×1000 and 390×844: no horizontal overflow, primary
CTA above the fold on mobile, no console errors. Links resolve: `:3000` 200, `:4002/docs` 200,
`:3005` 200.

Next: keep the page in sync with the demo accounts; add it to `stack:up` only if the landing should
be always-on during judging.

## 2026-12-13 12:00 IST — Configurable tiers, cash debits, staff support

The tier ladder was a hardcoded enum, the spend simulator recorded cap usage without touching
stored value, and staff had one ambiguous scan action and no way to clear a lock. All three are now
first-class writes with an audit trail.

**Tier program (F9).** `loyalty_wallets.tier` is `text`; the enum is dropped. New `loyalty_tiers`
is group-scoped (`name`, `min_tier_credits`, unique name + threshold). Classification is the highest
threshold at or below the member's tier credits; every tier write reclassifies all group wallets in
one SQL statement and writes `tier.config_updated` (new `domain.tier.v1` topic). Admin mutations
`createLoyaltyTier` / `updateLoyaltyTier` / `deleteLoyaltyTier` require `PROPERTY_ADMIN` or
`GROUP_ADMIN`; the ladder keeps a 0-credit base and refuses deleting the last rung. Both admin roles
get a **Tiers** tab with add/edit/delete and the live member count; the loyalty wallet and shell
home compute progress from `loyaltyTiers` instead of static thresholds.

**Cash debits (F10).** New `wallet_cash_entries` is the append-only stored-value ledger. `topUp`
writes a CREDIT; `simulateSpend` and `bookShow` write a DEBIT in the same transaction as the
cap/reservation write; `cancelReservation` writes a CREDIT only when the matching
`booking:<id>:cash` DEBIT exists, so seeded/legacy reservations cannot mint cash. A debit over the
balance throws `InsufficientFundsError` → GraphQL `insufficient_funds` with `{ balance, requested }`.
The limits simulator shows the cash balance, disables unaffordable quick amounts, invalidates the
balances card after a spend, and the booking sheet explains a short wallet. Seed gives the two guest
wallets ₹5,000 / ₹2,500 with matching CREDIT rows.

**Staff support (F11).** Desk now offers two explicit actions — **Scan with camera** (native
`HeimdallNative.scanQr`, else live `BarcodeDetector`) and **Upload image** (gallery/file picker, no
forced `capture`). A **Member locks** card lists locked guests group-wide with spent/cap and unlock
time; `unlockMember` clears the lock + today's spend, writes `limit.unlocked` with the actor, and the
SSE feed labels it. Guests cannot list or unlock; staff/admin only.

**Schema/API.** Migration `0003_freezing_the_professor.sql` creates `loyalty_tiers` +
`wallet_cash_entries`, casts `loyalty_wallets.tier` with `USING "tier"::text`, drops the enum and
backfills Silver/Gold/Platinum/Chairman for every existing group. GraphQL adds `loyaltyTiers`,
`memberLocks`, the three tier mutations and `unlockMember`; `Wallet.tier` is `String`. Workers now
subscribe to `domain.tier.v1`; `scripts/verify-mobile.mjs` expects the Tiers tab and the docs/scripts
spend fixtures set a small cap instead of assuming a fresh ₹5,000 wallet.

**Verified (clean `db:reset` + `db:seed` + `stack:restart`).** typecheck 13/13, lint 13/13,
test 13/13 (**396 tests**: core 145 · bff-web 89 · bff-mobile 18 · observability 20 · ui 27 ·
mfe-loyalty 19 · workers 9 · mfe-shows 19 · mfe-limits 24 · web-shell 16 · domain 7 · mobile 3),
build 13/13. `smoke:features` **50/50** (tier CRUD, reclassification guard, spend cash + replay,
insufficient funds, staff unlock, booking debit + cancel refund), `smoke:ui` 38/38, `smoke:admin`
14/14, `smoke:api --cdc` 12/12, `smoke:pass` 16/16, wiring 19/19, `verify:mobile` **64/64** at
390×844 and 360×800, `test:cache` 2 miss + 18 hit / 358 ms, build 13/13.

**APK.** Rebuilt v1.2 (`versionCode 3`) at
`apps/mobile-capacitor/android/app/build/outputs/apk/debug/app-debug.apk`, **14,349,161 B**,
sha256 `06fc1a932d88af3c7cfb1920ce4d1530a8902d0e76768cc726294da9e7ca27b5`. The bundle contains
“Scan with camera”, “Upload image”, “Member locks”, “Loyalty tiers” and “Top up to spend”. Installed
on `emulator-5554` (`dumpsys` → versionCode 3 / versionName 1.2); UI launch was blocked by another
T3 session holding the device, so no new emulator screenshot is claimed for v1.2.

Docs updated in the same change: `ARCHITECTURE.md` §2/§5/§8, `PROGRESS.md`, `README.md`,
`RUNBOOK.md` §3/§4/§8, `STATUS.md`, this entry. Next: launch v1.2 when the emulator is free, capture
the Desk **Member locks** / **Scan** options, and reset+seed before the judged demo.

## 2026-12-13 12:30 IST — Pace forecast + on-demand pass viewer

The Limits screen could stop a guest at the cap but never told them what "at this rate" meant; the
passes screen printed every QR and never exposed the signed token, while Bookings had no way to open
the pass at all.

**Pace forecast (F12).** New read-only `playForecast` on the web BFF, backed by
`packages/core/src/limits/forecast.ts`. The rate is the sum of `wallet_cash_entries` DEBIT rows with
`ref_type = 'simulate_spend'` in the last 60 minutes, so bookings/top-ups/cage spend never inflate it.
The projection uses the remaining cap:
`minutesToCap = ceil(remaining * 60 / rate)`, a local `projectedCapAt`, and points at the cap at the
GAMING rate (one point per whole ₹1; restated locally to avoid a games → limits import cycle).
Current tier is re-derived from tier credits + the group ladder; projected tier adds those points;
next rung is the first threshold above the member's credits; visits are `ceil(gap / average points
per UTC day)` over 180 days of GAMING ledger credits (all credits as fallback). No cap/no rate/lock
returns null/0, never NaN. The MFE renders a flat **Pace forecast** card with a loading skeleton,
the four states (pace / no cap / no rate / reached), the points-and-tier line, the next-tier line,
and an honest hint; a failed read degrades inside the card only. Cap saves and spends invalidate
the `["limits", accountId, "forecast"]` key.

**Pass viewer (F13).** `PassViewData` normalises a signed pass, legacy cached pass and checked-in
pass; status is used → expired → unsigned → valid. `PassDetails` renders `PassMatrix`, the full
token in a wrapped mono block, **Copy token** (clipboard, hidden-textarea fallback, "Copied"
feedback) and the expiry/used copy. `ReservationsPanel` gives every non-cancelled booking a
**View pass** button that opens a centered `Dialog`; `OfflinePasses` no longer mounts any QR in the
list or compact mode — the card shows title/property/status/saved, **View pass**, **Remove**, and the
QR + token exist only inside the dialog. The expired-preview toggle moved into the dialog. Cancelled
bookings have no pass action; checked-in bookings show **Used** instead of pretending a refresh can
mint a token.

**Verified.** typecheck 13/13, lint 13/13, test 13/13 (**437 tests**: core 151 · bff-web 90 ·
bff-mobile 18 · observability 20 · ui 27 · mfe-loyalty 19 · workers 9 · mfe-shows 35 · mfe-limits 42 ·
web-shell 16 · domain 7 · mobile 3), build 13/13. `smoke:features` **52/52** (new: last-hour rate
1000¢/h → 2940m → +490 pts; reached cap → 0 minutes/0 points), `smoke:ui` **40/40** (new: Pace
forecast renders + reached-cap copy), wiring 19/19, `verify:mobile` 64/64 at 390×844 and 360×800
(the forecast card adds no overflow), `smoke:api --cdc` 12/12, pass 16/16.

**APK.** Rebuilt v1.3 (`versionCode 4`) at
`apps/mobile-capacitor/android/app/build/outputs/apk/debug/app-debug.apk`, **13,564,530 B**,
sha256 `2abe5e7788f1efefe989b8aae2b543a0e10e997c5d0fef88a597d745979133df`. The bundle contains
“Pace forecast”, “Copy token” and “View pass”; installed on `emulator-5554`
(`dumpsys` → versionCode 4 / versionName 1.3). Emulator UI launch was not repeated because another
T3 session holds the device; the pass dialog itself was proven at 390×844 and 1280×900 with a
throwaway CDP run (366px/420px, centered, no overflow; real-gesture copy → “Copied”).

Docs updated: `ARCHITECTURE.md` §8 API + forecast paragraph + gates, `PROGRESS.md`, `README.md`,
`RUNBOOK.md` §3/§4/§8, `STATUS.md`, `docs/DEMO-CHECKLIST.md`, this entry. Next: reset+seed before
judging and capture the forecast/pass dialog in the demo video.

## 2026-12-13 13:10 IST — Group-wide tier ladder is group-admin only

Tier editing was gated by `requireAdmin`, so a property admin could add, rename or delete rungs on
the **group-wide** ladder and reclassify every wallet across every property. That is not a property
decision. `createLoyaltyTier`, `updateLoyaltyTier` and `deleteLoyaltyTier` now use
`requireGroupAdmin`; the property admin workspace loses the **Tiers** tab (`nav.ts`, `Shell.tsx`)
and `TiersPanel` no longer takes a role. The ladder copy now states the model plainly: tier credits
are lifetime qualifying credits, separate from the spendable balance; the highest threshold at or
below those credits wins; higher tiers earn bonus points on eligible spend (seeded
Gold/Platinum/Chairman add 25/50/100 bps to the 100 bps base), and tiers do not discount
redemptions. Labels switch from "points" to "tier credits".

**Verified.** `pnpm --filter @resort/web-shell test` **17/17** (new `nav.test.ts`: property admin has
no `tiers` tab, group admin does); `pnpm --filter @resort/bff-web exec vitest run src/app.test.ts -t
"lets only group admins edit the ladder"` **1/1** (property admin create/update/delete → `forbidden`;
group admin create/delete still works). Typecheck green for `bff-web` and `web-shell`, eslint clean on
the touched files. Seeded-data tests unrelated to this change (`returns the seeded wallet`, persisted
query) still fail on the current mutated demo wallet (4,400 vs 12,400 points) until reseed.

**Docs.** `ARCHITECTURE.md` §5/§8, `PROGRESS.md` (438 tests, property-admin tabs), `DEMO-CHECKLIST.md`
B8, deck outline. Smoke scripts updated: `smoke-features` asserts the property admin is rejected;
`verify-mobile` role-nav expectations drop Tiers for property admins. Next: reseed before judging.

## 2026-12-13 13:20 IST — Theme: Vice Noir (GTA VI-derived palette), tokens only

Researched the GTA VI identity from measured sources (`gtavi-designs.com`, `findfont.co`,
Fonts In Use) and translated it into a re-skin rather than a redesign. New doc
`docs/20-VICE-NOIR-THEME.md` (normative) + `docs/adr/0003-vice-noir-palette.md`; `17` now
carries a palette/type supersede note.

**What the research found.** The `VI` numeral is a six-stop ramp (`#4C5FCA` dusk, `#813DBB`
orchid, `#CC46A0` flamingo, `#F76685` coral, `#FF885F` tangerine, `#FFA948` amber) over a
four-stop 189° night gradient (`#1F1F38 → #18182D → #111222 → #0C0D1B`); type is cream
`#FFF1DC`; the site's own display face is `GTAArtDeco` (Colophon Foundry, Rockstar-owned,
not licensed) and the wordmark is Pricedown (`not licensed for web`) — so we ship neither.

**Applied (design-system lane only, one writer).** `packages/ui/src/tokens.ts` is now
"Vice Noir": page `#0C0D1B`, surface `#171830`, surface2 `#1F1F38`, text `#FFF1DC`, muted
`#A9A3C2`, accent coral `#F76685`, mint/aqua/red signals, warm cream hairlines; light theme is
"Vice Daylight" (cream `#FFF7EE`, night-purple ink `#1D002E`, magenta `#A81E72`). New gradient
tokens (`--hd-sunset`, `--hd-sunset-rule`, `--hd-night`, `--hd-panel`, `--hd-haze`,
`--hd-peach-pink`) plus `gradient` export, `--hd-cream/dusk/orchid/amber`, `.hd-gold-text` →
sunset, ambient layer → violet/coral haze on abyss, display face Sora → **Archivo**
(`font-stretch` 106–108% on headings). Legacy names (`yellow`, `gold`, `paper*`, `ink*`)
remapped, so no screen needed editing: every MFE facade already reads `color.*`.

Also updated: `packages/ui/src/ui.test.ts` (palette/gradient/font assertions),
`AmbientBackground.tsx` (night base + sunset `GRAINIENT_PALETTE`), the four
`apps/*/index.html` first-paint mirrors (values, `theme-color`, Archivo `<link>`), and the two
`LoginScreen.tsx` glow gradients (colour only).

**Verified.** `pnpm --filter @resort/ui exec vitest run src/ui.test.ts` **29/29**;
`tsc --noEmit` clean for `@resort/ui`. Contrast measured: cream on abyss **17.3:1**, muted
**8.0:1**, coral text **6.6:1**, night ink on coral button **6.6:1**; cream on coral is
**3.8:1** and is documented as large-text/decor only.

**Not touched on purpose** (other agents hold those lanes): component layouts, copy, nav,
`apps/mfe-*/src/**`, generated `dist/**` and Capacitor `www/**`. Follow-ups live in doc 20 §7:
brand icon/manifest tint, `tools/landing`, `tools/legacy-cage`, deck slides, `prepare:www`
rebuild.

## 2026-12-13 13:40 IST — Perk vouchers (Dining Credit) are real signed QRs

Redeeming “Dining Credit” only burned points and wrote a `COMP` ledger row: no credit balance, no
voucher, no staff fulfilment. The name promised something the system did not issue. Perks now issue
a one-time, seven-day signed voucher that staff validate at the venue.

**Data + redemption (F14).** `perk_redemptions` stores one row per `(account, perk)` with
`point_cost`, `status ISSUED/REDEEMED`, `token_expires_at`, `redeemed_at/by`; migration
`0004_perk-vouchers.sql`. `packages/core/src/perks/service.ts` issues the voucher, debits points
(`debitWalletTx`, source `COMP`, refType `perk`), and writes `perk.voucher_issued` in the same
transaction. `hp1:<redemptionId>:<exp>:<hexMac>` is HMAC-bound to redemption/account/perk and signed
from the **stored** expiry, never persisted; `PERK_TOKEN_SECRET` falls back to pass/QR secrets.
Staff `redeemPerkVoucher` verifies the MAC/expiry, enforces property scope, and atomically flips
`ISSUED → REDEEMED` with `redeemed_by` + `perk.voucher_redeemed`; a replay returns
`alreadyRedeemed=true` with no second write. Tampered/expired tokens return `perk_invalid` /
`perk_expired`.

**Guest UI.** Wallet redemption now says “<Perk> redeemed · voucher added to Passes.” and invalidates
`["perkvouchers"]`. Passes gains a **Perk vouchers** section: name, description, cost, property,
Valid/Used/Expired, expiry; the QR and `hp1:` token exist only inside **View pass** (centered dialog,
`PassDetails kind="perk"`, **Copy token**). Empty: “No perk vouchers yet. Redeem a perk in Wallet.”

**Staff UI.** `parsePerkPayload` recognizes `hp1:` before `parsePassPayload`; camera/upload/manual
paths route vouchers to `redeemPerkVoucher` and never to reservation check-in. Verdicts:
**Voucher redeemed** / **Voucher already used**, with perk + member; property mismatch is
`forbidden`; the reservation flow is unchanged. `domain.perk.v1` now reaches the workers, SSE labels
and Mongo projector.

**Regression caught + fixed.** During integration the property-admin **Tiers** tab had drifted out
of `nav.ts`/`Shell.tsx`, `verify-mobile` expected it gone, and a test asserted group-only management.
The requested model is both admin roles; `requireAdmin` now guards the three tier mutations, the
Tiers tab is back for property admins, and the nav/BFF tests and 64-check viewport suite agree.

**Verified.** typecheck 13/13, lint 13/13, test 13/13 (**505 tests**: core 156 · bff-web 96 ·
bff-mobile 18 · observability 20 · ui 29 · mfe-loyalty 19 · workers 10 · mfe-shows 88 · mfe-limits 42 ·
web-shell 17 · domain 7 · mobile 3), build 13/13. `smoke:features` **60/60** (Dining Credit → `hp1:`
→ staff validates → replay already-used → guest sees Used → tampered rejected),
`smoke:ui` **44/44** (guest redeems, voucher section + QR/token dialog, staff validates in the Desk),
wiring 19/19, `verify:mobile` 64/64 at 390×844 and 360×800, `smoke:api --cdc` 12/12, pass 16/16.
Mongo shows both `perk.voucher_issued` and `perk.voucher_redeemed`.

**APK.** v1.4 (`versionCode 5`) at
`apps/mobile-capacitor/android/app/build/outputs/apk/debug/app-debug.apk`, **13,591,714 B**,
sha256 `e8e5278920c8a170c14970c5e3fc75c5af0d120d3cef4cae94a209d83686690d`; installed on
`emulator-5554` (versionCode 5 / versionName 1.4). `.env.example` now documents
`PERK_TOKEN_SECRET`. Docs updated in the same change: `ARCHITECTURE.md` §8, `PROGRESS.md`,
`README.md`, `RUNBOOK.md` §3/§4/§8, `STATUS.md`, `DEMO-CHECKLIST.md`, this entry.

Next: reset+seed before judging; capture the redeem → Passes → Desk validation sequence in the video.

## 2026-12-13 14:15 IST — Vice Noir reinstated, data de-corrupted, phone fit

Two directions collided and are now reconciled.

**Theme.** The flat obsidian revert (previous entry) read as unfinished, so the GTA VI "Vice Noir"
palette is back as the shipped theme — night abyss `#0C0D1B`/`#171830`/`#1F1F38`, cream ink
`#FFF1DC`, one coral accent `#F76685`, mint/aqua/red signals, the six-stop sunset ramp
(`#4C5FCA → #FFA948`) reserved for brand moments, Archivo display face, and the night ambient haze
with its 28s drift. The earlier bounding-box complaint is kept fixed: cards are transparent and
border/shadow-free, separation is hairlines, and only dialogs/sheets/dropdowns raise with one subtle
shadow. `gradient` export + `--hd-sunset*`/`--hd-night`/`--hd-panel`/`--hd-haze` vars restored in
`packages/ui/src/tokens.ts`; `index.html` mirrors, `AmbientBackground`, `theme.tsx` meta, and
`tools/landing/index.html` re-skinned to Vice (wordmark on the sunset ramp). `docs/adr/0003` and
`docs/20-VICE-NOIR-THEME.md` are normative again.

**Data.** The demo DB had drifted from repeated test/smoke runs (extra `broke-*`/`forecast-*` GUEST
accounts, an extra ledger row, reservations and a perk redemption). `db:reset` + `db:seed` restored
the canonical set — 9 accounts (2 guests), 3 properties, 7 venues, 4 tiers, 7 ledger rows,
6 reservations, 0 perk redemptions — and wallet points/tier credits match the ledger exactly
(guest 12,400/62,000 · ₹5,000; vip 4,145/20,725 · ₹2,500). Note the DB-backed suites still target
the live `resort` database, so `pnpm test`/smoke re-pollute it; reset afterwards (RUNBOOK §tests).

**Phone fit.** Filter chips wrap (no offscreen "Tables" at 360px), the Desk reservation form keeps
its label/full placeholder with a fixed-width Validate button, "Upload image" is a solid secondary
button, perk Redeem buttons are secondary (calmer), and Passes/Perk-voucher sections are
transparent (no leftover filled panel). `verify:mobile` 64/64 at 390×844, 360×800 and 411×914.

**Verified.** typecheck 13/13, lint 13/13, test 13/13 (505 tests), build 13/13, `smoke:ui` 44/44,
`verify:mobile` 64/64 ×3. APK v1.5 (`versionCode 6`) rebuilt and installed on `emulator-5554`
(14,367,880 B, sha256 `5acc8cdeee599e2e810dacea64db3d66cdb3ad23e36f80e58c8d8146c80b7df0`).
Next: walk the emulator now that the Vice APK is installed, then reset+seed before judging.

## 2026-12-13 14:48 IST — Flat Vice Noir background + Grafana live data + single-writer metrics

**Flat background.** Removed ambient gradient washes and drift across `packages/ui/src/` (`tokens.ts`, `AmbientBackground.tsx`), the shell/MFE HTML first-paint mirrors, and `tools/landing/index.html` (keeping only the functional QR checkerboard). Solid Vice Noir page `#0C0D1B` / `#FFF7EE` and coral `#F76685` accents stay intact. Cleaned stale "gradient stops" comment in `packages/ui/src/tokens.ts`.

**Grafana dashboards + single-writer metrics.**
- Root cause of empty dashboards: host apps had been restarted without `OTEL_EXPORTER_OTLP_ENDPOINT`; `scripts/stack.sh` now auto-detects `resort-otel-lgtm` on `up`/`restart` and exports `:4318`.
- Fixed business counter double-counting: removed direct `recordWalletCredit` and `recordReservation` calls from `packages/core/src/wallet/service.ts` and `packages/core/src/booking/service.ts`. Added `seats` to the `reservation.checked_in` outbox payload so `apps/workers/src/consumers/metrics.ts` (`recordDomainEvent`) is the single counter for `wallet_points_credited_total`, `booking_reservations_total`, and `limit_lock_events_total`. Updated `docs/OBSERVABILITY.md` §8.
- Verified live data across both Grafana dashboards (`heimdall-red` and `heimdall-business`): `node scripts/observe-check.mjs` passed **34 PASS / 0 WARN / 0 FAIL**, and every RED/business panel query returned live series with `service_name="workers"` as the sole writer for business counters.

**Gates & APK.**
- `pnpm typecheck && pnpm lint && pnpm build` 13/13 PASS; `pnpm test` 13/13 PASS (505 tests); `pnpm verify:wiring` 19/19 PASS; `pnpm smoke:api` 11/11 PASS; `pnpm smoke:features` 60/60 PASS; `pnpm test:cache` PASS; `pnpm smoke:ui` 44/44 PASS; `pnpm verify:mobile` 64/64 PASS.
- APK **v1.6** (`versionCode 7`, 13,565,290 B, sha256 `1c0250c3341d52307ff25a15130105dcdb88df3bfdde70b20fe072c449c1ed0b`) built with JDK 21 and installed on `emulator-5554`.
- Final `pnpm db:reset && pnpm db:seed` executed so the live demo DB is pristine.

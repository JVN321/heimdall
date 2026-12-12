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

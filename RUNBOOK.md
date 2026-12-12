# Heimdall Runbook

Everything needed to run, demo and test the platform locally.

- New here: read `README.md`, then `PROGRESS.md`.
- Current state and remaining work: `PROGRESS.md`.
- Architecture and ports: `ARCHITECTURE.md` §8.

---

## 1. Prerequisites

| Tool | Version | Check |
| --- | --- | --- |
| Node | ≥ 22 (tested 26.3) | `node -v` |
| pnpm | 12.x | `pnpm -v` |
| Docker + Compose | Compose v2+ | `docker compose version` |
| Chrome | 120+ (for UI smoke) | `google-chrome --version` |
| JDK 21 + Android SDK | only for the APK | `JAVA_HOME=/home/jvn/.jdks/jdk-21`, `ANDROID_HOME=/home/jvn/Android/Sdk` |

```bash
pnpm install
pnpm doctor:env      # toolchain, containers, wal_level, rs0, ports
```

---

## 2. One command to run everything

```bash
pnpm stack:up
```

This starts containers, resets + seeds the DB, registers the Debezium connector, and starts:

| Process | Port | Log |
| --- | --- | --- |
| `workers` (4 consumers + SSE) | 4010 | `.run/logs/workers.log` |
| `bff-web` | 4001 | `.run/logs/bff-web.log` |
| `bff-mobile` | 4002 | `.run/logs/bff-mobile.log` |
| `web-shell` | 3000 | `.run/logs/web-shell.log` |
| `mfe-loyalty` | 3001 | `.run/logs/mfe-loyalty.log` |
| `mfe-shows` | 3002 | `.run/logs/mfe-shows.log` |
| `mfe-limits` | 3003 | `.run/logs/mfe-limits.log` |

Open **http://localhost:3000**. Logins (password `demo1234`):

| User | Role | What to see |
| --- | --- | --- |
| `guest@demo.resort` | GUEST | 12,400 pts, GOLD, marina-bay 32% / ×3, booking + limits |
| `staff@demo.resort` | STAFF | marina-bay only, staff check-in panel |
| `admin@demo.resort` | GROUP_ADMIN | all properties, occupancy override |

Stop the apps (keeps containers and data): `pnpm stack:down`.
Stop everything: `bash scripts/stack.sh down --all`.
Status: `pnpm stack:status`. Keep data on next boot: `NO_RESET=1 pnpm stack:up`.

---

## 3. Five-minute demo script

1. **Guest login** (`guest@demo.resort`) → wallet shows **GOLD · 12,400 pts**, Marina Bay selected.
2. **Boost**: header shows **32% occupancy · ×3 points**. Open *Shows* → *Neon Tide Live* → the
   card itemises base + tier + boost + threshold.
3. **Book** → confirmation + QR-style pass. The pass is saved to `localStorage`
   (`resort.offlinePasses.v1`); open **Passes** in the header to see it.
4. **Limits**: *Play Limits* → set a cap of \$500 → *Simulate spend* \$250 twice → server locks
   top-ups; the meter turns red and the top-up button disables.
5. **Staff check-in**: sign out → `staff@demo.resort` → *Shows* → check-in with the reservation id
   from step 3 → toast shows the credited points.
6. **Admin boost flip**: sign in as `admin@demo.resort` → *Loyalty* admin panel → set Marina Bay
   occupancy to 80% → the guest's ×3 badge disappears live via SSE (no reload).
7. **CDC proof**: `pnpm cdc:smoke` → Debezium → Redpanda → Mongo + Valkey, 3/3 hops.

Reset before a clean run: `pnpm db:reset && pnpm db:seed`.

---

## 4. Tests — what exists and what passes

### Static gates (always runnable)

```bash
pnpm typecheck      # 13 packages
pnpm lint           # 13 packages
pnpm test           # unit + integration (core, BFFs, workers, MFEs, shell, mobile)
pnpm build          # every package; emits shell + 3 remoteEntry.js
```

### UI tests

| Layer | What | Command |
| --- | --- | --- |
| Unit | wallet/tier/boost math, limits guards, offline pass parsing, pass matrix, assemble-www | `pnpm --filter @resort/web-shell test` · `pnpm --filter @resort/mfe-loyalty test` · `pnpm --filter @resort/mfe-shows test` · `pnpm --filter @resort/mfe-limits test` · `pnpm --filter @resort/mobile test` |
| API | login cookie, wallet 12,400/GOLD, properties, mobile bearer, PWA assets, SSE | `pnpm smoke:api` (needs stack) |
| UI end-to-end | headless Chrome via CDP: title, login, wallet, venues, limits, PWA, SSE Live, offline drawer | `pnpm smoke:ui` (needs stack) |

There is **no visual-regression suite** and no cross-browser matrix; the E2E suite is a
functional smoke on the same Chromium the demo uses.

### Mobile tests

| Check | Command |
| --- | --- |
| `www` assembly (shell + remotes, missing-artifact failures) | `pnpm --filter @resort/mobile test` |
| APK build + embedded remotes | `pnpm --filter @resort/mobile run build:android` |
| APK artifact | `apps/mobile-capacitor/android/app/build/outputs/apk/debug/app-debug.apk` |

Native camera/biometric/Preferences behavior needs a device/emulator and is **not** covered by
automated tests yet (deferred; see `PROGRESS.md`).

### Everything at once

```bash
pnpm test:all          # gates + unit + stack up + API + UI smoke + mobile unit
KEEP_STACK=1 pnpm test:all
```

---

## 5. Manual service flow (no helper script)

```bash
pnpm docker:up
pnpm db:reset && pnpm db:seed
pnpm cdc:register
pnpm --filter @resort/workers start
pnpm --filter @resort/bff-web start
pnpm --filter @resort/bff-mobile start
pnpm --filter @resort/web-shell dev
pnpm --filter @resort/mfe-loyalty dev
pnpm --filter @resort/mfe-shows dev
pnpm --filter @resort/mfe-limits dev
```

---

## 6. Troubleshooting

| Symptom | Cause / fix |
| --- | --- |
| `port 3000/4001/… already in use` | a previous stack is running. `pnpm stack:status`, then `pnpm stack:down`; or kill the listener (`ss -ltnp \| grep :3000`). The stack script only stops processes it started. |
| `postgres is unhealthy` after changing compose | Postgres 18 needs the volume at `/var/lib/postgresql` (not `.../data`). Reset the volume: `docker compose down && docker volume rm heimdall_pgdata` (project name may differ) then `pnpm docker:up`. |
| `pnpm doctor` runs a pnpm command, not our checks | the script is `pnpm doctor:env` (pnpm reserves `doctor`). |
| `relation "resort_groups" does not exist` | migrations were not applied after a reset: `pnpm db:reset`. The reset script drops both `public` and the `drizzle` journal schema. |
| Debezium connector `FAILED` | `pnpm cdc:register` recreates it; check `docker compose logs debezium` and that `wal_level=logical`. |
| SSE dot stays “Live updates offline” | workers not running or `/events` proxy missing: `pnpm --filter @resort/workers start`, then reload. |
| GraphQL `PERSISTED_QUERY_NOT_FOUND` | only when `PERSISTED_QUERIES=strict`; leave it unset for the demo. |
| Seed data looks mutated | `pnpm db:reset && pnpm db:seed` (tests and smoke bookings mutate the demo DB). |
| APK build fails on JDK/SDK | export `JAVA_HOME=/home/jvn/.jdks/jdk-21` and `ANDROID_HOME=/home/jvn/Android/Sdk`; `android/local.properties` must point at the SDK. |

Logs: `.run/logs/*.log` (apps), `docker compose logs <service>` (infra).

---

## 7. Android emulator (optional)

Two modes were verified on the `Medium_Phone` AVD (Android 17, x86_64).

**A. Bundled APK (offline-capable shell).** No host server is reachable from the WebView, so the
app launches, renders Heimdall, and shows "Heimdall is offline" with a retry. This proves packaging
and branding, not the API.

```bash
export JAVA_HOME=/home/jvn/.jdks/jdk-21 ANDROID_HOME=/home/jvn/Android/Sdk
pnpm --filter @resort/mobile run build:android
adb -s emulator-5554 install -r apps/mobile-capacitor/android/app/build/outputs/apk/debug/app-debug.apk
```

**B. Live dev APK (full UI + API).** Loads the host shell in the WebView; cookies and MF2 remotes
stay same-origin.

```bash
pnpm stack:up
adb -s emulator-5554 reverse tcp:3000 tcp:3000
adb -s emulator-5554 reverse tcp:3001 tcp:3001
adb -s emulator-5554 reverse tcp:3002 tcp:3002
adb -s emulator-5554 reverse tcp:3003 tcp:3003

CAP_SERVER_URL=http://localhost:3000 \
  JAVA_HOME=/home/jvn/.jdks/jdk-21 ANDROID_HOME=/home/jvn/Android/Sdk \
  pnpm --filter @resort/mobile run build:android
adb -s emulator-5554 install -r apps/mobile-capacitor/android/app/build/outputs/apk/debug/app-debug.apk
```

Launch `com.resort.rewards`, sign in with a demo account, and verify wallet / venues / ×3 / SSE.
Rebuild without `CAP_SERVER_URL` to restore the bundled APK. On this machine the emulator is
visible in the T3 Device panel and driven with `agent-device`; `adb` is only used for install,
reverse ports and logs.

**Verified in emulator:** app launch, login (`guest@demo.resort`), wallet GOLD 12,400, ledger,
perks, Marina Bay 32%, venue list with ×3 badge, SSE `Live`, device back navigation.
**Not wired yet:** native camera capture and biometric prompts (adapters exist in
`apps/mobile-capacitor/src/native/`, no shell import).

## 8. Useful commands

Feature-by-feature UI test and recording script: [`docs/DEMO-CHECKLIST.md`](./docs/DEMO-CHECKLIST.md).

```bash
pnpm cdc:smoke                     # 3-hop event spine proof
pnpm --filter @resort/bff-web start
pnpm --filter @resort/mobile run build:android
curl -s localhost:4001/healthz
curl -s -X POST localhost:4001/graphql -H 'content-type: application/json' \
  -d '{"query":"{ properties { slug occupancyPct } }"}'
```

Docs: `README.md` · `PROGRESS.md` · `ARCHITECTURE.md` §8 · `docs/state/LOGBOOK.md`.

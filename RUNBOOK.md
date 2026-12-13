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

## 2. One command: Docker infrastructure + host apps

```bash
pnpm stack:up
```

That is the whole local stack. Docker runs the stateful dependencies; the seven
app processes run on the host with `tsx`/Rspack so edits hot-reload. No app image
is built.

What the command does, in order:

1. `docker compose up -d --wait` — Postgres 18, MongoDB 8, Valkey 9, Redpanda,
   Redpanda Console and Debezium. Named volumes keep data.
2. `pnpm db:reset && pnpm db:seed` — pristine INR demo data.
3. `pnpm cdc:register` — the `resort-outbox` connector.
4. Starts the host processes, waits for health, prints the banner.

| Process | Port | How it runs |
| --- | --- | --- |
| `web-shell` | 3000 | `pnpm --filter @resort/web-shell dev` (proxies `/graphql` → 4001, `/events` → 4010) |
| `mfe-loyalty` / `mfe-shows` / `mfe-limits` | 3001–3003 | Rspack dev servers |
| `bff-web` | 4001 | `tsx src/index.ts` |
| `bff-mobile` | 4002 | `tsx src/index.ts` |
| `workers` (5 consumers + SSE) | 4010 | `tsx src/main.ts` |
| `postgres` / `mongo` / `valkey` | 5432 / 27017 / 6379 | Docker |
| `redpanda` / console / Debezium | 9092 / 8080 / 8083 | Docker |
| `otel-lgtm` (optional) | 3005 · 4318 | Docker `observe` profile |
| `legacy-cage` (optional) | 8095 | `pnpm legacy:cage` |
| `landing` (optional) | 3004 | `pnpm landing` |

### Useful variants

```bash
NO_RESET=1 pnpm stack:up          # keep the existing database
OBSERVE=1 pnpm stack:up           # + Grafana/Tempo/Loki/Prometheus on :3005
pnpm stack:up:observe             # same as above
ONLY=bff-web,workers pnpm stack:up # infra still starts; only these apps start
pnpm stack:status                 # PIDs + container health
pnpm stack:logs                   # tail all app logs
pnpm stack:logs bff-web           # tail one
pnpm stack:down                   # stop host apps, keep containers/data
pnpm stack:down --all             # stop apps + containers (volumes kept)
pnpm stack:restart                # stop/start host apps; auto-exports OTLP if otel-lgtm is running
pnpm docker:up                    # infrastructure only, no apps
```

`ONLY` is for working on a subset: the database, CDC connector and containers
still come up, so the selected apps have their dependencies. It does not change
the fact that the normal demo path is all seven processes. The same switches are
available as script flags when you call the script directly:
`bash scripts/stack.sh up --observe --no-reset --only=bff-web,workers`.

Open **http://localhost:3000**. Logins (password `demo1234`):

| User | Role | What to see |
| --- | --- | --- |
| `guest@demo.resort` | GUEST | 12,400 pts, GOLD, property selector with `coins / ₹1`, Home/Wallet/Book/Limits |
| `staff@demo.resort` | STAFF | Palm Cove only, `Desk` (QR scan + arrivals roster) + `Events` (host/edit + attendee check-in), zero guest tabs |
| `padmin@demo.resort` | PROPERTY_ADMIN | Palm Cove only, `Dashboard` (earnings/revenue + occupancy), `Team` (add/edit/suspend/delete), `Events`, `Logs` |
| `admin@demo.resort` | GROUP_ADMIN | all properties, `Overview` (group revenue, low-revenue badge + 1-click boost), `Properties` CRUD + `coins / ₹1` config, `Team`, `Logs` |

Also seeded (same password): `vip@demo.resort` (Marcus Vale, 4,145 pts, 6 bookings),
`staff.riverbend@` / `staff.summit@`, `padmin.riverbend@` / `padmin.summit@`.
Internal slugs stay `marina-bay` / `riverbend` / `summit`; display names are **Palm Cove Goa**,
**Godavari Grand Hyderabad**, **Himalayan Crest Manali**.

### Why Docker only for infrastructure

The apps run from the workspace on purpose: `tsx` and Rspack give fast reload,
and the demo does not need an image registry. The stateful pieces are the ones
that benefit from Docker isolation and named volumes. For the production
deployment target (EKS/HPA/KEDA, Aurora/Atlas, multi-region), see
`docs/07-SCALING.md`. Full-app Docker images are intentionally out of scope for
this prototype.

### Scaling the local stack

- **Start a subset:** `ONLY=bff-web,workers pnpm stack:up` still brings up
  Postgres/Mongo/Valkey/Redpanda/Debezium and the CDC connector, then starts only
  the named host processes.
- **BFFs are stateless** and can be run on alternate ports
  (`BFF_WEB_PORT=4011 pnpm --filter @resort/bff-web start`), but the one-command
  path has no local load balancer. Put a proxy/LB in front before calling that
  horizontal scaling; production HPA/KEDA is in [`docs/07-SCALING.md`](./docs/07-SCALING.md).
- **Workers stay single-replica locally.** The process owns the in-memory SSE
  client set; scaling it would split the live feed. Split SSE or add a shared
  broadcast first.
- **State stores are single-node demo services** with named volumes. Watchers:
  `docker compose ps` and `pnpm stack:status`.

---

## 3. Demo script (8–10 minutes)

1. **Guest login** (`guest@demo.resort`) → **Home** shows **GOLD · 12,400 pts**, the next booking and
   a limits strip; tap the property pill to inspect each resort's **`coins / ₹1`** ratio and offer.
2. **Boost**: Home shows **32% occupancy · 3×**. Open **Book** → *Sunset Ragas* → the sheet
   itemises base + tier + boost + threshold before **Book seats**.
3. **Pass & perk voucher** → confirmation renders a **real QR** with a signed `hd1:` payload, valid
   once for 24 h. It is saved to `localStorage` (`resort.offlinePasses.v1`); in **Bookings** or
   **Passes**, the row itself hides the QR — **View pass** opens a centered dialog with the QR and
   the full token, and **Copy token** copies it. In **Wallet → Perks**, redeem **Dining Credit**
   (3,000 pts): the success notice points to **Passes**, where the 7-day **Perk vouchers** card opens
   the `hp1:` QR. Staff scan/paste it at the Desk to validate it once.
4. **Limits**: **Limits** tab → confirm the seeded **₹500** cap and **₹5,000** cash balance → add a
   **₹25 wallet top-up**, then **Spend simulator** → ₹250 twice (₹685 spent) → each spend debits
   stored value, the bar turns red and the server lock replaces the top-up action. The **Pace
   forecast** card turns the last-hour spend into a projected cap time, points at the cap and the
   visits left to the next tier before the lock.
5. **Staff check-in & support**: sign in as `staff@demo.resort` → **Desk** & **Events** only.
   In **Desk**, check in a pass with **Scan with camera** or **Upload image** (gallery/file picker);
   the **Member locks** card lists locked guests and **Unlock** clears the lock + today's spend.
   In **Events**, host or edit an event and check in attendees.
6. **Property Admin console**: `padmin@demo.resort` → **Dashboard** shows gross/checked-in revenue,
   venue breakdown and live occupancy override; **Team** create/edit/suspend/delete; **Events**
   manage venues; **Logs** shows property-scoped audit. The group-wide **Tiers** ladder is not
   editable here.
7. **Group Admin**: `admin@demo.resort` → **Overview** flags **Himalayan Crest Manali** as
   **Low Revenue**, one-click **Boost Coins / ₹1**; **Properties** full CRUD + base rate/offer;
   **Tiers** (group admin only) owns the group-wide ladder. Return to the guest picker: the effective rate changed.
8. **Cache + CDC**: `pnpm test:cache` → 1 miss + 9 hits per surface, key deleted ~700–760 ms after
   a property update, next read is a miss. `pnpm cdc:smoke` → 3/3 hops.
9. **Observability**: `pnpm observe:up` then `node scripts/observe-check.mjs`; open Grafana
   `:3005` for the RED/business dashboards and the two alert rules (`docs/OBSERVABILITY.md`).
10. **Security**: `pnpm security:scan` → Semgrep/Gitleaks/Trivy/zizmor PASS; show
    `docs/security/SCAN-REPORT.md` and the local `security-demo/sql-injection` branch. Do not claim
    a GitHub PR/branch-protection run; there is no remote.
11. **Legacy cage**: `pnpm legacy:cage` → `:8095`; play a hand. The ingress records spend, credits
    GAMING points, updates the limit snapshot and is idempotent on replay.

Reset before a clean run: `pnpm db:reset && pnpm db:seed`.

---

## 3.1 Landing page (`:3004`)

The marketing page is one build-free HTML file, served beside the stack:

```bash
pnpm landing          # http://localhost:3004  (health: /healthz)
```

`tools/landing/index.html` is the whole page; `scripts/landing-server.mjs` only
serves bytes. Its CTAs are rewritten to the visitor's host, so the same process
works on `localhost`, a LAN IP or a tunnel. It links to the web app (`:3000`),
the REST reference (`:4002/docs`) and Grafana (`:3005`). It is not part of
`pnpm stack:up`; start it when you want the public face next to the app.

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

Run `pnpm db:reset && pnpm db:seed` first: the unit, API and E2E assertions read the seeded wallet,
limit and tier figures, while the smoke scripts mutate them.

| Layer | What | Command |
| --- | --- | --- |
| Unit | wallet/tier/boost math, configurable ladder, cash debits/refunds, forecast projections, perk voucher tokens, limits guards, offline pass parsing, step-up (native-only), assemble-www | `pnpm test` (505 tests) |
| API | login cookie, wallet 12,400/GOLD, properties, mobile bearer, PWA assets, SSE | `pnpm smoke:api` (12 checks) |
| UI end-to-end | headless Chrome via CDP: four role workspaces, top-up, lock, pace forecast, perk voucher dialog, audit, PWA, SSE | `pnpm smoke:ui` (44 checks) |
| Admin UI E2E | dashboard, team create/edit/delete, venue create/edit/delete, profile/password, group panels | `pnpm smoke:admin` (14 checks) |
| Feature E2E | forecast + perk voucher + tier CRUD + spend cash/idempotency + insufficient funds + staff unlock + booking debit/refund + sign-up → team → venue → check-in | `pnpm smoke:features` (60 checks) |
| Pass crypto + QR | token round-trip, tamper/expiry/replay, QR shape, payload parsing | `pnpm test:pass` (18 tests) |
| Pass end-to-end | book → `hd1:` QR → staff check-in → replay/tamper/expired/cross-property | `pnpm smoke:pass` (16 checks) |
| Transport wiring | health, CORS, cookie + bearer for 9 roles, SSE, shell + 3 remotes | `pnpm verify:wiring` (19 checks) |
| Mobile viewport | 390×844 + 360×800 centring/fit, 9-role quick access, role nav, 30-page overflow/overlap scan, centred modal | `pnpm verify:mobile` (64 checks ×2) |
| Cache proof | read-through hit/miss + CDC invalidation + post-invalidate miss | `pnpm test:cache` |
| Security | Semgrep, Gitleaks, Trivy, zizmor local wrapper + report | `pnpm security:scan` |
| Observability | dashboards, metrics, traces, alert rules | `pnpm observe:up` + `node scripts/observe-check.mjs` |
| Load smoke | 10 VUs × 10 s read path, p95 threshold | `pnpm k6:smoke` |
| Screens | phone 390×844 + desktop 1440×900, dark + light | `pnpm screens` (needs stack) |

There is **no visual-regression suite** and no cross-browser matrix; the E2E suite is a
functional smoke on the same Chromium the demo uses.

### Mobile tests

| Check | Command |
| --- | --- |
| `www` assembly (shell + remotes, missing-artifact failures) | `pnpm --filter @resort/mobile test` |
| APK build + embedded remotes | `pnpm --filter @resort/mobile run build:android` |
| APK artifact | `apps/mobile-capacitor/android/app/build/outputs/apk/debug/app-debug.apk` |

Native camera/biometric behavior needs a device/emulator; `verify:mobile` covers the web layouts
and the APK flow is documented in §8. `pnpm verify:wiring` covers both cookie and bearer transports.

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
| APK cannot reach the host BFF | the bundled build uses `androidScheme: "http"` + `network_security_config.xml` and `10.0.2.2:4001`; keep `usesCleartextTraffic` and the network-security config, and check `curl localhost:4001/healthz` on the host. |
| Bundled APK shows "Cannot reach the resort server" | the host stack is not reachable from the emulator. Check `curl localhost:4001/healthz`, then Account → Connection → `http://10.0.2.2:4001` → Test connection. A physical device needs the host's LAN address. |
| APK signs in but every query is unauthorized | the stored bearer token belongs to another origin/base. Account → Connection → Apply & reload clears it and forces a fresh `loginWithToken`. |
| Browser GraphQL works but APK gets a CORS error | restart `bff-web` after pulling; CORS reflects the caller origin and allows `authorization` + `idempotency-key`. `node scripts/verify-wiring.mjs` proves the preflight. |

Logs: `.run/logs/*.log` (apps), `docker compose logs <service>` (infra).

---

## 7. iOS (macOS only)

The Capacitor 9 Xcode project is generated at `apps/mobile-capacitor/ios` (Swift Package Manager,
no CocoaPods). On a Mac:

```bash
pnpm install
pnpm --filter @resort/mobile cap:sync:ios
open apps/mobile-capacitor/ios/App/App.xcodeproj
```

Run the `App` scheme on an iPhone simulator. The bundled WebView auto-selects
`http://127.0.0.1:4001` for the simulator; a physical device needs the Mac's LAN origin in
Account → Connection. See [`docs/IOS.md`](./docs/IOS.md). **Compile/signing are unverified on the
Linux demo host.**

## 8. Android emulator (optional)

Two modes were verified on the `Medium_Phone` AVD (Android 17, x86_64). The AVD has **no screen-lock PIN** — swipe up if a lock screen appears.

**A. Bundled APK with a real transport (default).** The APK ships the shell + three remotes and
now talks to the host BFF directly: the runtime resolver defaults to `http://10.0.2.2:4001`
(emulator alias for the host) and derives SSE on `:4010`. Sign-in uses `loginWithToken` and an
`Authorization: Bearer` header, so no cookie/same-origin requirement. The host stack must be up.

```bash
export JAVA_HOME=/home/jvn/.jdks/jdk-21 ANDROID_HOME=/home/jvn/Android/Sdk
pnpm --filter @resort/mobile run build:android
adb -s emulator-5554 install -r apps/mobile-capacitor/android/app/build/outputs/apk/debug/app-debug.apk
```

On a physical device, open **Account → Connection**, set the host LAN origin
(`http://192.168.x.x:4001`), tap **Apply & reload**, then sign in. The probe runs a real
`{ properties { id name } }` query and reports the HTTP status it observed.

**B. Live dev APK (loads the shell from the host).** Useful when iterating on the UI without
rebuilding `www`; cookies and MF2 remotes stay same-origin with the dev server.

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

**Verified in emulator (2026-12-13, v1.4):** centred obsidian login with the 9-account quick-access
dropdown, guest Home 12,400/GOLD, ×3 boost, floating tab dock, Wallet/Book/Limits, staff
Desk/Events, property dashboard, group overview, Tiers tab, live SSE `Live`, device back
navigation. The Desk now offers **Scan with camera** and **Upload image**; both decode the same
signed `hd1:`/`hp1:` payload. The installed v1.4 APK was confirmed by `dumpsys` (versionCode 5 /
versionName 1.4); the UI walkthrough above is from v1.3 plus the v1.4 asset checks, since another
T3 session held the emulator during the last install.
After adding `android.permission.CAMERA` to the manifest, the camera path opens the live preview
inside the WebView; a manual reservation id checked in (`Checked in · +825 pts`) and a second tap
correctly showed **Already checked in**. Screenshot: `docs/screens/desk-checkin-android.png`.
**Still manual:** biometric prompt (adapter only) and a real photo of a QR through the emulator's
virtual camera — the camera preview proves the permission and `getUserMedia` path, not a decode
of a printed pass.

**Native camera bridge (automatic).** `assemble-www.mjs` copies
`apps/web-shell/public/native-bridge.js` into `www/` and injects it into the shell's
`index.html`, so the APK has `window.HeimdallNative.scanQr()` and the runtime transport helpers at
boot. It is a no-op in a browser and outside Capacitor.

Without the bridge the Desk falls back to live `BarcodeDetector` detection when the browser supports
it; **Upload image** always works through the gallery/file picker (`accept="image/*"`, no forced
`capture`). To verify camera scanning end-to-end on the emulator (mode B above): sign
in as `staff@demo.resort`, open **Desk**, tap **Scan with camera**, allow the camera, photograph a pass QR
shown on the host (or the emulator's virtual scene), and confirm the verdict card says
`Checked in · +N pts`.

## 9. Useful commands

Feature-by-feature UI test and recording script: [`docs/DEMO-CHECKLIST.md`](./docs/DEMO-CHECKLIST.md).

```bash
pnpm cdc:smoke                     # 3-hop event spine proof
pnpm verify:mobile                 # 390×844 + 360×800 layout checks (64)
pnpm test:cache                    # cache hit/miss + CDC invalidation proof
pnpm legacy:cage                   # legacy cage simulator on :8095
pnpm landing                       # Heimdall landing page on :3004
pnpm security:scan                 # Semgrep, Gitleaks, Trivy, zizmor
pnpm observe:up                    # Grafana/Tempo/Loki/Prometheus
pnpm stack:restart                 # restart apps so they export OTLP to :4318
node scripts/observe-check.mjs     # 34 telemetry/dashboard/alert checks
pnpm k6:smoke                      # 10 VUs × 10 s read-path smoke
pnpm --filter @resort/bff-web start
pnpm --filter @resort/mobile run build:android
curl -s localhost:4001/healthz
curl -s -X POST localhost:4001/graphql -H 'content-type: application/json' \
  -d '{"query":"{ properties { slug occupancyPct } }"}'
```

Docs: `README.md` · `PROGRESS.md` · `ARCHITECTURE.md` §8 · `docs/IOS.md` · `docs/state/LOGBOOK.md`.

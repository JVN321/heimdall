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
| `guest@demo.resort` | GUEST | 12,400 pts, GOLD, property selector with `coins / $1`, Home/Wallet/Book/Limits |
| `staff@demo.resort` | STAFF | marina-bay only, `Desk` (QR scan + arrivals roster) + `Events` (host/edit + attendee check-in), zero guest tabs |
| `padmin@demo.resort` | PROPERTY_ADMIN | marina-bay only, `Dashboard` (earnings/revenue + occupancy), `Team` (add/edit/suspend/delete), `Events`, `Logs` |
| `admin@demo.resort` | GROUP_ADMIN | all properties, `Overview` (group revenue, low-revenue badge + 1-click boost), `Properties` CRUD + `coins / $1` config, `Team`, `Logs` |

Also seeded (same password): `vip@demo.resort` (Marcus Vale, 4,145 pts, 6 bookings),
`staff.riverbend@` / `staff.summit@`, `padmin.riverbend@` / `padmin.summit@`.

Stop the apps (keeps containers and data): `pnpm stack:down`.
Stop everything: `bash scripts/stack.sh down --all`.
Status: `pnpm stack:status`. Keep data on next boot: `NO_RESET=1 pnpm stack:up`.

---

## 3. Five-minute demo script

1. **Guest login** (`guest@demo.resort`) → **Home** shows **GOLD · 12,400 pts**, the next booking and
   a limits strip; tap the property pill to inspect each casino's **`coins / $1`** ratio and active offer.
2. **Boost**: Home shows **32% occupancy · 3×**. Open **Book** → *Neon Tide Live* → the sheet
   itemises base + tier + boost + threshold before **Book seats**.
3. **Pass** → confirmation renders a **real QR** with a signed `hd1:` payload, valid once for 24 h.
   It is saved to `localStorage` (`resort.offlinePasses.v1`); the **Passes** segment shows it offline.
4. **Limits**: **Limits** tab → confirm the seeded **$500** cap → simulate spend past **$500** →
   the server locks top-ups and the bar highlights the active lock.
5. **Staff check-in & events**: sign in as `staff@demo.resort` → notice **Desk** & **Events** only
   (no guest Wallet/Limits). In **Desk**, scan/check in a pass from the arrivals roster or manual ID;
   in **Events**, host or edit an event and check in attendees.
6. **Property Admin console**: sign in as `padmin@demo.resort` → **Dashboard** shows property gross
   revenue, checked-in revenue, venue breakdown, and live occupancy override; **Team** supports
   creating, editing, suspending, and deleting staff; **Events** manages venues; **Logs** shows
   property-scoped audit activity.
7. **Group Admin boost & properties**: sign in as `admin@demo.resort` → **Overview** flags any
   underperforming property with **Low Revenue** and offers 1-click **Boost Coins / $1**;
   **Properties** supports full property CRUD plus `coins / $1` base ratios and offer headlines.
8. **CDC proof**: `pnpm cdc:smoke` → Debezium → Redpanda → Mongo + Valkey, 3/3 hops.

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
| UI end-to-end | headless Chrome via CDP: Home, wallet, venues, limits, PWA, SSE Live, passes, sign-up, Manage console | `pnpm smoke:ui` (needs stack) |
| Admin UI E2E | creates/edits/deletes a venue, creates/edits a staff member, saves the profile and changes the password | `pnpm smoke:admin` (needs stack) |
| Feature E2E | sign-up → team → scoped admin → venue → booking → check-in | `pnpm smoke:features` (needs stack) |
| Pass crypto + QR | token round-trip, tamper/expiry/replay, QR shape, payload parsing | `pnpm test:pass` |
| Pass end-to-end | book → `hd1:` QR → staff check-in → replay/tamper/cross-property | `pnpm smoke:pass` (needs stack) |
| Mobile viewport | 390×844 + 360×800 login/sign-up centring + fit, 9-role quick access, role nav, 30-page overflow/overlap scan, centred modal | `pnpm verify:mobile` (needs stack) |
| Screens | phone 390×844 + desktop 1440×900, dark + light | `pnpm screens` (needs stack) |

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

**Verified in emulator (2026-12-13):** centred obsidian login with the 9-account quick-access dropdown, guest Home 12,400/GOLD, ×3 boost, floating tab dock, Wallet/Book/Limits, staff Desk/Events, property dashboard, group overview, live SSE `Live`, device back navigation.
After adding `android.permission.CAMERA` to the manifest, **Scan pass** opens the live camera
preview inside the WebView; a manual reservation id checked in (`Checked in · +825 pts`) and a
second tap correctly showed **Already checked in**. Screenshot:
`docs/screens/desk-checkin-android.png`.
**Still manual:** biometric prompt (adapter only) and a real photo of a QR through the emulator's
virtual camera — the camera preview proves the permission and `getUserMedia` path, not a decode
of a printed pass.

**Native camera bridge (automatic).** `assemble-www.mjs` copies
`apps/web-shell/public/native-bridge.js` into `www/` and injects it into the shell's
`index.html`, so the APK has `window.HeimdallNative.scanQr()` and the runtime transport helpers at
boot. It is a no-op in a browser and outside Capacitor.

Without the bridge the Desk falls back to the `<input type="file" capture>` still capture, which
works in the APK today. To verify camera scanning end-to-end on the emulator (mode B above): sign
in as `staff@demo.resort`, open **Desk**, tap **Scan pass**, allow the camera, photograph a pass QR
shown on the host (or the emulator's virtual scene), and confirm the verdict card says
`Checked in · +N pts`.

## 9. Useful commands

Feature-by-feature UI test and recording script: [`docs/DEMO-CHECKLIST.md`](./docs/DEMO-CHECKLIST.md).

```bash
pnpm cdc:smoke                     # 3-hop event spine proof
pnpm verify:mobile                 # 390×844 + 360×800 layout checks (56)
pnpm test:cache                    # cache hit/miss + CDC invalidation proof
pnpm legacy:cage                   # legacy cage simulator on :8095
pnpm security:scan                 # Semgrep, Gitleaks, Trivy, zizmor
pnpm observe:up                    # Grafana/Tempo/Loki/Prometheus
pnpm --filter @resort/bff-web start
pnpm --filter @resort/mobile run build:android
curl -s localhost:4001/healthz
curl -s -X POST localhost:4001/graphql -H 'content-type: application/json' \
  -d '{"query":"{ properties { slug occupancyPct } }"}'
```

Docs: `README.md` · `PROGRESS.md` · `ARCHITECTURE.md` §8 · `docs/IOS.md` · `docs/state/LOGBOOK.md`.

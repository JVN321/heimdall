# P5/P6 plan — web prototype + Android wrapper

Planner: Antigravity / `gemini-4-hydrogen-high` (planning only, 2026-12-12).
Manager: DeepSeek. Packets are dispatched one wave at a time; `TOUCH` is exclusive per lane.

## T1 — [L4] Rspack 2 + MF2 foundation

TASK: Configure Rspack 2 and Module Federation 2.0 for `web-shell` (:3000) and the three independent remotes (`mfe-loyalty` :3001, `mfe-shows` :3002, `mfe-limits` :3003) with shared singletons and a remote error boundary.
CONTEXT: `ARCHITECTURE.md` (§4 #2, §7), the four app `package.json` files, `apps/web-shell/src/App.tsx`, `packages/domain/package.json`.
TOUCH: `apps/web-shell/package.json`, `apps/web-shell/rspack.config.mjs`, `apps/web-shell/src/remotes.d.ts`, `apps/web-shell/src/components/RemoteErrorBoundary.tsx`, `apps/mfe-*/package.json`, `apps/mfe-*/rspack.config.mjs`, `apps/mfe-*/index.html`, `apps/mfe-*/src/main.tsx`.
CONSTRAINTS:
- `@rspack/core` + `builtin:swc-loader` (automatic JSX) + `HtmlRspackPlugin`; `ModuleFederationPlugin` from `@module-federation/enhanced/rspack`.
- Expose `./Widget`, independent `remoteEntry.js`, CORS on remotes, `publicPath: "auto"`.
- Shared singletons: `react`, `react-dom`, `@tanstack/react-query` (add the existing lockfile version to the four package.json files; no registry fetch).
- Dev proxy in the shell: `/graphql` → `:4001`, `/events` → `:4010`; production remote URLs under `/remotes/<mfe>/remoteEntry.js`.
- `RemoteErrorBoundary` + `Suspense` so a stopped remote degrades instead of blanking.
- `dev` = `rspack serve`, `build` = `tsc --noEmit && rspack build`.
DONE WHEN: typecheck + build for all four apps exits 0 and emits `apps/web-shell/dist/index.html` + each `dist/remoteEntry.js`.
DO NOT: cross-MFE imports, `packages/**`, BFFs, mobile, root package.json, new registry packages, commit.

## T2 — [L4] Auth, roles, property switcher, remote mounting

TASK: Implement cookie-session auth, role-aware navigation, property switcher context, and federated remote mounting.
CONTEXT: `ARCHITECTURE.md` §2, §4 #2, §5.1; `packages/core/src/auth/types.ts`; `packages/domain/src/index.ts`; seed.
TOUCH: `apps/web-shell/src/**`, `apps/web-shell/index.html`.
CONSTRAINTS:
- GraphQL client with `credentials:"include"` and `Idempotency-Key`; `QueryClientProvider` via `createQueryClient()`.
- `me` + `properties` on load; login/logout mutations; one-click demo creds for guest/staff/admin (`demo1234`).
- `ShellContext` with account, role, properties, `selectedPropertyId`; STAFF/PROPERTY_ADMIN pinned to `me.propertyId`.
- Role gating; mount `mfe_loyalty/Widget`, `mfe_shows/Widget`, `mfe_limits/Widget` inside `RemoteErrorBoundary` + `Suspense`.
- `@resort/ui` Button + inline styles/plain CSS only; no `any`.
DONE WHEN: typecheck + lint + build exit 0; `curl :3000` contains "Resort Rewards".
DO NOT: mfe sources, mobile, `packages/**`, BFFs, passwords in localStorage, commit.

## T3 — [L4] Loyalty wallet + admin occupancy

TASK: Wallet balance, tier progress, property-tagged ledger, perk redemption, admin occupancy governance.
CONTEXT: `ARCHITECTURE.md` §4 #2, §5.1–§5.4; `mfe-loyalty` sources; contracts; seed.
TOUCH: `apps/mfe-loyalty/src/**`.
CONSTRAINTS:
- Live `wallet`, `ledger(limit)`, `perks(propertyId)`; `redeemPerk` with `Idempotency-Key`; `setOccupancy(propertyId, occupancyPct)`.
- Tier progress via `TIER_THRESHOLDS` + `tierForTierCredits`.
- Ledger rows show property, source, delta, `×N` badge when `multiplierBps > 10_000`; perks disabled when short.
- Admin panel (PROPERTY_ADMIN/GROUP_ADMIN): occupancy override, band preview (<70 1.5×, <50 2×, <35 3×), `earnPreview` probe; GAMING marked non-boosted.
- `@resort/ui` + inline styles/plain CSS; no cross-MFE imports.
DONE WHEN: typecheck + lint + build exit 0; `dist/remoteEntry.js` exists.
DO NOT: shell, other MFEs, `packages/**`, BFFs, uncontracted mutations, commit.

## T4 — [L4] Shows, earn preview, booking, QR, check-in

TASK: Property-filtered venues, itemised earn preview with boost badge, idempotent booking, deterministic QR pass, staff check-in.
CONTEXT: `ARCHITECTURE.md` §4 #2, §5.3–§5.4; `mfe-shows` sources; contracts; seed.
TOUCH: `apps/mfe-shows/src/**`.
CONSTRAINTS:
- `shows(propertyId)`, `earnPreview(...)`, `reservations`; itemised base/tier/boost/threshold/total; `×N` badge; `boostExhausted` fallback.
- `bookShow` with a stable per-attempt `Idempotency-Key`; `cancelReservation`.
- Zero-dependency deterministic SVG QR/matrix pass; persist to `localStorage` under `resort.offlinePasses.v1`.
- STAFF/ADMIN check-in panel with manual reservation id (optional `BarcodeDetector`/`getUserMedia`), calls `checkInReservation`.
- `@resort/ui` + inline styles/plain CSS; no new npm packages.
DONE WHEN: typecheck + lint + build exit 0; `dist/remoteEntry.js` exists.
DO NOT: shell, other MFEs, `packages/**`, BFFs, new npm deps, commit.

## T5 — [L4] Play limits

TASK: Group-wide daily cap, session timer, spend simulation, instant locked state, top-up blocking.
CONTEXT: `ARCHITECTURE.md` §2, §4 #2, §5.1; `mfe-limits` sources; seed.
TOUCH: `apps/mfe-limits/src/**`.
CONSTRAINTS:
- `limits` query, labelled GROUP-WIDE, never property-filtered.
- `setLimits`, `simulateSpend` with `Idempotency-Key`; spend meter from server state.
- Live client timer against `sessionLimitMinutes`; warning when exceeded.
- Server-authoritative lock UI; disable top-up when locked or cap reached; surface server error text.
DONE WHEN: typecheck + lint + build exit 0; `dist/remoteEntry.js` exists.
DO NOT: shell, other MFEs, `packages/**`, BFFs, property-scoped limits, commit.

## T6 — [L4] SSE + offline passes

TASK: Wire SSE to TanStack Query invalidation and offline pass rendering.
CONTEXT: `ARCHITECTURE.md` §4 #4, §5.6; `packages/domain`; shell; `mfe-shows`.
TOUCH: `apps/web-shell/src/**`, `apps/mfe-shows/src/**`.
CONSTRAINTS:
- `EventSource` when authenticated (proxy `/events` or `:4010`), reconnect indicator, toast strip.
- Invalidate exact keys: `wallet.credited`, `reservation.created`, `reservation.checked_in`, `limit.locked`, `property.occupancy_changed`.
- Offline pass drawer in shell when `navigator.onLine === false`, read `resort.offlinePasses.v1`.
DONE WHEN: typecheck + lint + build exit 0; SSE endpoint connects (`curl -N`).
DO NOT: other MFEs, mobile, `packages/**`, BFFs, commit.

## T7 — [L4] PWA + manual smoke gate

TASK: Manifest + minimal service worker + execute the full browser smoke list.
TOUCH: `apps/web-shell/public/**`, `index.html`, `src/main.tsx`, `rspack.config.mjs`.
CONSTRAINTS: manifest (standalone, #0b0b0b, inline SVG icon), `sw.js` network-only for `/graphql`, `/events`, `remoteEntry.js`; register only outside Capacitor; copy `public/**`.
DONE WHEN: builds exit 0, `dist/manifest.webmanifest` + `dist/sw.js` exist, 8-step smoke list recorded.
DO NOT: mfe sources, mobile, `packages/**`, BFFs, cache mutations, commit.

## T8 — [L5] Capacitor Android

TASK: Assemble `www` from built shell + remotes, wire camera/biometric/preferences/app adapters, generate Android project, build debug APK.
TOUCH: `apps/mobile-capacitor/**`.
CONSTRAINTS: `www` assembly script; `webDir: "www"`; existing Capacitor packages only; local `BiometricBridge` plugin or WebAuthn fallback; `npx cap add android && npx cap sync android`; `ANDROID_HOME=$HOME/Android/Sdk`; `build:android` runs `./gradlew assembleDebug`. Device testing deferred.
DONE WHEN: typecheck + lint exit 0; `android/app/build/outputs/apk/debug/app-debug.apk` exists.
DO NOT: shell/MFE sources, `packages/**`, BFFs, new registry packages, emulator runs, commit.

## Dependency order

```text
T1 → T2 → (T3 ∥ T4 ∥ T5) → T6 → T7 → T8
```

## Risks (recorded before dispatch)

1. No QR/biometric npm packages: SVG matrix + manual check-in; local Android plugin or WebAuthn.
2. No `setEarnRate`/`setBoostBand` mutation in the fixed BFF contract: admin edits occupancy live; earn rules/bands are read-only in the prototype.
3. Persisted-query strict mode only has 4 registered operations: leave `PERSISTED_QUERIES` unset during the prototype.
4. Cross-port cookies/SSE: shell dev proxy handles `/graphql` and `/events`; Capacitor testing deferred.
5. Android Gradle may need `ANDROID_HOME` + local.properties; SDK 36 and build-tools 36 are present.

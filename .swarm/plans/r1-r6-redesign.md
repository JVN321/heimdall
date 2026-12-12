# R1–R6 Redesign Plan — Heimdall ("The Watchman")

## 1. VERDICT
The R-ladder satisfies the brief (light-first Bauhaus theme + `heimdall.theme` switcher, constructed `BrandMark`/`Wordmark`, phone-first above-the-fold layout via `Sheet`/`Segmented`, and `hd1:` HMAC QR + Capacitor camera bridge). Most of R0/R1/R2/R4 and R5 (`pass-token.ts`, `qr.ts`, `PassMatrix`, `StaffCheckIn`, `test-pass.mjs`) already exist in the working tree; `@resort/mfe-shows` currently fails `typecheck` at `src/Widget.tsx:452-453` because `VenueCard.tsx` already moved to `onOpen`.

Plan/code defects to fix before dispatch:
1. **TOUCH overlap:** `R1` `DONE WHEN` permits editing `scripts/e2e-ui.mjs` outside `R1` `TOUCH`, overlapping `R6` (`scripts/e2e-ui.mjs`). Keep `R1` strictly in `apps/web-shell/**`; leave selector edits to `R6`. Also `R1` (`Shell.tsx`) renders `<ShowsWidget {...scope} />` for both `book` and `desk` without passing `tab`; add `tab?: "book" | "desk"` on `ShellScope`.
2. **AGENTS.md violations:** `R5` uses both `qrcode-generator` and `jsqr` (already in `apps/mfe-shows/package.json`), so both must be listed in `ARCHITECTURE.md §3/§4` (in R6 docs sync). `docs/13` §0 has `res.com.rewards` typo instead of `com.resort.rewards`. `installNativeBridge()` (`apps/mobile-capacitor/src/native/bridge.ts`) is never called; wire it inside `apps/mobile-capacitor` (`prepare:www`) so `web-shell` never imports `@capacitor/*`. `HomeScreen.tsx` renders two blue primary buttons when `isStaff && !next`.
3. **Non-command DONE WHEN:** `R0` (`logo.svg`/`icon.svg` exist), `R5` (phone-camera decode recorded), and `R6` (`docs/screens/` linked in `PROGRESS.md`) contain non-command clauses. Packets below enforce exit-0 commands.

## 2. Task Packets (R1–R5)

### R1
TASK: Finalize light-first shell (`AppBar`, `TabBar`, `HomeScreen`, `LoginScreen`, `AccountSheet`), fix `STAFF` double blue CTA, and pass `tab` in `ShellScope` for `Book` vs `Desk`.
CONTEXT: `docs/12-DESIGN-LANGUAGE.md` §3–§10, `apps/web-shell/src/shell/{Shell.tsx,nav.ts,scope.ts,theme.ts}`, `apps/web-shell/src/screens/HomeScreen.tsx`, `apps/web-shell/src/components/{AppBar,TabBar,LoginScreen,AccountSheet}.tsx`
TOUCH: `apps/web-shell/src/**`, `apps/web-shell/index.html`
CONSTRAINTS: Primary number + single blue action above fold at `390x844`; `TabBar` 64 px + safe area; pass `tab: tab === "desk" ? "desk" : "book"` on `ShellScope`; for `STAFF` with no `next`, use ghost/no `book` CTA so only `Open the desk` is blue; preserve lazy MF2 remotes, `RemoteErrorBoundary`, SSE `Live`, property switcher, logout cache clear, and `heimdall.theme` persistence.
DONE WHEN: `pnpm --filter @resort/web-shell typecheck && pnpm --filter @resort/web-shell test && pnpm --filter @resort/web-shell build` exits 0.
DO NOT: Edit `packages/ui/**`, `apps/mfe-*/**`, `packages/contracts/**`, `scripts/**`, or commit.

### R2
TASK: Complete Wallet (`mfe-loyalty`) re-cut by tucking `AdminPanel` behind a role pill/`Sheet` so the guest/admin landing scroll stays minimal and token-pure.
CONTEXT: `docs/12-DESIGN-LANGUAGE.md` §4/§9/§10.2, `apps/mfe-loyalty/src/Widget.tsx`, `apps/mfe-loyalty/src/components/{WalletCard,PerksPanel,LedgerList,AdminPanel,Notice}.tsx`
TOUCH: `apps/mfe-loyalty/**`
CONSTRAINTS: Consume `@resort/ui` tokens only (no ad-hoc hex); hero `WalletCard` + 3-visible horizontal `PerksPanel` + collapsed 5-row `LedgerList` with `"View all"` `Sheet` + `"How points work"` `Sheet`; move `AdminPanel` into a `Sheet` opened by a role `Pill`/button in the header; preserve GraphQL queries/mutations, `Idempotency-Key`, and tier math.
DONE WHEN: `pnpm --filter @resort/mfe-loyalty typecheck && pnpm --filter @resort/mfe-loyalty test && pnpm --filter @resort/mfe-loyalty build` exits 0.
DO NOT: Change `lib/api.ts` GraphQL semantics, `packages/ui/**`, other MFEs, or commit.

### R3
TASK: Re-cut `mfe-shows` `Widget.tsx` to match the updated `VenueCard.tsx` (`onOpen`), Bauhaus tokens, `Segmented` (`Tonight · Bookings · Passes`), detail `Sheet`, and `Desk` view.
CONTEXT: `docs/12-DESIGN-LANGUAGE.md` §9/§10.2, `apps/mfe-shows/src/Widget.tsx`, `apps/mfe-shows/src/lib/{scope,theme}.ts`, `apps/mfe-shows/src/components/{VenueCard,ReservationsPanel,EarnBreakdown}.tsx`, `scripts/e2e-ui.mjs` (§passes click)
TOUCH: `apps/mfe-shows/src/Widget.tsx`, `apps/mfe-shows/src/lib/{scope,theme}.ts`, `apps/mfe-shows/src/components/{VenueCard,ReservationsPanel,EarnBreakdown}.tsx`
CONSTRAINTS: Use `@resort/ui` (`Segmented`, `Sheet`, `Card`, `Button`, `Pill`, `Icon`); add optional `tab?: "book" | "desk"` to `ShellScope` (fallback `#/desk` hash); `Book` shows category filter chips + 2-line `VenueCard` rows (`onOpen` -> detail `Sheet` with seat stepper + `EarnBreakdown` + single blue `Book seats` button -> QR confirmation via `PassMatrix`); keep `Passes` segment label starting with `"Passes"` for `e2e-ui.mjs`; when `tab === "desk"` (and `isStaff`), lead with `StaffCheckIn` + compact `OfflinePasses`; keep `PassMatrix`, `StaffCheckIn`, `OfflinePasses` prop signatures unchanged.
DONE WHEN: `pnpm --filter @resort/mfe-shows typecheck && pnpm --filter @resort/mfe-shows test && pnpm --filter @resort/mfe-shows build` exits 0.
DO NOT: Edit `apps/mfe-shows/src/lib/{api,passes,qr}.ts`, `apps/mfe-shows/src/components/{PassMatrix,StaffCheckIn,OfflinePasses}.tsx`, `packages/ui/**`, `apps/bff-web/**`, or commit.

### R4
TASK: Verify and tighten `mfe-limits` so status sentence, `SpendMeter`, `SessionTimer`, single blue `"Adjust limit"` `Sheet`, and collapsed `"Judge demo tools"` match `docs/12`.
CONTEXT: `docs/12-DESIGN-LANGUAGE.md` §4/§9/§10.2, `apps/mfe-limits/src/Widget.tsx`, `apps/mfe-limits/src/components/{SpendMeter,SessionTimer,LimitsForm,LockBanner,SpendSimulator,TopUpPanel}.tsx`
TOUCH: `apps/mfe-limits/**`
CONSTRAINTS: Never forward `propertyId` (group-wide); keep `GROUP-WIDE` visible text for `e2e-ui.mjs`; one blue fill (`Adjust limit`) above the fold; keep honest disabled `TopUpPanel` and `SpendSimulator` inside `<details>` `"Judge demo tools"`; preserve `Idempotency-Key` and gaming-never-boosted copy.
DONE WHEN: `pnpm --filter @resort/mfe-limits typecheck && pnpm --filter @resort/mfe-limits test && pnpm --filter @resort/mfe-limits build` exits 0.
DO NOT: Change `lib/limits.ts` server-truth semantics, `packages/ui/**`, other MFEs, or commit.

### R5
TASK: Finalize signed `hd1:` QR pass verification, camera/WebView scan (`window.HeimdallNative` bootstrap), and automated pass + Capacitor test gates.
CONTEXT: `docs/13-REDESIGN-PLAN.md` §3/§6, `apps/bff-web/src/graphql/{pass-token.ts,schema.ts,errors.ts}`, `apps/mfe-shows/src/lib/{api,passes,qr}.ts`, `apps/mfe-shows/src/components/{PassMatrix,StaffCheckIn,OfflinePasses}.tsx`, `apps/mobile-capacitor/src/native/{bridge,qr,biometric}.ts`, `apps/mobile-capacitor/scripts/assemble-www.mjs`, `scripts/test-pass.mjs`
TOUCH: `apps/mfe-shows/src/lib/{api,passes,qr}.ts`, `apps/mfe-shows/src/components/{PassMatrix,StaffCheckIn,OfflinePasses}.tsx`, `apps/bff-web/src/graphql/**`, `apps/mobile-capacitor/**`, `scripts/test-pass.mjs`, `package.json` (scripts only)
CONSTRAINTS: Keep `hd1:<reservationId>:<expEpoch>:<hmac>` over `reservationId|accountId|propertyId|expEpoch` (24h TTL, `PASS_TOKEN_SECRET` override, `verifyPassToken` before atomic `CHECKED_IN` in `checkInReservation`); bundle/inject `installNativeBridge()` into Capacitor `www` via `apps/mobile-capacitor` so `window.HeimdallNative` exists on Android without `web-shell` importing `@capacitor/*`; scan ladder: `HeimdallNative.scanQr` -> `BarcodeDetector` + `getUserMedia` -> file capture (`jsqr`) -> manual id (no crash on permission denial); no schema migration; no new deps beyond `qrcode-generator` and `jsqr` (already installed).
DONE WHEN: `pnpm test:pass && pnpm --filter @resort/mobile test && pnpm --filter @resort/bff-web test && pnpm --filter @resort/mfe-shows typecheck` exit 0.
DO NOT: Edit `drizzle/**`, `packages/contracts/**`, `apps/mfe-shows/src/Widget.tsx`, other MFEs, `packages/core/src/booking/**`, or commit.

## 3. Per-Screen Acceptance Checklist (R1–R4, `docs/12` §10.1 & §15)

| Screen | Above fold @ `390x844` | One blue fill | 2 px border / 0–2 px radius / hard shadow | 48 px targets | Light + Dark (`heimdall.theme`) |
| --- | --- | --- | --- | --- | --- |
| Login (R1) | Bauhaus poster + 3 demo chips + form | `Sign in` button only | Poster card + inputs + chips | Inputs + demo chips + `Sign in` | Tested in `docs/screens` |
| Home (R1) | Hero points + tier bar + Next pass + Limits strip | 1 CTA (`Open the desk` for staff; `Show pass`/`Browse tonight` for guest) | `Card` + `ProgressBar` | `AppBar` chips, `TabBar` (64 px), card CTAs | Token CSS vars |
| Wallet (R2) | Hero `12,400 pts` + tier bar + 3 perks | At most 1 primary redeem/action | `WalletCard` + `PerksPanel` tiles | Perk buttons, `View all`, `How points work`, admin pill | Token CSS vars |
| Book + Sheet (R3) | `Segmented` + filter chips + >=2 `VenueCard` rows | `Book seats` inside detail `Sheet` only | 2 px `VenueCard` + `Sheet` top border | Segment tabs, filter chips, venue rows, stepper `+/-` | Token CSS vars; QR stays `#14110D` on `#FFF` |
| Desk (R3/R5) | Scan pass CTA + camera/capture + manual id | `Scan pass` / `Check in` primary | `StaffCheckIn` card + `PassMatrix` quiet zone | Scan, capture, manual submit >= 48 px | Token CSS vars |
| Limits + Sheet (R4) | Status headline + `SpendMeter` + `SessionTimer` + `Adjust limit` | `Adjust limit` (and `Save limits` inside `Sheet`) | Meter track + timer + `<details>` | `Adjust limit`, `<summary>`, `How limits work` | Token CSS vars |

## 4. Top Risks
1. **Broken `mfe-shows` build today:** `apps/mfe-shows/src/Widget.tsx` passes removed props (`bookingShowId`, `onBook`) to `VenueCard.tsx`, blocking `tsc`, `rspack build`, and `assemble-www.mjs` until R3 lands.
2. **Android native camera bridge unwired:** `installNativeBridge()` (`apps/mobile-capacitor/src/native/bridge.ts`) is exported but never invoked at WebView boot, so `window.HeimdallNative` is `undefined` in the APK unless `assemble-www.mjs` injects it.
3. **15 UI smoke regressions (`scripts/e2e-ui.mjs`):** Checks require exact text/labels (`12,400`, `GOLD`, `×3`/`3x`, `Book` tab -> `Neon Tide`, `Limits` tab -> `GROUP-WIDE`, `Book` -> button starting with `Passes` -> `No saved passes yet`/`Offline`, `Live` status).
4. **Module Federation unshared `@resort/ui`:** `rspack.config.mjs` shares `react`, `react-dom`, `@tanstack/react-query` — NOT `@resort/ui`. Theme stays synced via `data-theme` + `CustomEvent`, but every remote bundles its own `@resort/ui` and `Sheet` (`position: fixed` without portal can trap inside transformed ancestors).
5. **`Desk` vs `Book` tab collision:** `Shell.tsx` currently mounts `<ShowsWidget {...scope} />` identically for `book` and `desk`; without `scope.tab` (or `#/desk` check), staff tapping `Desk` land on the guest venue browser first.

## 5. HANDOFF
```md
PHASE: R1-R5 (R0 tokens/mark landed; R1/R2/R4 partial; R3 broken on Widget.tsx)
GATE: pnpm --filter @resort/web-shell typecheck && pnpm --filter @resort/mfe-loyalty test && pnpm --filter @resort/mfe-shows typecheck && pnpm --filter @resort/mfe-limits test && pnpm test:pass
DONE: packages/ui tokens/BrandMark/Icon/Sheet/Segmented/ThemeToggle; bff-web pass-token.ts + schema verifyPassToken; qr.ts + PassMatrix + StaffCheckIn + test-pass.mjs
OPEN QUESTIONS (<=5):
1. Should PROPERTY_ADMIN / GROUP_ADMIN also see the DESK tab in nav.ts, or only STAFF?
2. Should R5 inject installNativeBridge() via a small esbuild/rspack IIFE in apps/mobile-capacitor/scripts/assemble-www.mjs?
3. Confirm whether R1/R2/R4 already-dirty edits in the workspace count as ready for gate or need a polish pass first.
NEXT PACKETS: R1 (polish Staff CTA + pass tab) -> R2/R3/R4 parallel (fix R3 Widget.tsx first) -> R5 (wire native bridge + test:pass + APK) -> R6 (pnpm screens + e2e-ui.mjs + docs)
```

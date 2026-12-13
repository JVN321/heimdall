# 18 — UI reset, iOS, India data & legacy cage simulator

> **Status:** complete (2026-12-13). Evidence: `pnpm verify:mobile` 60/60 at 390×844 and
> 360×800, `docs/CACHE-PROOF.md`, `docs/IOS.md`, `docs/security/SCAN-REPORT.md`,
> `tools/legacy-cage`, `docs/screens/`. **Manager:** DeepSeek. **Baseline:** `649699f`.
> **Scope:** visual reset (flat dark, no WebGL), custom quick access, top bar, skeletons,
> INR/India demo data, Capacitor iOS target, legacy HTML cage simulator.
> **Companion plan:** [`19-PLATFORM-SCORE-PLAN.md`](./19-PLATFORM-SCORE-PLAN.md) (cache,
> security scans, observability, rubric checker).

---

## 0. Why this wave

The current surface is grey, heavy-glass, WebGL-driven and uses the native `<select>` for demo
accounts. The top bar is cramped. The demo data is US-centric. There is no iOS target and no
practical way to show the legacy system driving the loyalty/limits engine.

This wave resets the visual language, localizes the demo, adds the missing platform targets and
demo tooling. It is **not** a new product domain: wallet, booking, limits, roles, outbox, cache and
CDC invariants stay exactly as documented.

## 1. Acceptance (must all be true)

1. No WebGL anywhere in the shipped surface; background is layered CSS gradients with a subtle
   animation, optimized (no canvas, no per-frame JS).
2. Darker, flatter UI: obsidian page, near-opaque card surfaces, thin hairline borders, orange
   accent; no broad grey glass. Text contrast ≥ WCAG AA on all screens.
3. Quick access is a custom React listbox (shadcn-style), grouped, keyboard accessible, scrolls
   inside the panel; native `<select>` is gone from login.
4. Top bar: brand + live state left, compact property control, avatar right; no overlap at
   360/390/1440; property name truncates with an ellipsis and never pushes the avatar off screen.
5. Skeletons for boot/login-async and the first load of Home, Wallet, Book, Limits, dashboards,
   team/events/logs; no bare "Loading…" text on primary screens.
6. INR everywhere: `₹`, `en-IN` grouping, `Asia/Kolkata`, Indian property names/cities, Indian
   guest/staff names, `INR` currency in the DB seed and UI. No `$` or `USD` user-facing.
7. iOS: `apps/mobile-capacitor/ios` exists, `@capacitor/ios` installed, `cap sync ios` documented;
   build requires macOS and is marked unverified on this Linux host (honest).
8. Legacy simulator: standalone HTML app + tiny local server, sends signed game-play events to a
   real ingress endpoint; the response shows points credited, games played, spend and remaining
   cap; the same data appears in the app via SSE.
9. QR: encode → scan/decode → check-in → replay rejection proven on web and Android; simulator can
   also show a pass QR for manual scanning.
10. `pnpm verify:mobile` (390 + 360), `pnpm verify:wiring`, `pnpm smoke:ui`, typecheck/lint/test
    all green; screenshots refreshed.

## 2. Visual direction (flat obsidian)

| Token | Value | Use |
| --- | --- | --- |
| page | `#08080A` | base |
| surface | `#111116` | cards, opaque |
| surface-2 | `#17171E` | raised rows |
| border | `rgba(255,255,255,0.08)` | hairline |
| text | `#F5F5F7` | primary |
| muted | `#A8A8B3` | secondary |
| accent | `#F97316` | primary action, live |
| accent-soft | `rgba(249,115,22,0.14)` | wash |

- Radius 14 (cards), 10 (controls), 999 (pills).
- Shadows: one soft `0 10px 30px -18px rgba(0,0,0,.8)`; no 38px blur everywhere.
- Background: 3–4 CSS radial/linear gradients (deep charcoal + ember + a warm horizon), one
  slow `@keyframes` translation/opacity at 24–30s, disabled under `prefers-reduced-motion`;
  `background-attachment: fixed` avoided on mobile.
- Glass only for the modal scrim and nav dock ("a little glass"), not every card.

## 3. Lanes and file ownership

| Lane | Owns | Must not touch |
| --- | --- | --- |
| **U1 design system** | `packages/ui/src/{tokens.ts,theme.tsx,Sheet.tsx,Button.tsx,Card.tsx}`, `packages/ui/src/backgrounds/**`, `packages/ui/src/components/ui/**`, new `DropdownMenu`, `Skeleton` | `apps/**` except index.html CSS mirrors |
| **U2 shell** | `apps/web-shell/src/{App.tsx,components/**,screens/**,shell/theme.ts}`, `apps/web-shell/index.html` | `packages/ui/**`, MFEs, `lib/format*` |
| **U3 MFEs** | `apps/mfe-loyalty/src/**`, `apps/mfe-shows/src/**`, `apps/mfe-limits/src/**`, their `index.html` | `packages/ui/**`, shell, backend |
| **U4 India data** | `scripts/db/seed.ts`, `apps/web-shell/src/lib/{home,auth,format}*.ts`, `apps/mfe-*/src/lib/format.ts`, `screens/shared.tsx`, currency tests | visual components, backend schema except seed |
| **U5 iOS** | `apps/mobile-capacitor/{package.json,capacitor.config.ts,ios/**}`, `scripts/**` mobile | Android UI, shell |
| **U6 legacy ingress** | `apps/bff-mobile/src/api/routes/legacy.ts`, `packages/core/src/games/**`, `packages/core/src/index.ts`, `tools/legacy-cage/**`, tests | bff-web schema, UI |
| **U7 QR proof** | `scripts/verify-qr.mjs`, `docs/QR-PROOF.md` (read-only source) | everything else |

Concurrency: U1 → U2/U3 in parallel (U2/U3 read U1 tokens); U4 can run beside U3 if it avoids
component files; U5/U6/U7 in parallel. U4 owns `screens/shared.tsx`; no other lane edits it.

## 4. Checklist

### U1 — Flat dark design system
- [x] Replace `GrainientPattern` with `AmbientBackground` (CSS only, no canvas, no rAF).
- [x] Token palette: page/surface/surface-2/border/text/muted/orange; remove grey glass tokens.
- [x] Cards flat opaque, hairline border, one soft shadow; Sheet/dialog scrim only.
- [x] Button/focus/disabled states readable on flat surfaces.
- [x] `DropdownMenu` primitive: button trigger, portal panel, groups, check/selected state,
      keyboard arrows/Enter/Escape, click-outside, scroll inside, `aria-*`.
- [x] `Skeleton` primitive + shimmer (CSS animation, reduced-motion safe).
- [x] Update index.html CSS mirrors; remove WebGL fallback.

### U2 — Shell
- [x] App bar: brand + live left; compact property pill center/right; avatar right; 360/390/1440
      no overlap. Property pill truncates; occupancy/boost folded into the picker only.
- [x] Login: custom quick-access listbox with 9 grouped accounts; no native select.
- [x] Home: flat cards, skeleton states, primary action above fold.
- [x] Account/Property/Sheet modals: centred, flat surface, full scrim.
- [x] Skeletons for boot + Home + async panels.
- [x] Remove remaining "glass" copy or grey surfaces from shell.

### U3 — MFEs
- [x] Wallet: flat surface, skeleton hero/ledger/perks.
- [x] Book: flatter venue cards, filter chips wrap, skeleton list, QR white quiet zone.
- [x] Limits: flat meter, skeleton, compact buttons; lock stays red.
- [x] No card `backdrop-filter`; only sheet scrim.
- [x] Verify at 390/360; no horizontal overflow or control overlap.

### U4 — India data
- [x] Currency `INR`, locale `en-IN`, `₹` formatting; `Asia/Kolkata`.
- [x] Property names/cities: e.g. **Palm Cove Goa**, **Godavari Grand Hyderabad**,
      **Himalayan Crest Manali**; internal slugs may stay stable and be documented.
- [x] Indian guest/staff names (Aarav Sharma / Meera Iyer / …), Indian demo emails unchanged.
- [x] Points/coins labels: "coins / ₹1" (internal column name unchanged, display localized).
- [x] Seed prices/turnover display in INR; tests updated for money strings where asserted.
- [x] No `$`/`USD` remains in user-facing copy.

### U5 — iOS
- [x] Add `@capacitor/ios`, `ios/` project, `cap:sync:ios`, `build:ios` docs.
- [x] Safe-area audit for notch/home indicator; `viewport-fit=cover`.
- [x] Document macOS/CocoaPods requirement and unverified status on Linux.

### U6 — Legacy cage simulator
- [x] Standalone `tools/legacy-cage/index.html` (form: member, property, game, stake) + tiny
      `scripts/legacy-cage-server.mjs` serving it on :8095.
- [x] `POST /api/v1/legacy/game-play` on bff-mobile with `x-legacy-key`; validates Zod; resolves
      member/property; one transaction: spend + GAMING points + outbox; response
      `{ points, gamesPlayed, spentTodayCents, remainingCents, locked }`.
- [x] "Games played" count from GAMING ledger (or a dedicated counter if chosen).
- [x] HTML app displays the response and a recent-events list; SSE badge optional.
- [x] Demo: play 3 games, watch Home/Wallet/Limits update live; cap blocks the next play.

### U7 — QR proof
- [x] `verify-qr.mjs`: generate pass, decode with jsQR, check in, replay rejected, tampered token
      rejected, cross-property rejected.
- [x] Screenshot of QR + staff desk check-in; document.

## 5. Gates

```bash
pnpm typecheck && pnpm lint && pnpm test
pnpm verify:mobile && pnpm verify:wiring
pnpm smoke:ui && pnpm smoke:api
pnpm test:pass && pnpm smoke:pass
node scripts/verify-qr.mjs
node scripts/legacy-cage-server.mjs   # manual, then POST from the HTML app
pnpm build && pnpm --filter @resort/mobile run build:android
```

## 6. Risks

1. INR touches points math/labels; keep `amountCents` as paise (₹1 = 100) and update display and
   seed values together. Do not half-convert.
2. Replacing the native select must stay accessible; test keyboard and click-outside.
3. iOS cannot be compiled on Linux; the target is generated and typechecked only.
4. Legacy ingress must be idempotent on a client key; replay must not double-credit.
5. Removing WebGL must not reduce readability; verify with screenshots and contrast checks.

---

## 7. Execution order

1. U1 → screenshots + unit tests.
2. U2/U3/U4 in parallel → mobile verify + screenshots.
3. U5/U6/U7 in parallel → Android/legacy/QR proofs.
4. Final gates, docs, rubric checker (plan 19).

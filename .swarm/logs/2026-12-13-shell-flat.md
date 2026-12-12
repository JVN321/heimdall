# U2 — Shell: flat surfaces, top bar, custom quick access, skeletons, INR

**Lane:** U2 shell
**Worker:** DeepSeek V4.1 Flash (lane subagent)
**Date:** 2026-12-13 (IST)
**Scope:** `apps/web-shell/src/{App.tsx,components/**,screens/** except shared.tsx,shell/**}`,
`apps/web-shell/index.html`, this log.
**Not touched:** `packages/ui/**`, `apps/mfe-*/**`, `apps/web-shell/src/lib/**`,
`apps/web-shell/src/screens/shared.tsx`. **No commit.**

## Files changed

| File | Change |
| --- | --- |
| `src/App.tsx` | `AmbientBackground` replaces `GrainientPattern`; stale "frosted glass refracts" comment replaced with the flat-surface contract. |
| `src/components/AppBar.tsx` | Rewritten: brand + wordmark + live dot left; compact property trigger + avatar right; no coins/occupancy, no title. |
| `src/components/LiveActivity.tsx` | Live label wrapped in `.hd-live-text` so phones show the dot only. |
| `src/components/LoginScreen.tsx` | Native `<Select>` → `DropdownMenu` (9 grouped accounts); local `filter: blur()` removed; stale "Aurelia Resorts" operator copy → "Resort loyalty"; signup name placeholder → Aarav Sharma. |
| `src/components/BootScreen.tsx` | Brand + wordmark + skeleton bars (no "Opening your account…" text); failure card unchanged. |
| `src/components/RemoteErrorBoundary.tsx` | `RemoteLoading` renders a skeleton card/split instead of "Loading mfe-…". |
| `src/components/Skeletons.tsx` | **New.** `LoadingRegion`, `KpiSkeleton`, `RowSkeletons`, `SplitSkeleton`. |
| `src/components/AccountSheet.tsx` | Header block + property rows use `--hd-surface`/`--hd-surface-2`/`--hd-hairline`; flat accent avatar (dark label); no glass. |
| `src/components/PropertyPicker.tsx` | Rows flat `--hd-surface`, active `--hd-surface-2` + accent hairline. |
| `src/screens/HomeScreen.tsx` | INR / `en-IN`; `whenLabel` uses the property timezone (fallback `Asia/Kolkata`); skeleton hero + split while the summary loads. |
| `src/screens/GroupDashboardScreen.tsx` | `Coins / ₹1`, `Boost coins / ₹1`; KPI + row skeletons. |
| `src/screens/PropertyDashboardScreen.tsx` | KPI/split/activity skeletons; hairlines. |
| `src/screens/PropertiesPanel.tsx` | Defaults `Asia/Kolkata` / `INR`; `Palm Cove Goa` placeholders; `Coins / ₹1`; row skeletons. |
| `src/screens/TeamPanel.tsx` | Roster skeletons. |
| `src/screens/EventsPanel.tsx` | Venue/attendee skeletons; default ticket price 2500 (INR). |
| `src/screens/LogsPanel.tsx` | Audit-trail skeletons. |
| `src/shell/Shell.tsx` | Rail active item flat accent + `#0B0B0D` label (no gradient/glow); `title` prop no longer passed to `AppBar`. |
| `src/shell/theme.ts` | Flat app bar, flat rail, dock-only 18 px blur, new brand/property/avatar/live CSS; `inputStyle`/`cardStyle` on field/surface tokens. |
| `index.html` | `--hd-*` mirrors and shadcn vars replaced with the U1 flat tokens; `theme-color` `#08080A` / `#FAF8F5`; body gradients + `background-attachment: fixed` removed (ambient owns them). |

## Top bar

```
[BrandMark 28] [wordmark] [dot + LIVE]        [building  name…  chevron] [theme*] [avatar 40]
```

- `.hd-appbar` is `position: sticky` on desktop, a static grid row ≤899; background
  `var(--hd-page)`, hairline bottom. No backdrop-filter.
- Wordmark (`HEIMDALL`, 15 px) is hidden below 380 px (`@media (max-width: 379.98px)`); the mark
  carries the brand there.
- Live state uses `LiveConnectionDot`; the word is `display:none` until 900 px, so a phone shows
  only the 7 px dot.
- Property trigger: `height:40px`, building icon 14 + ellipsised name + chevron 13; `max-width`
  160 px (150 px ≤420, 118 px <380, 240 px ≥900), `min-width:0` + `flex:0 1 auto` so it shrinks
  instead of widening the grid column. Coins, occupancy, status and the offer badge live only in
  `PropertyPicker`.
- Avatar: 40 px circle, `--hd-surface-2`, accent initial, `aria-label="Account: <name>, <role>"`.
- Verified: the implicit mobile grid column no longer grows with a long property name
  (`Godavari Grand Hyderabad`, `Himalayan Crest Manali` were 410 px in the grid before the flex
  fix); no horizontal overflow at 360/390.

## Quick access

```tsx
const QUICK_ACCESS_GROUPS = DEMO_GROUPS.map((group) => ({
  label: group,
  items: demoAccounts.filter((a) => a.group === group).map((a) => ({
    value: a.email,
    label: a.label,
    description: `${a.detail} · ${a.email}`,
  })),
}));

<DropdownMenu id="quick-access" value="" groups={QUICK_ACCESS_GROUPS}
  placeholder="Select an account" onValueChange={(email) => useDemoAccount(email)} />
```

- Nine accounts from `demoAccounts` (U4 names/properties), grouped Guests / Staff / Property
  admins / Group.
- Panel is the U1 portal listbox: `aria-haspopup="listbox"`, groups + captions, selected check,
  Up/Down/Home/End/Enter/Escape/Tab, click-outside, `max-height:min(320px,55dvh)` internal
  scroll. Selecting signs in immediately (same behaviour as the native select).
- Sign-in remains one centred card on phones; brand row (mark + wordmark) kept.

## Skeletons

`Skeletons.tsx` wraps decorative `Skeleton*` nodes in `role="status" aria-busy="true"` so the
label is announced once.

| Screen | Placeholder |
| --- | --- |
| `BootScreen` | mark + wordmark + 3 bars |
| `RemoteLoading` (wallet/book/limits chunk) | title card + split cards |
| `HomeScreen` | hero card + `hd-home-pair` cards |
| `GroupDashboardScreen` | `KpiSkeleton` + 3 rows |
| `PropertyDashboardScreen` | 5 KPIs + split + activity rows |
| `PropertiesPanel` | 4 rows |
| `TeamPanel` | 4 roster rows |
| `EventsPanel` | 4 venue rows / 3 attendee rows |
| `LogsPanel` | 5 audit rows |

No bare "Loading…" remains on a primary view. Error cards, empty rows and retry buttons are
unchanged.

## INR / India leftovers

- `HomeScreen`: `Intl.NumberFormat("en-IN")`, currency `INR`; points `12,400`; limits `₹315`;
  `whenLabel` uses `property.timezone ?? "Asia/Kolkata"`.
- `GroupDashboardScreen`: `Coins / ₹1`, `Boost coins / ₹1` (form + row action).
- `PropertiesPanel`: labels + helper `₹1`; new-property defaults `Asia/Kolkata` / `INR`.
- No `$`/`USD`/`en-US` remains in `apps/web-shell/src` (grep clean).

## Flat surfaces

- App bar, rail, cards: opaque `--hd-page` / `--hd-surface` / `--hd-surface-2`.
- Only blur left in the shell: the dock (`blur(18px) saturate(150%)`, was 40/36 px).
- Removed: app bar 36 px blur, rail 36 px blur, dock 40 px blur, card `backdrop-filter`,
  `--hd-glass` backgrounds in AccountSheet/PropertyPicker/theme.ts, local `filter: blur()` on the
  login glow, gradient avatar and gradient active nav item (white-on-orange).
- `index.html` no longer paints grey gradients or `background-attachment: fixed`; the ambient
  layer is the only background.

## Gates

```text
$ pnpm --filter @resort/web-shell typecheck
$ tsc -p tsconfig.json --noEmit
(exit 0)

$ pnpm --filter @resort/web-shell lint
$ eslint src
(exit 0)

$ pnpm --filter @resort/web-shell test
 Test Files  1 passed (1)
      Tests  4 passed (4)
(exit 0)

$ node scripts/verify-mobile.mjs                     # 390x844
60 ✔ / 0 ✘ — MOBILE VIEWPORT CHECKS PASSED (exit 0)

$ E2E_WIDTH=360 E2E_HEIGHT=800 E2E_CDP_PORT=9225 node scripts/verify-mobile.mjs
60 ✔ / 0 ✘ — MOBILE VIEWPORT CHECKS PASSED (exit 0)
```

Sign-in and sign-up fit 844 px and 800 px without scrolling; both modals are centred; every
role's tabs match; every screen has no horizontal overflow or control overlap.

## Test-harness touch (cross-lane, flagged)

`scripts/verify-mobile.mjs` drove a native `<select>` via `HTMLSelectElement.value`. With the
custom listbox that selector cannot work, so `selectDemo()` now opens `#quick-access` and clicks
the option whose description ends in the requested email (exact tail match — `padmin@…` must not
satisfy `admin@…`). Also hardened while there:

- retry the trigger tap up to 4× with a 1.5 s probe (first tap after a reload can be lost);
- `reloadAndWait` sets `window.__verifyReload` so it cannot read `readyState` from the old
  document;
- `evalJs` has a 10 s bound (a dropped CDP response used to hang the run); `waitFor` tolerates a
  transient context reset;
- `logoutAndReload` retries the cookie clear + reload up to 3×;
- profile cleanup uses `maxRetries` (ENOTEMPTY flake).

No app behaviour is asserted differently; same 60 checks.

## Notes / remaining

- The stack was stopped by another session mid-run; restarted with
  `NO_RESET=1 bash scripts/stack.sh up` and left running for the next lane.
- Long property names ellipsise in the bar by design (full name, rate, occupancy, status, offer
  are in the picker and the account sheet).
- Admin screens taller than the phone scroll inside `.hd-shell-main`; the dock is a layout row,
  so nothing is ever covered. Home and the guest primary views still fit above the fold.
- Desktop keeps the rail wordmark and the app bar wordmark (both HEIMDALL); no overlap at 1440.
- No new dependency. No `any`. No commit.

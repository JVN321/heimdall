# L-MOBILE-QA — mobile/browser verification

Date: 2026-12-13 01:37 IST
Lane: read-only verification. No source, docs or commits touched by this lane.
Stack: `web-shell` :3000, `bff-web` :4001, remotes :3001–3003 all HTTP 200.
Browser: Google Chrome 159.0.8154.58, `--headless=new`, DPR 2.
Harness: repo CDP scripts plus independent probes in `/tmp/opencode` (not in the repo).

## Verdict

- `verify:mobile`: **26/26 PASS** (the script asserts 26 checks, not 28 as `AGENTS.md` and the manager log state — see F4).
- Independent 390×844 / 1440×900 audit: **86/88 PASS**. The two failures are:
  1. the `Adjust limit` sheet is **not viewport-centred** and its scrim does not cover the app bar / tab bar (real bug, F1);
  2. the 390 login **form card** is 44px below viewport centre; the whole login block is exactly centred (interpretation, F2).
- `smoke:ui`: **37/37 PASS** after moving CDP off port 9222 (occupied by `adb`).
- 9/9 demo accounts land on the correct role nav, with 0 uncaught exceptions and 0 `console.error`/`log.error` events.
- No horizontal overflow on any role at 390; no horizontal overflow on guest/group at 1440.
- Demo data was reset + re-seeded after the tests and verified clean (guest 12,400 pts, GOLD, unlocked, $185/$500 spent).

## Commands run

| Command | Result |
| --- | --- |
| `node scripts/verify-mobile.mjs` | exit 0, 26/26 PASS |
| `node /tmp/opencode/mobile-audit.mjs` | exit 1, 86/88 (2 fails below); JSON `/tmp/opencode/mobile-audit-results.json` |
| `node /tmp/opencode/probe-limits-dialog.mjs` | ancestor-chain probe; JSON `/tmp/opencode/limits-dialog-probe.json` |
| `node /tmp/opencode/probe-sheets.mjs` | account / ledger / limits sheet probes; JSON `/tmp/opencode/sheets-probe.json` |
| `node /tmp/opencode/probe-login-book.mjs` | 390 login rects + book detail sheet + 1440 limits sheet |
| `node /tmp/opencode/probe-login-1440.mjs` | 1440 login card rects |
| `node /tmp/opencode/probe-account-expanded.mjs` | expanded account/profile modal |
| `pnpm smoke:ui` | **FAIL (environment)**: `Chrome did not expose a page target` — port 9222 is held by `adb` (pid 23648) |
| `E2E_CDP_PORT=9225 pnpm smoke:ui` | **37 passed, 0 failed**, exit 0 |
| `pnpm db:reset && pnpm db:seed` | reset OK; seeded 3 properties, 9 accounts, 7 venues, 3 perks, 7 ledger rows, 6 reservations |
| post-seed GraphQL sanity | `wallet {points:12400, tier:GOLD}`, `limits {locked:false, dailyCapCents:50000, spentTodayCents:18500}` |

## 1. `node scripts/verify-mobile.mjs` — every line

All checks PASS, exit 0.

| # | Check | Result | Measurement |
| --- | --- | --- | --- |
| 1 | sign-in vertically centred | PASS | 0.0px off centre |
| 2 | sign-in fits without scrolling | PASS | 844px / 844px |
| 3 | sign-in has no horizontal overflow | PASS | 390px / 390px |
| 4 | sign-up fits without scrolling | PASS | 844px / 844px |
| 5 | role nav for `guest@demo.resort` | PASS | Home · Wallet · Book · Limits |
| 6 | no horizontal overflow for `guest@demo.resort` | PASS | |
| 7 | guest home fits without scrolling | PASS | 844px / 844px |
| 8 | account modal is centred | PASS | 0.0px off centre |
| 9 | account modal is not bottom-docked | PASS | 97.3px below panel |
| 10 | account modal fits the phone width | PASS | 366.0px in 390px |
| 11 | role nav for `vip@demo.resort` | PASS | Home · Wallet · Book · Limits |
| 12 | no horizontal overflow for `vip@demo.resort` | PASS | |
| 13 | role nav for `staff@demo.resort` | PASS | Desk · Events |
| 14 | no horizontal overflow for `staff@demo.resort` | PASS | |
| 15 | role nav for `staff.riverbend@demo.resort` | PASS | Desk · Events |
| 16 | no horizontal overflow for `staff.riverbend@demo.resort` | PASS | |
| 17 | role nav for `staff.summit@demo.resort` | PASS | Desk · Events |
| 18 | no horizontal overflow for `staff.summit@demo.resort` | PASS | |
| 19 | role nav for `padmin@demo.resort` | PASS | Dashboard · Team · Events · Logs |
| 20 | no horizontal overflow for `padmin@demo.resort` | PASS | |
| 21 | role nav for `padmin.riverbend@demo.resort` | PASS | Dashboard · Team · Events · Logs |
| 22 | no horizontal overflow for `padmin.riverbend@demo.resort` | PASS | |
| 23 | role nav for `padmin.summit@demo.resort` | PASS | Dashboard · Team · Events · Logs |
| 24 | no horizontal overflow for `padmin.summit@demo.resort` | PASS | |
| 25 | role nav for `admin@demo.resort` | PASS | Overview · Properties · Team · Logs |
| 26 | no horizontal overflow for `admin@demo.resort` | PASS | |

## 2. Independent 390×844 / 1440×900 audit

### 2.1 Login centring and fit

| Viewport | Measure | Result |
| --- | --- | --- |
| 390 | block `.hd-login-wrap > div` 366×542 at y 151–693; centre gap X/Y | **PASS** 0.0px / 0.0px |
| 390 | form card `.hd-ui-card` 366×454 at y 239–693; centre gap Y | **FAIL (interpretation)** 44.0px below centre |
| 390 | card left/right margins | PASS 12.0px / 12.0px |
| 390 | document scrollHeight / innerHeight | PASS 844 / 844 (no scroll) |
| 390 | scrollWidth / innerWidth | PASS 390 / 390 |
| 390 | sign-up scrollHeight / innerHeight | PASS 844 / 844 |
| 1440 | block 980×486 at x 230–1210, y 207–693; centre gap X/Y | PASS 0.0px / 0.0px |
| 1440 | form card 482×486 at y 207–693; centre gap Y | PASS 0.0px |
| 1440 | scrollHeight / innerHeight | PASS 900 / 900 |
| 1440 | scrollWidth / innerWidth | PASS 1440 / 1440 |

At 390 the compact poster (366×80 at y 151–231) sits directly above the form card, so the **composition** is exactly centred (equal 151px top/bottom margins) while the form card itself is 44px below centre. If the acceptance criterion is "the form card's own centre is the viewport centre", this misses by 44px; if it is "the login block is vertically centred", it passes.

At 1440 the grid is two columns of 482px (`grid-template-columns: 482px 482px`). The form card is exactly vertically centred; horizontally the block is centred (230–1210 within 1440) and the card occupies the right column at x 728–1210, which is the intended two-column layout. Visual imbalance: poster card is 350.8px tall, form card 486px tall, so the poster's bottom is **135.1px above** the form card's bottom (F3).

### 2.2 Quick-access dropdown

- Element: `select#quick-access`, `aria-label="Sign in as a demo account"`, visible + enabled, **296×42px** at y 355.6–397.6 (inside the 390×844 viewport).
- 4 `<optgroup>`s / 9 `<option>`s, exact order:
  - **Guests**: Ava Chen (`guest@demo.resort`), Marcus Vale (`vip@demo.resort`)
  - **Staff**: Marina Front Desk (`staff@demo.resort`), Riverbend Front Desk (`staff.riverbend@demo.resort`), Summit Front Desk (`staff.summit@demo.resort`)
  - **Property admins**: Marina Property Admin (`padmin@demo.resort`), Riverbend Property Admin (`padmin.riverbend@demo.resort`), Summit Property Admin (`padmin.summit@demo.resort`)
  - **Group**: Group Admin (`admin@demo.resort`)
- `select.focus()` + `showPicker()` succeeded; `document.activeElement === select` true. The native popup is browser chrome, not page content, so it is not present in a page screenshot; the option list was verified from the DOM and by signing in through each option.

### 2.3 Role landing matrix (390×844)

| Account | Expected nav | Actual nav | Landing | Result |
| --- | --- | --- | --- | --- |
| `guest@demo.resort` | Home · Wallet · Book · Limits | Home · Wallet · Book · Limits | Home ("Good morning, Ava.") | PASS |
| `vip@demo.resort` | Home · Wallet · Book · Limits | Home · Wallet · Book · Limits | Home ("Good morning, Marcus.") | PASS |
| `staff@demo.resort` | Desk · Events | Desk · Events | Desk | PASS |
| `staff.riverbend@demo.resort` | Desk · Events | Desk · Events | Desk | PASS |
| `staff.summit@demo.resort` | Desk · Events | Desk · Events | Desk | PASS |
| `padmin@demo.resort` | Dashboard · Team · Events · Logs | Dashboard · Team · Events · Logs | Dashboard ("Marina Bay Resort") | PASS |
| `padmin.riverbend@demo.resort` | Dashboard · Team · Events · Logs | Dashboard · Team · Events · Logs | Dashboard ("Riverbend Casino") | PASS |
| `padmin.summit@demo.resort` | Dashboard · Team · Events · Logs | Dashboard · Team · Events · Logs | Dashboard ("Summit Peaks Lodge") | PASS |
| `admin@demo.resort` | Overview · Properties · Team · Logs | Overview · Properties · Team · Logs | Overview ("Portfolio") | PASS |

All 9 logins: no horizontal overflow (`scrollWidth === innerWidth === 390`) and no console errors. `aria-current="page"` was on the expected landing tab every time.

### 2.4 Overflow and vertical scroll at 390

| Screen | scrollWidth / innerWidth | Document scrollHeight / innerHeight | Extra vertical scroll | Primary KPI |
| --- | --- | --- | --- | --- |
| Guest home | 390 / 390 | 844 / 844 | 0px | Points balance card y 123.3–279.1, fully visible |
| Staff desk | 390 / 390 | 1008 / 844 | +164px | "Scan a pass" y 272.5–297.8, fully visible |
| Property dashboard | 390 / 390 | 1411 / 844 | +567px | Gross revenue card y 143.0–256.4, fully visible |
| Group overview | 390 / 390 | 1065 / 844 | +221px | Group revenue card y 187.0–313.4, fully visible |

The `.hd-shell-main` element is not an internal scroll container on mobile (`scrollHeight === clientHeight`); the document scrolls. Staff desk, property dashboard and group overview scroll below the fold as lists/details — expected; all primary KPIs are above the 844px fold. At 1440, guest home `scrollWidth 1430 / 1440` and group overview `1440 / 1440`, i.e. no horizontal overflow.

### 2.5 Dialog matrix

| Dialog | Viewport | Panel rect | Centre gap X / Y | Scrim | Bottom gap | Result |
| --- | --- | --- | --- | --- | --- | --- |
| Account | 390 | 366×649.4 at y 97.3–746.7 | 0.0 / 0.0 | 390×844, full viewport | 97.3px | PASS |
| Account + Profile expanded | 390 | 366×808 at y 18–826 | 0.0 / 0.0 | full viewport | 18px | PASS (internal scroll 966/806; Close visible) |
| Property picker | 390 | 366×365.2 at y 239.4–604.6 | 0.0 / 0.0 | full viewport | 239.4px | PASS (3 rows) |
| Account | 1440 | 460×657.4 at y 121.3–778.7 | 0.0 / 0.0 | full viewport | 121.3px | PASS |
| Property picker | 1440 | 460×365.2 at y 267.4–632.6 | 0.0 / 0.0 | full viewport | 267.4px | PASS |
| Book detail ("Neon Tide Live") | 390 | 366×523 at y 160.5–683.5 | 0.0 / 0.0 | full viewport | 160.5px | PASS |
| Ledger | 390 | 366×253.7 at y 295.1–548.9 | 0.0 / 0.0 | full viewport | 295.1px | PASS |
| **Adjust limit** | 390 | 340×421.8 at y 253.8–675.6 | 0.0 / **42.7** | **364×776.2 at x 13–377, y 76.6–852.8** | 168.4px | **FAIL (F1)** |
| **Adjust limit** | 1440 | 460×355.7 at x 612–1072, y 309.9–665.5 | **122.0** / **37.7** | **1110×766.2 at x 287–1397, y 104.6–870.8** | 234.5px | **FAIL (F1)** |

### 2.6 Console

- 0 `Runtime.exceptionThrown` events across the whole run (login, sign-up, all 9 lands, all dialogs).
- 0 `Runtime.consoleAPICalled` type `error` and 0 `Log.entryAdded` level `error` events.
- `smoke:ui` independently printed "no uncaught page exceptions".

## 3. `pnpm smoke:ui`

| Run | Result |
| --- | --- |
| `pnpm smoke:ui` (default port 9222) | 0 passed, 1 failed: `Chrome did not expose a page target for http://localhost:3000`. Port 9222 is already bound by `adb` (pid 23648) on this machine. Environment conflict, not an app failure. |
| `E2E_CDP_PORT=9225 pnpm smoke:ui` | **37 passed, 0 failed** (login cookie, wallet 12,400/GOLD/3x boost, venues, group-wide limits, top-up, server lock, SSE Live, PWA, offline passes, sign-out, sign-up, property admin dashboard/team/logs, staff desk/events scoping, group overview, low-revenue flag, no uncaught exceptions). |

`smoke:ui` mutates data (top-up, lock, sign-up). The database was reset and re-seeded **after** the run; the post-seed sanity query returned the clean demo state.

## 4. Findings and risks

### F1 — `Adjust limit` sheet is trapped inside its frosted card (real, medium)

Exact evidence at 390×844 while the sheet is open:

- Panel `[role="dialog"]`: 340×421.8 at y 253.8–675.6 → **42.7px below viewport centre**.
- Wrapper `.hd-ui-dialog` and `.hd-ui-dialog-scrim`: **364×776.2 at x 13–377, y 76.6–852.8** instead of `0,0,390,844`.
- `document.elementFromPoint(195, 33.8)` returns the app-bar property pill (`span.hd-tabular`, "3 coins / $1 32% 3× Boost"), not the scrim.
- `document.elementFromPoint(195, 811)` returns `button.hd-tab` "Book", not the scrim. The tab bar and app bar remain tappable while the modal is open.
- At 1440×900: panel 460×355.7 at x 612–1072 → **122px right** and 37.7px below viewport centre; scrim is only 1110×766.2 at x 287–1397, y 104.6–870.8. The left rail and app bar stay visually bright and clickable.

Root cause (measured ancestor chain, `/tmp/opencode/limits-dialog-probe.json`):

- `apps/mfe-limits/src/Widget.tsx` renders `<Sheet>` inside `<Frame>`, i.e. inside a `.hd-ui-card hd-ui-card-tone-plain` (`position: relative; backdrop-filter: blur(38px) saturate(1.45)`), which itself sits inside `section.resort-limits-shell`.
- Per CSS Filter Effects, a non-`none` `backdrop-filter` makes that element the containing block for `position: fixed` descendants. `Sheet` is deliberately rendered inline (not portalled, `packages/ui/src/Sheet.tsx` comment), so `.hd-ui-dialog { position: fixed; inset: 0 }` fills the card's padding box, not the viewport.
- Account sheet, property picker, ledger sheet and book-detail sheet are rendered outside `.hd-ui-card` and are all perfectly centred with full-viewport scrims — the defect is specific to Sheets nested in a glass Card (currently `mfe-limits`; any future inline Sheet inside `.hd-ui-card` will inherit it).
- Possible fixes (not applied, lane is read-only): render the limits Sheet as a sibling of the card/section (outside `Frame`), or portal `Sheet` to `document.body`, or remove `backdrop-filter` from the ancestor chain. A portal conflicts with the stated MF2/Capacitor rationale in `Sheet.tsx`, so the smallest fix is moving the Sheet out of the `Frame` card in `mfe-limits`.
- Screenshots: `/tmp/opencode/shots/08-limits-sheet-390.png`, `/tmp/opencode/shots/17-probe-limits-390.png`, `/tmp/opencode/shots/19-probe-limits-sheet-1440.png`.

### F2 — 390 login form card is 44px below centre (interpretation)

The `.hd-login-wrap` block is exactly centred (151px top, 151px bottom, centre gap 0.0px) and the screen does not scroll. The visible form card (366×454, y 239–693) has its own centre at y 466 vs viewport centre 422 because the 80px compact poster (y 151–231) is part of the same column. `verify-mobile` measures the block, so it passes. If the requirement is literally "the login card itself must be vertically centred", this is a 44px miss; no overlap or clipping results.

### F3 — 1440 login poster card is shorter than the form card (visual polish)

- `.hd-login-grid` is 980×486 at x 230–1210, y 207–693; columns 482px + 482px.
- Poster card: 482×350.8 at y 207–557.9.
- Form card: 482×486 at y 207–693.
- The poster's bottom edge is 135.1px above the form card's bottom, leaving an uneven two-card silhouette. The wrappers stretch (grid `align-items: stretch`) but the poster `Card` itself does not. Screenshot `/tmp/opencode/shots/09-login-1440.png`.

### F4 — `verify:mobile` check count drift (docs)

`AGENTS.md` (updated during this lane) and `.swarm/logs/2026-12-13-run.md` say `verify:mobile` runs 28 checks. The current `scripts/verify-mobile.mjs` and its output contain **26** checks (3 sign-in + 1 sign-up + 9 nav + 9 overflow + 1 guest-home fit + 3 modal). All 26 pass; the advertised number should be corrected or two checks added.

### F5 — `pnpm smoke:ui` default CDP port collides with `adb`

Port 9222 is bound by `adb` (pid 23648) on this host, so a bare `pnpm smoke:ui` fails before the app is exercised. `E2E_CDP_PORT=9225 pnpm smoke:ui` works. This is environmental; a note in `RUNBOOK.md` or a higher default port would prevent a false red gate.

### F6 — data mutation by `smoke:ui`

`smoke:ui` performs a wallet top-up, triggers the server lock and signs up a new account. Re-seed after running it. This lane ran `pnpm db:reset && pnpm db:seed` afterwards and confirmed `guest@demo.resort` = 12,400 pts / GOLD / unlocked / $185 of $500 spent.

## 5. Screenshots (temp, not committed)

All under `/tmp/opencode/shots/`:

- `01-login-390.png` — 390 login (block centred, poster + form card)
- `02-signup-390.png`
- `03-quick-access-390.png` — focused select
- `04-guest-home-390.png`
- `04-staff-desk-390.png`
- `04-padmin-dashboard-390.png`
- `04-group-overview-390.png`
- `05-account-modal-390.png`
- `06-account-profile-390.png` — expanded profile/security
- `07-property-picker-390.png`
- `08-limits-sheet-390.png` — **F1: scrim bounded to card, app bar/tab bar bright**
- `09-login-1440.png` — **F3: unequal poster/form card heights**
- `10-guest-home-1440.png`
- `11-account-modal-1440.png`
- `12-property-picker-1440.png`
- `13-group-overview-1440.png`
- `14-probe-account-390.png` — account sheet with full scrim
- `16-probe-ledger-390.png` — ledger sheet with full scrim
- `17-probe-limits-390.png` — limits sheet, card-bounded scrim
- `18-probe-book-sheet-390.png` — book detail, perfectly centred
- `19-probe-limits-sheet-1440.png` — **F1 at desktop: scrim leaves rail/app bar uncovered**

Raw data: `/tmp/opencode/mobile-audit-results.json`, `/tmp/opencode/limits-dialog-probe.json`, `/tmp/opencode/sheets-probe.json`.

## 6. Repo state

- No source, docs, migrations or contracts were edited; nothing was committed.
- Only this file was added under `.swarm/logs/`.
- Probe scripts and screenshots live in `/tmp/opencode`, outside the repo.
- Existing uncommitted changes from the wider mobile/theme lane were left untouched.

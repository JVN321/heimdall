# Heimdall — Full UI Test & Recording Checklist (v3)

**Purpose:** one pass through every user-visible feature, in the order a demo should run.
Use it twice: first as a QA checklist (tick every box), then as the recording shot list
(read the narration cue while performing the step).

**Updated:** 2026-12-12 (IST) · **App:** Heimdall · **Stack:** `pnpm stack:up`
**Supersedes:** v2. The F7/F8 wave added team editing + password reset, profile and self
password change, venue edit/delete, real stored-value top-ups, wired biometric step-up, an
expired-pass preview, and a shell-served native bridge (the live APK now has the native camera).

---

## 0. What changed, and what is still not in the build

### 0.1 New or updated since v1 — test these

| Feature | Where | Proof command |
| --- | --- | --- |
| Public guest sign-up + auto-login | Login → **Create an account** | `pnpm smoke:features` |
| Team management: list, create, suspend/activate | Wallet → **Manage** → **Team** | `pnpm smoke:features` |
| Property-admin demo login | `padmin@demo.resort` | UI + `pnpm smoke:features` |
| Venue creation | **Manage** → **Venues** | `pnpm smoke:features` |
| Real model-2 QR + signed `hd1:` one-time pass | Book → confirmation / **Passes** | `pnpm test:pass`, `pnpm smoke:pass` |
| Camera scan: live / still capture / manual id | Staff **Desk** | `pnpm smoke:pass` + device |
| Native bridge (`scanQr`, `authenticate`, `getApiBase`, resume) | Served by the shell + injected into `www` | `curl /native-bridge.js`; APK Desk scan + Limits prompt |
| Home summary, 4-tab shell, desktop rail, theme switcher | After login | `pnpm smoke:ui` |
| Biometric step-up gates limit saves + perk redemption | Limits save / Perk redeem (APK) | real OS prompt; cancel blocks the write |
| Resume refresh (tab visible / native resume) | Anywhere | manual |
| Server override (`Use this server` + probe) | Account sheet, APK only | device |
| Redesigned Wallet, Book, Limits | Tabs | `pnpm smoke:ui` |
| Venue edit/delete, team edit/reset password | Manage → Venues / Team | `pnpm smoke:admin` |
| Profile edit + self-service password change | Account → Profile & security | `pnpm smoke:admin` |
| Real stored-value top-up with the limit guard | Limits → Wallet top-up | `pnpm smoke:features` |
| Expired-pass preview (genuinely expired signed token) | Book → Passes → Preview expired | UI; scan/API rejects it |

### 0.2 Still not built — do not claim these on camera

| Claim | Reality |
| --- | --- |
| Create a `GUEST` or `GROUP_ADMIN` through Team | ⛔ By design: the form/API allows `STAFF` and `PROPERTY_ADMIN` only. |
| Email-based “forgot password” (no current password) | ⛔ Self-service change requires the current password; an admin can reset a team member's password. No mail delivery. |
| Delete a team member | ⛔ Suspend/activate only (accounts are never hard-deleted). |
| Admin earn-rate / boost-band editor | ⛔ Occupancy override is live; rules are read-only. |
| Biometric step-up on desktop | 🟡 It only appears when the browser exposes a platform authenticator (Touch ID/Windows Hello). On Linux desktop Chrome it usually reports `unsupported`; limit saves then proceed without a prompt and perks redeem without one, by design. The real prompt is verified on the Android APK. |
| Team role changes | 🟡 Only a **GROUP_ADMIN** can change a member's role. A **PROPERTY_ADMIN** can edit name and reset password for staff/property admins at its own property, but the role is fixed. |
| Top-up cash balance on the Wallet screen | 🟡 After a successful top-up the **Wallet top-up** panel shows the new cash balance, but the Wallet hero still shows loyalty points only; navigating away remounts the panel and hides the cash figure (the DB keeps it). |
| Push notifications, real card payments, multi-currency | ⛔ Not built. |
| Edit the account email | ⛔ Profile edits the display name only; the email is immutable in the UI. |
| Live push of venue changes | 🟡 `show.created/updated/deleted` route to `domain.show.v1`, but no worker subscribes to it. Other clients see venue changes on their next query/refetch, not as an SSE toast. |
| Edit self via Team | ⛔ The Team row hides Edit/Suspend for yourself; use **Profile & security** for your own name/password. |

---

## 1. Pre-flight (once per test run)

- [ ] **1.1** Start everything:
  ```bash
  pnpm stack:up
  ```
  Expected: containers healthy; DB reset + seeded; Debezium registered; processes on
  3000/3001/3002/3003/4001/4002/4010.
- [ ] **1.2** `pnpm stack:status` — every app running, no port conflicts.
- [ ] **1.3** For a pristine run (tests mutate bookings, limits, perks, team, venues):
  ```bash
  pnpm db:reset && pnpm db:seed
  ```
- [ ] **1.4** Confirm the new features end-to-end before touching the UI:
  ```bash
  pnpm smoke:features     # signup → top-up/guard → team → venue → book → check-in
  pnpm test:pass          # QR + HMAC unit proof
  pnpm smoke:pass         # booking → scan token → replay/tamper/expired/scope
  pnpm smoke:ui           # 27 headless checks incl. signup, top-up, lock, Manage console
  pnpm smoke:admin        # 9 checks: venue create/edit/delete, member create/edit, profile + password
  ```
  **Reset before `smoke:ui`**: it asserts the seeded guest balance of **12,400** and will fail
  after any check-in has credited the guest. That assertion is seed-dependent, not a product bug.
  **Reset before `smoke:admin` too**: it edits/deletes the first upcoming venue; if a previous
  smoke booked that venue, delete correctly refuses and the test reports "row still present".
  `smoke:admin` also renames the property admin and leaves one staff member, so reset afterwards
  before recording.
- [ ] **1.5** Open **http://localhost:3000** in a clean profile. Keep a second **incognito**
  window free for cross-role/live tests (cookies are per profile).
- [ ] **1.6** Recording setup: DevTools network cache off, zoom 110%, notifications off.
- [ ] **1.7** Note the theme: **Noir is the default**; Ivory is supported and persisted under
  `heimdall.theme`. Both share one token layer; do a quick pass on the main screens before
  claiming full parity.

### Demo logins (password `demo1234`)

| Label | Email | Role | First-load expectation |
| --- | --- | --- | --- |
| Guest | `guest@demo.resort` | GUEST | Ava Chen · **12,400 pts** · **GOLD** · 62,000/75,000 tier credits (74%) |
| Staff | `staff@demo.resort` | STAFF | Marina Front Desk · **2 tabs: Home + Desk** · property pinned |
| Property | `padmin@demo.resort` | PROPERTY_ADMIN | Marina Property Admin · pinned Marina · **Manage** available |
| Group | `admin@demo.resort` | GROUP_ADMIN | Group Admin · property switcher · Manage available |

### Seed facts the checklist asserts

| Entity | Values |
| --- | --- |
| Properties | Marina Bay **32%** (×3 Rescue) · Riverbend **55%** (×2 Push) · Summit Peaks **78%** (no boost) |
| Guest limits | Cap **$500**, spent **$185** (37%), session **90 min**, **not locked** |
| Group perks | Spa Day Pass **5,000 pts** · $50 Dining Credit **3,000 pts** |
| Marina perk | Neon Tide Premium Pair **8,000 pts** |
| Marina venues | Neon Tide Live (SHOW, $120) · Harbor Table (DINING, $220) · Skyline Pool Cabana (CABANA, $350) |
| Riverbend venues | River Jazz Sessions (SHOW, $85) · Smokehouse Supper Club (DINING, $150) |
| Summit venues | Altitude Lounge (TABLE, $100) · Starlight Deck (CABANA, $180) |
| Marina team | Marina Front Desk (STAFF) · Marina Property Admin (PROPERTY_ADMIN) |

**Expected 1-seat quotes (GOLD, 1× unless noted):** Neon Tide **270** (60 + 30 + 180);
Harbor Table **825** (220 + 55 + 550); Skyline Cabana **787** (175 + 87 + 525);
River Jazz **127** (42 + 21 + 64); Smokehouse **375** (150 + 37 + 188);
Altitude Lounge **75** (50 + 25); Starlight Deck **135** (90 + 45).
Threshold bonus applies only to ROOM/DINING/SPA at $500/$1,000/$2,500 spend — 3 Harbor Table
seats ($660) adds **250**.

---

## 2. A — Entry, sign-up, session and account

### A1. Sign in

- [ ] **A1.1** Load signed out.
  Expected: Noir hero with a gold glow, wordmark **HEIMDALL**, "The watchman for your points.",
  smoked-glass sign-in card, four demo buttons (Guest / Staff / Property / Group) with the shared
  password.
- [ ] **A1.2** Submit empty fields → "Enter your email and password to continue."
- [ ] **A1.3** Wrong password → "Invalid email or password"; no crash.
- [ ] **A1.4** Click **Guest** → lands on **Home** without a visible reload.
- [ ] **A1.5** Reload → still signed in (HttpOnly cookie).
- [ ] **A1.6** Confirm the browser tab title is **Heimdall**, the gold/ivory BrandMark renders in
  both themes, and the favicon/manifest icons load (Application → Manifest).
- [ ] **A1.7** Sign out from the account sheet → login returns; no previous wallet cache leaks
  into the next account.
  > 🎙 "The session is a server cookie; the browser never holds points."

### A2. Sign-up (new member creation)

- [ ] **A2.1** Click **Create an account**.
  Expected: compact poster; fields **Full name**, **Email**, **Password (8+ characters)**,
  **Confirm password**; primary **Create account**; ghost **Back to sign in**.
- [ ] **A2.2** Submit empty → field-level errors for name, email, password, confirm.
- [ ] **A2.3** Invalid email (`not-an-email`) → "Enter a valid email address."
- [ ] **A2.4** Short password (`1234567`) → "Use at least 8 characters."
- [ ] **A2.5** Mismatched confirm → "Passwords do not match."
- [ ] **A2.6** Valid sign-up.
  Expected: "Creating account…", then **auto-login** to Home; role **GUEST**; balance **0 pts**;
  **SILVER**; "Nothing booked yet"; limits **No cap**.
- [ ] **A2.7** Open Wallet as the new member.
  Expected: 0 pts, SILVER, empty activity, perks visible, no Manage button.
- [ ] **A2.8** Sign out, then sign up again with the same email.
  Expected: "An account with this email already exists"; no second account.
- [ ] **A2.9** Sign in as the new member with the chosen password.
  Expected: succeeds and lands on Home (the account is real, not session-only).
  > 🎙 "Sign-up creates the account, an empty wallet and the `account.created` outbox event in
  > one transaction, then sets the session cookie."

### A3. Account sheet, property, theme

- [ ] **A3.1** Open the avatar (top right) or **Account** in the desktop rail.
  Expected: sheet with name, email, role pill, property list, **Appearance**, **Sign out**;
  **Connection** appears only in the APK.
- [ ] **A3.2** As Guest, switch Marina → Riverbend → Summit.
  Expected: sheet closes, app bar chip and all member screens re-scope; wallet and limits do
  **not** change.
- [ ] **A3.3** As Staff or Property admin, open the sheet.
  Expected: property rows disabled + **Pinned to your role**; no switch.
- [ ] **A3.4** Toggle **Appearance** light ↔ dark.
  Expected: whole shell changes immediately; the choice survives reload.
- [ ] **A3.5** Sign out in dark mode, reload.
  Expected: login also renders in dark; no flash of the wrong theme.
- [ ] **A3.6** Expand **Profile & security** in the account sheet.
  Expected: **Display name** + **Save profile**; **Current password**, **New password**,
  **Change password**; no email field.
- [ ] **A3.7** Change the display name (e.g. "Ava C.") and **Save profile**.
  Expected: "Profile saved."; the header avatar/name and Home greeting update without a reload.
  A name shorter than 2 characters leaves **Save profile** disabled.
- [ ] **A3.8** Wrong current password + valid new password → "Current password is incorrect";
  nothing changes.
- [ ] **A3.9** New password shorter than 8 → **Change password** disabled.
- [ ] **A3.10** Change the password successfully → "Password changed."; sign out and back in with
  the new password (then change it back to `demo1234` if you are on a demo account).
- [ ] **A3.11** Confirm this is self-service only: a team member's password is reset by an admin
  through **Manage → Team → Edit member** (D3), never from the account sheet of someone else.
  > 🎙 "Noir is the default: smoked glass and champagne light, not casino neon. Ivory keeps the geometry."

### A4. Navigation and resume

- [ ] **A4.1** Guest tabs: **Home, Wallet, Book, Limits**. Staff tabs: **Home, Desk**.
  Expected: bottom bar on phone width; fixed left rail at desktop width.
- [ ] **A4.2** Navigate each tab; watch the URL hash (`#/wallet`, `#/book`, `#/limits`, `#/desk`).
  Expected: the hash reflects the tab and a deep link to `#/wallet` opens Wallet. The shell
  uses `replaceState`, so browser Back is not a tab history — say "deep-linkable", not
  "back button walks tabs".
- [ ] **A4.3** Reload on a non-Home tab.
  Expected: the same tab restores from the hash.
- [ ] **A4.4** Switch to another browser tab for >2 s, then return.
  Expected: queries refresh (resume invalidation); no stale balance after an external change.
  Native APK: the bridge dispatches `heimdall:resume` for the same effect.

---

## 3. B — Guest member journey

### B1. Home summary

- [ ] **B1.1** Guest Home.
  Expected: role line "Member · Marina Bay Resort", greeting, **Points balance 12,400 pts**,
  **GOLD** pill, tier bar with "13,000 pts to go", **Open wallet**, boost pill
  "×3 rescue · 32%".
- [ ] **B1.2** Cards below.
  Expected: **Next booking** ("Nothing booked yet" before a booking) and **Play limits**
  ("$315.00 left today", 37% bar, **Active**, **Review limits**).
- [ ] **B1.3** After booking a venue, return Home.
  Expected: Next booking shows the title, time, seats, price and **Show pass** (routes to Book).
- [ ] **B1.4** Raise occupancy to 80% as admin (later, D5); return/stay on Guest Home.
  Expected: the ×3 pill disappears and the venue points pills fall to base — live.
- [ ] **B1.5** As a new sign-up, Home shows 0 pts, SILVER, "Nothing booked yet", "No cap".
- [ ] **B1.6** As Staff, Home shows Front desk card ("Scan a pass to check in") and no member
  limits CTA.

### B2. Wallet: hero, tier, perks, ledger

- [ ] **B2.1** Open **Wallet**.
  Expected: heading **Wallet**; **How points work** button; hero card **Points balance**,
  **12,400 pts**, **GOLD**, tier bar, "62,000 of 75,000 tier credits to PLATINUM."
- [ ] **B2.2** Open **How points work**.
  Expected: sheet with **Points**, **Tier credits**, **Demand boost**, **One ledger**
  ("Gaming is never boosted", wallet version).
- [ ] **B2.3** Inspect **Perks**.
  Expected: horizontal scroller, ~3 tiles visible at phone width; Spa Day 5,000, $50 Dining
  3,000, Neon Tide pair 8,000 (Marina only); each tile has name, cost, **Redeem**, or "N short".
- [ ] **B2.4** Inspect **Activity**.
  Expected: last 5 rows preview; two seed rows: Gaming **+10,000**, Room **+2,400** with
  $2,400.00; **View all 2 entries** opens the ledger sheet.
- [ ] **B2.5** Switch to Summit and re-open Wallet.
  Expected: the Marina-only Neon Tide perk is gone; group-wide perks remain.

### B3. Perk redemption and idempotency

- [ ] **B3.1** Redeem **$50 Dining Credit**.
  Expected: "Redeeming…" → success notice ("redeemed · 3,000 pts · balance 9,400 pts");
  wallet, activity and perks refresh; a **−3,000** DEBIT row appears.
- [ ] **B3.2** Try to redeem a perk costing more than the remaining balance.
  Expected: button disabled, "N short"; no request.
- [ ] **B3.3** Double-click Redeem / retry the same perk.
  Expected: one debit; a repeat attempt is rejected as already redeemed.
- [ ] **B3.4** Watch the live toast.
  Expected: "Points redeemed · −3,000 points" (SSE) and the wallet changes without reload.
- [ ] **B3.5** Device check on redemption.
  Expected: on the APK / a device with a platform authenticator, **Redeem** first shows the OS
  prompt ("Confirm your perk redemption"). Cancel → "Device check cancelled — nothing was
  redeemed." and the balance is unchanged. On a browser with no platform authenticator, the
  code reports `unsupported` and proceeds without a fake prompt (honest fallback).
  > 🎙 "A redemption is a ledger row plus an outbox event in one transaction; the key makes a
  > retry a replay, not a second debit."

### B4. Book: filters, quote, seats, confirmation

- [ ] **B4.1** Open **Book**.
  Expected: segmented **Tonight / Bookings / Passes**; filter chips **All / Shows / Dining /
  Cabanas / Tables**; venue cards show kind mark, time, price, seats left and a points pill.
- [ ] **B4.2** Filter each chip.
  Expected: only that kind; empty state offers **Show all venues**.
- [ ] **B4.3** Open Neon Tide Live.
  Expected: bottom sheet with title, kind/time, "$120.00 per seat · 37 left", seat stepper,
  **You will earn** (Base 60, Tier 30, Boost 180, Total **270**), **Total $120.00**,
  **Book seats**.
- [ ] **B4.4** Step seats 1→3.
  Expected: total and every point line scale; quote refetches; button stays one primary action.
- [ ] **B4.5** Switch Riverbend / Summit and re-check.
  Expected: ×2 / ×1; quotes match the seed table in §1.
- [ ] **B4.6** Book 1 seat.
  Expected: "Booking…", then the sheet switches to **Reservation confirmed** with a **real QR**
  (not a decorative matrix), seats/price/short id, ×3 badge, earned breakdown, "Saved to
  Offline passes", **Done**.
- [ ] **B4.7** Double-click **Book seats**.
  Expected: exactly one reservation (button disabled in flight + idempotency key).
- [ ] **B4.8** Book the last Skyline Cabana seats (2 left).
  Expected: card then reads **Sold out**; stepper clamps to available.
- [ ] **B4.9** Book Harbor Table, 3 seats.
  Expected: **Spend threshold 250** appears; total includes it.

### B5. Bookings and cancellation

- [ ] **B5.1** Open **Bookings**.
  Expected: count on the segment; rows with status pill **Held / Confirmed / Checked in /
  Cancelled**, title, seats, amount, "quoted N pts", ×n badge, created time.
- [ ] **B5.2** **Cancel booking** → **Confirm cancel**.
  Expected: "Cancelling…", status **Cancelled** (dimmed), active count drops; the offline pass
  for that reservation disappears.
- [ ] **B5.3** **Keep booking** on another row.
  Expected: confirmation collapses; nothing changes.
- [ ] **B5.4** After staff check-in (C3), return.
  Expected: **Checked in**, "earned N pts", timestamp; no cancel action.

### B6. Passes: real QR, offline, expiry labels

- [ ] **B6.1** Open **Passes**.
  Expected: card with a real QR, title, short id, pill **Valid · <date>**; **N saved** +
  **Synced**; **Remove**.
- [ ] **B6.2** Scan the on-screen QR with a phone camera.
  Expected: the payload starts `hd1:` and decodes — a standard QR, not a matrix.
- [ ] **B6.3** DevTools → Network → Offline.
  Expected: Book shows the offline notice; **Passes** still renders from `localStorage`;
  booking is disabled ("Offline — reconnect to book").
- [ ] **B6.4** Reload while offline.
  Expected: PWA shell + saved pass survive; no white screen.
- [ ] **B6.5** Restore online; remove a pass.
  Expected: pass leaves the list and storage; the Booking stays (removal is device-only).
- [ ] **B6.6** Legacy pass check (optional): inject a stored pass without `passToken`.
  Expected: pill **Unsigned · type the id**; QR falls back to the reservation id.
- [ ] **B6.7** On a newly booked pass, click **Preview expired**.
  Expected: the QR dims and the pill turns **Expired · refresh** with the red line "The door will
  reject this pass. Refresh it in Bookings."; the button becomes **Hide expired** and restores the
  valid pass.
- [ ] **B6.8** Scan the previewed expired QR at the Desk (C4.4).
  Expected: **Pass expired** + `pass_expired`; no credit.
  > 🎙 "The pass is a signed one-time token, bound to reservation, member and property; the
  > server rejects replays, tampering and cross-property use."

### B7. Limits: cap, timer, lock, top-up guard

- [ ] **B7.1** Open **Limits**.
  Expected: eyebrow **Play limits · group-wide**; pill **Within limit**; headline
  "$315.00 of $500.00 left today"; **Daily cap 37% used**, value "$185.00 of $500.00";
  remaining $315; **Session timer** with ~1:30:00.
- [ ] **B7.2** Click **Adjust limit**.
  Expected: bottom sheet with **Your group-wide limits**, Daily cap (USD), Session limit
  (minutes), **Save changes**, **Cancel**.
- [ ] **B7.3** Validation: letters, `-5`, `>1000000` in cap; `45.5`, `2000` in minutes.
  Expected: field errors, `aria-invalid`, Save disabled; no request.
- [ ] **B7.4** Set cap **$750**, session **45**, save.
  Expected: "Saving…" → sheet closes, success notice, headline/bar update, timer restarts 45:00.
- [ ] **B7.5** Open **Judge demo tools → Wallet top-up** (before crossing the cap).
  Expected: **Stored value**, amount prefilled **25**, button **Add $25.00**, status **Allowed**.
- [ ] **B7.6** Add **$25**.
  Expected: "Adding…" → notice "Added $25.00. Cash balance $25.00."; the panel shows **Cash
  balance**; loyalty points and the ledger do **not** change (cash is separate).
- [ ] **B7.7** Amount validation: `0.5`, `0`, blank, `5000.01` → **Add** disabled; `5000` is
  allowed (the server range is **$1–$5,000**).
- [ ] **B7.8** Double-click **Add** / retry.
  Expected: one `wallet_topups` row and one credit; a replay returns the same balance.
- [ ] **B7.9** **Simulate spend $100**.
  Expected: spend $285; bar updates from the mutation response, not a local counter.
- [ ] **B7.10** Spend to ≥80% (e.g. +$100 twice, +$250).
  Expected: pill **Near cap**, yellow bar.
- [ ] **B7.11** Cross the cap.
  Expected: pill **Locked**, red bar, **Top-ups locked** banner with
  `locked=true · spentTodayCents=… · dailyCapCents=…`, headline "Top-ups are locked".
- [ ] **B7.12** Try **Top up wallet** while locked.
  Expected: the amount input and button are disabled, the status line gives the blocked reason,
  and no cash is credited.
- [ ] **B7.13** Raise the cap above the spend and save.
  Expected: the limit updates; the **lock remains**; copy says raising the cap does not clear it.
- [ ] **B7.14** Switch property.
  Expected: limits do not change — one cap for the group.
- [ ] **B7.15** Reload.
  Expected: spend, timer and lock survive (server state); no local recomputation.
- [ ] **B7.16** On an **unlocked** account (reset first, or use the A2 sign-up), clear the daily
  cap and save → **No cap set**, spending still recorded. A locked account will still show
  **Locked**, because `locked` outranks the cap copy.
- [ ] **B7.17** On an **unlocked** account, set the cap to **$0** → **Cap reached** / top-up
  blocked immediately; the server only writes `locked` on the next recorded spend.
- [ ] **B7.18** **How limits work** sheet → **Refresh from server**.
  Expected: explains the server transaction + idempotency; refresh re-reads.
- [ ] **B7.19** Save a changed limit while a platform authenticator is available.
  Expected: device check first; cancel leaves the sheet open with "Device check cancelled — the
  limits were not changed." Unsupported browser: an info line says changes save without a prompt.
  > 🎙 "The server writes `locked` inside the spend transaction, so the numbers and the lock
  > can never drift apart."

### B8. Live updates

- [ ] **B8.1** App bar shows **Live** (green).
- [ ] **B8.2** Trigger an event (book/redeem/cancel) → bottom-right toast with the event label
  and detail; auto-expires ~8 s; lists refresh.
- [ ] **B8.3** Stop workers briefly (optional) → **Offline** live label; app stays usable;
  restart → **Live**.
- [ ] **B8.4** Known: check-in emits **two** toasts (`wallet.credited` +
  `reservation.checked_in`). Say both are real; don't call it a bug.
- [ ] **B8.5** Trigger an admin action (create/edit a member, suspend, profile save, password
  change, top-up). Expected: the matching toast appears — "New member joined", "Team member
  updated", "Team access changed", "Password changed", "Profile updated", "Wallet topped up".
  Venue changes are **not** pushed (no show consumer); they appear on the next catalog refetch.

---

## 4. C — Staff / Desk journey

Sign out and use **Staff** (or the incognito window).

### C1. Role-scoped shell

- [ ] **C1.1** Sign in as `staff@demo.resort`.
  Expected: only **Home** and **Desk** tabs; no Wallet, Book or Limits; property **PINNED**
  Marina Bay; account sheet shows the pin.
- [ ] **C1.2** Home shows the Front desk card and a **Scan a pass to check in** CTA.
- [ ] **C1.3** Desk shows "Desk · Marina Bay Resort", **Scan a pass**, and the helper sentence
  matching the environment ("Opens the device camera" / "Opens the live camera, or capture a
  still" / "Capture a photo of the pass, or type the id below").
- [ ] **C1.4** Confirm no **Manage** control exists (staff is not admin).

### C2. Scan paths (Desktop Chromium)

- [ ] **C2.1** Click **Scan pass**.
  Expected: if `BarcodeDetector` exists, live camera frame; otherwise the still-capture panel
  with **Capture photo** + **Cancel**. On Linux desktop, the still path is normal.
- [ ] **C2.2** Use **Capture photo** and pick a photo/screenshot of the guest's QR.
  Expected: jsQR decodes it, the sheet closes, and check-in runs immediately.
- [ ] **C2.3** Deny camera permission.
  Expected: honest notice + still/manual fallback; no crash.
- [ ] **C2.4** Open **Enter the reservation id by hand** and paste the full reservation id.
  Expected: manual check-in works (no token is sent; the token is optional).
- [ ] **C2.5** Paste a `hd1:` payload into the manual id field.
  Expected: it is treated as an id and fails as "Reservation not found" — the signed path is
  the QR scan, not the text field.

### C3. Valid check-in

- [ ] **C3.1** Scan the QR from B4.
  Expected: verdict **Checked in · +270 pts** with **Credited**, short id, `checked_in`,
  timestamp; **Scan next guest**.
- [ ] **C3.2** Guest side (other window): status **Checked in**, "earned 270 pts", ledger CREDIT
  row, wallet +270, toasts.
- [ ] **C3.3** Replay the same QR.
  Expected: **Already checked in** + **No new credit**; credited 0; no second ledger row.

### C4. Rejections

- [ ] **C4.1** Scan a QR whose payload has a flipped MAC character.
  Expected: **Pass rejected** ("not valid for this reservation"), `pass_invalid`, no credit.
- [ ] **C4.2** Scan a QR for a Riverbend reservation while signed in as Marina staff.
  Expected: forbidden / scope error, no credit.
- [ ] **C4.3** Scan a non-Heimdall QR (a URL without `?pass=`).
  Expected: "That code is not a Heimdall pass"; nothing sent.
- [ ] **C4.4** Scan an expired pass (crafted token), or rely on the automated proof.
  Expected: **Pass expired**, `pass_expired`, no state change.
- [ ] **C4.5** If crafting a tampered/expired QR is inconvenient on camera, run
  `pnpm test:pass` and `pnpm smoke:pass`; both assert the same rejections without needing a
  second phone.

---

## 5. D — Admin journey (property + group)

Sign in as **Property** (`padmin@demo.resort`) and, in the second window, **Group**
(`admin@demo.resort`).

### D1. Admin shells

- [ ] **D1.1** Property admin.
  Expected: member tabs (Home/Wallet/Book/Limits); property **pinned** Marina; **Manage** in
  Wallet; role pill **Property admin**.
- [ ] **D1.2** Group admin.
  Expected: member tabs; property switcher; **Manage**; role pill **Group admin** + ADMIN badge.
- [ ] **D1.3** Guest and Staff cannot see **Manage**.

### D2. Manage → Occupancy

- [ ] **D2.1** Open **Wallet → Manage**.
  Expected: sheet with segmented **Occupancy / Team / Venues**.
- [ ] **D2.2** Marina at 32%: input prefilled 32, **Active band** "Rescue · ×3", ladder copy,
  gaming-never-boosted notice.
- [ ] **D2.3** Boundaries: **34** → ×3; **35** → ×2; **49.9** → ×2; **50** → ×1.5;
  **69.9** → ×1.5; **70** → "70%+ · base rate, no boost".
- [ ] **D2.4** Invalid: **101**, **-1**, blank → Save disabled, no request.
- [ ] **D2.5** Save **80** → success notice; app bar/property chip updates.
- [ ] **D2.6** **Test quote** at 80% → five tiles (Base/Tier/Boost/Threshold/Total), ×1.
- [ ] **D2.7** Save **32**, **Test quote** → ×3 and boost points; totals match a $1,000 ROOM
  quote.
- [ ] **D2.8** Property admin edits only the pinned Marina property; Group admin switches property
  from the **Account** sheet first, then opens **Manage**. The occupancy panel has no property
  picker of its own.

### D3. Manage → Team

- [ ] **D3.1** Open **Team** as Property admin.
  Expected: **Property admin** pill; roster scoped to Marina; rows show name, email, role,
  **Active/Suspended**; **you** marker on self; no Suspend on self.
- [ ] **D3.2** Open **Team** as Group admin.
  Expected: **Property** picker; roster for the chosen property; can add both roles.
- [ ] **D3.3** Add-member validation: blank/short name, bad email, password <8.
  Expected: inline errors; no request.
- [ ] **D3.4** Property admin creates **Staff** at Marina.
  Expected: success "added as Staff"; row appears **Active**; can sign in as that account.
- [ ] **D3.5** Property admin tries to create a **Property admin**.
  Expected: the Role select only offers **Staff**; API would also reject.
- [ ] **D3.6** Group admin creates a **Property admin** at Riverbend.
  Expected: succeeds; row appears for Riverbend (switch picker).
- [ ] **D3.7** Sign in as the new property admin (other window/profile).
  Expected: pinned Riverbend; Manage available; can add Staff only at Riverbend.
- [ ] **D3.8** Confirm the form mirrors server policy: property admin has no property picker and
  only **Staff** in the role list; group admin has the property picker and both roles.
- [ ] **D3.9** Suspend the new staff member.
  Expected: success; row **Suspended**; that account can no longer sign in
  ("Invalid email or password").
- [ ] **D3.9b** As Group admin, suspend and reactivate a **Property admin** at a property.
  Expected: allowed; the property admin's own login is blocked while suspended. A Group admin
  row still has no Suspend control.
- [ ] **D3.10** Activate the suspended staff member from D3.9.
  Expected: row **Active**; sign-in works again.
- [ ] **D3.11** Confirm no control to suspend yourself or a Group admin.
- [ ] **D3.12** Confirm the roster never lists guests.
- [ ] **D3.13** **Edit member** on a staff row (Property admin).
  Expected: inline form with Display name, **New password (optional)**, and a read-only line
  "Role: Staff · unchanged here"; **Save member** / **Cancel**.
- [ ] **D3.14** Rename the member, leave the password blank, save.
  Expected: "… updated."; the new name appears in the roster and on their next sign-in.
- [ ] **D3.15** Reset that member's password (8+ chars) from the same form.
  Expected: save succeeds; the member can sign in with the new password and the old one fails.
- [ ] **D3.16** As **Group admin**, edit a member's **Role** (Staff ↔ Property admin).
  Expected: the select is present and the change is accepted; Property admin does **not** get a
  role select (server rejects role assignment by a property admin).
- [ ] **D3.17** Validation: display name <2 or a reset password <8 blocks **Save member**.
  Confirm your own row (property admin) has no **Edit member**/**Suspend**, and a Group admin is
  never offered for editing (and is not listed in a property-scoped roster).

### D4. Manage → Venues (event creation)

- [ ] **D4.1** Open **Venues**.
  Expected: **N upcoming**; list of title/kind/time/price/seats left; **Add a venue** form
  with Title, Kind (Show/Dining/Cabana/Table), Starts at, Capacity, Price (USD).
- [ ] **D4.2** Validation: empty/short title, past date/time, capacity `0`/`1.5`,
  price blank/negative.
  Expected: field errors; no request.
- [ ] **D4.3** Create "Sunset Jazz Night", Show, future time, capacity 60, price $25.
  Expected: "Adding…" → success notice; form clears; venue appears in the upcoming list with
  **60 seats left**.
- [ ] **D4.4** Open **Book** (as guest, other window) and refresh/filter.
  Expected: the new venue is listed with a points pill; open it and confirm the quote.
- [ ] **D4.5** Book **2 seats** as guest, then check in as staff.
  Expected: the whole lifecycle works for an admin-created venue (2 seats now sold).
- [ ] **D4.6** As Property admin, confirm the property is fixed (Marina) and no cross-property
  create is offered.
- [ ] **D4.7** Create a free venue (price **0**).
  Expected: allowed; Book shows "No points on a free seat." for it.
- [ ] **D4.8** **Edit** a venue. The inline form exposes Title, Kind, Starts at, Capacity and
  Price; **capacity is only saved when you change it**. Save and confirm the row and Book update.
- [ ] **D4.9** Capacity guard: book 2 seats, then try to reduce that venue's capacity below 2.
  Expected: "Capacity cannot be below the N seats already sold"; nothing changes.
- [ ] **D4.10** Create a **second** venue (e.g. "Delete Me", capacity 5), then **Delete** it →
  **Confirm delete**. Expected: "… deleted." and the row disappears from Venues and Book.
- [ ] **D4.11** Delete the first venue (it has 2 seats sold from D4.5).
  Expected: refused with "This venue has reservations and cannot be deleted"; the row stays.
- [ ] **D4.12** As Property admin, confirm the property is fixed to Marina and every listed row
  offers Edit/Delete. As Group admin, switch property from the Account sheet and confirm the same
  controls apply there; no cross-property control exists inside the Venues tab.
- [ ] **D4.13** Note: team accounts have **no hard delete**; venues are the only admin object that
  can be deleted.

### D5. The cross-window live proof

Setup: Window A = Guest (Marina, Book visible). Window B = Group admin (Manage → Occupancy).
- [ ] **D5.1** Window A: Neon Tide card shows a boosted pill; app bar 32%.
- [ ] **D5.2** Window B: set Marina occupancy to **80** and save.
- [ ] **D5.3** Window A, untouched.
  Expected: within ~1 s, boosted pills drop to base, app bar chip updates, toast
  "Occupancy updated · 80% occupancy at this property".
- [ ] **D5.4** Set back to **32**.
  Expected: boost returns live; no reload.
  > 🎙 "Occupancy write → outbox → Debezium → Redpanda → SSE → query invalidation. No polling."

---

## 6. E — Cross-property matrix

| Check | Marina 32% ×3 | Riverbend 55% ×2 | Summit 78% ×1 |
| --- | --- | --- | --- |
| App bar chip | Marina · 32% | Riverbend · 55% | Summit · 78% |
| Venue count | 3 | 2 | 2 |
| Boost shown | ×3 | ×2 | none |
| Neon Tide 270 | ✅ | — | — |
| River Jazz 127 | — | ✅ | — |
| Altitude Lounge 75 | — | — | ✅ |
| Guest wallet unchanged | ✅ | ✅ | ✅ |
| Guest limits unchanged | ✅ | ✅ | ✅ |
| Marina-only perk hidden | — | ✅ | ✅ |
| Team scope | Marina only (padmin) | Riverbend only (new padmin) | Group admin can pick |

- [ ] **E.1** Wallet, limits and team scope behave as above.
- [ ] **E.2** Switching property clears open booking sheets/confirmations and resets filters.

---

## 7. F — Mobile / Android

Build:
```bash
JAVA_HOME=/home/jvn/.jdks/jdk-21 ANDROID_HOME=/home/jvn/Android/Sdk \
  pnpm --filter @resort/mobile run build:android
```
APK: `apps/mobile-capacitor/android/app/build/outputs/apk/debug/app-debug.apk`

### F1. Bundled APK (offline by design)

- [ ] **F1.1** Install/launch. Expected: app label **Heimdall**; WebView loads the same shell,
  login, tabs and MFEs from the embedded `www`.
- [ ] **F1.2** Without a reachable BFF, the app shows the honest offline/boot error — it does
  not fake a login or a balance.
- [ ] **F1.3** Account sheet shows **Connection** (native only) with the server URL and
  **Test connection**; a failed probe prints the real HTTP state, never a fake success.
  **Use this server** navigates the WebView to that origin, so `/graphql`, SSE and the cookie
  become same-origin; **Test connection** only probes.

### F2. Live APK (emulator/device)

- [ ] **F2.1** Start the stack and expose it:
  ```bash
  CAP_SERVER_URL=http://localhost:3000 pnpm --filter @resort/mobile run build:android
  adb reverse tcp:3000 tcp:3000   # and 3001-3003 for the remotes
  ```
  Or `HEIMDALL_APK_LIVE=1` for the emulator host alias `10.0.2.2`.
- [ ] **F2.2** Sign in, open each tab, confirm the phone layout and bottom tab bar.
- [ ] **F2.3** Book a venue. Expected: real QR renders; pass is saved in the WebView's
  `localStorage`.
- [ ] **F2.4** As staff on the **live** APK, **Desk → Scan pass**.
  Expected: the **native camera app** opens (`Camera.takePhoto` through
  `window.HeimdallNative.scanQr`). Take a photo: the app decodes it with jsQR; a blank scene shows
  "No QR code found in that photo…" and the manual-id disclosure. With a real pass QR it prefills
  and checks in.
- [ ] **F2.5** Biometric step-up: as guest, **Limits → Adjust limit**, change the cap,
  **Save changes**. Expected: the real OS **BiometricPrompt** ("Confirm your play limits", device
  PIN fallback). Cancel → the sheet stays open with the red notice "Device check cancelled — the
  limits were not changed." (rendered inside the sheet) and the cap is unchanged. Unlock → the
  save is applied. Perk **Redeem** prompts the same way.
  (Set a screen lock first; with no credential the honest notice is "No fingerprint, face, or
  screen lock is set up".)
- [ ] **F2.6** Resume: background the app, change data from another client, foreground it.
  Expected: every query is invalidated and the UI refreshes; no reload, no crash.
- [ ] **F2.7** Account sheet → **Connection**: live mode shows `same origin · http://localhost:3000`
  and **Test connection** reports `Reachable · HTTP 200 OK`. **Use this server** repoints the app
  by loading that origin; the bundled APK still needs a reachable server for API calls.

---

## 8. G — Failure and edge states

- [ ] **G1. Expired/invalid session** — clear the cookie; act.
  Expected: unauthorized sign-in cards / login redirect; no crash.
- [ ] **G2. BFF down** — stop `bff-web`.
  Expected: boot failure card with **Retry**; no refetch loop.
- [ ] **G3. Remote down** — stop `mfe-shows` (3002).
  Expected: shell survives; Shows slot shows the error-boundary skeleton; other tabs work.
- [ ] **G4. SSE down** — stop workers. Expected: **Offline** live label; app usable.
- [ ] **G5. Offline** — Network → Offline. Expected: PWA + passes survive; booking is disabled
  and other writes fail honestly with an error, never a fake success.
- [ ] **G6. Sold out** — book the last seats. Expected: **Sold out**, stepper clamps.
- [ ] **G7. Idempotency** — double-click Book / Redeem / Save limit / Add member / **Add top-up**.
  Expected: one effect.
- [ ] **G8. Duplicate sign-up** — same email twice. Expected: rejected; one account.
- [ ] **G9. Suspended account** — suspend, then sign in. Expected: rejected until reactivated.
- [ ] **G9b. Suspended live session** — suspend an account that is already signed in; act in
  that window. Expected: the next server call is unauthorized and the widget shows its
  sign-in/error state. Cached read data can linger until the next fetch/resume; it is never
  used to fake a successful write.
- [ ] **G10. Scope violations** — property admin cross-property team/venue; staff team;
  staff check-in across property. Expected: `forbidden`.
- [ ] **G11. Invalid QR** — non-Heimdall, tampered, expired. Expected: honest rejection cards;
  no credit.
- [ ] **G12. Validation** — limits, signup, team, venue, top-up. Expected: client blocks first.
- [ ] **G12a. Device-check cancel** — cancel the biometric/WebAuthn prompt on a limit save and on
  a perk redeem. Expected: nothing is written, and the honest cancelled notice is shown.
- [ ] **G12b. Top-up guard** — top up while locked/at cap. Expected: server rejects; cash and
  points unchanged.
- [ ] **G12c. Venue delete guard** — delete a booked venue. Expected: refused; history intact.
- [ ] **G12d. Team edit scope** — property admin edits a peer property admin's name/password but
  cannot change their role or touch another property. Expected: allowed/rejected accordingly.
- [ ] **G13. Reset** — `pnpm db:reset && pnpm db:seed`.

---

## 9. H — Automated proof (run before recording)

**Last verified:** 2026-12-12 IST on a fresh seed — `smoke:features` **28/28**,
`smoke:pass` **16/16**, `smoke:ui` **27/27**, `smoke:admin` **9/9**.

| Command | Proves |
| --- | --- |
| `pnpm test` | 163 unit/integration tests across 9 packages |
| `pnpm test:pass` | QR encoder + HMAC token: valid, tampered, expired, replay |
| `pnpm smoke:pass` | Real HTTP: book → `hd1:` → staff scan → replay 0 → tamper `pass_invalid` → expired `pass_expired` → cross-property `forbidden` |
| `pnpm smoke:features` | Signup → duplicate → top-up/guard → team create/scope/suspend → venue create → appears publicly → book → check in |
| `pnpm smoke:ui` | 27 headless checks: title, login, Home 12,400/GOLD, ×3, Book, limits, top-up, cap lock, SSE Live, manifest/SW, Passes, signup, Manage Team/Venues |
| `pnpm smoke:admin` | 9 checks: venue create/edit/delete, member create/edit, profile + password |
| `pnpm screens` | Captures phone/desktop, light/dark into `docs/screens/` |
| `pnpm typecheck && pnpm lint && pnpm build` | whole workspace |

Optional behind-the-scenes B-roll:
- [ ] **H1** GraphiQL: http://localhost:4001/graphql (non-prod).
- [ ] **H2** OpenAPI/Scalar: http://localhost:4002/docs; ETag → 304 on repeat.
- [ ] **H3** Redpanda Console: http://localhost:8080; show a domain topic.
- [ ] **H4** `pnpm cdc:smoke` → 3/3 hops; Mongo `resort_event_logs`; Valkey key eviction.
- [ ] **H5** Confirm outbox rows accompany account/team/venue/booking/limit writes.

---

## 10. Recording run-of-show (≈11 minutes, Part B)

The official brief wants the deck first, then the live demo. This is the live-demo half.
Setup: two Chrome profiles side by side — guest (left), admin (right); both on
http://localhost:3000; guest on Marina.

| Time | Do | Say (one line) |
| --- | --- | --- |
| 0:00 | Login screen → Guest | "One account across three properties; the session is a server cookie." |
| 0:20 | Home + theme toggle | "Home answers the four questions a member has: points, next pass, limits, boost." |
| 0:45 | Wallet → perks → redeem | "A redemption is a debit row and an outbox event in one transaction." |
| 1:10 | How points work + ledger sheet | "Points are the sum of append-only ledger rows, not a counter." |
| 1:35 | Book → Neon Tide → seats → Book | "The quote is the same pure function used at commit: base, tier, boost, threshold." |
| 2:10 | Confirmation QR + Passes | "A standards QR carrying a signed `hd1:` token, valid once for 24 hours." |
| 2:35 | Bookings → cancel | "Cancellation is a state machine and it removes the stale pass." |
| 2:55 | Limits → adjust → judge tools → lock | "The server writes the lock inside the spend transaction; the meter is authoritative." |
| 3:45 | Sign out → Staff → Desk | "Same product, role-scoped: staff only see Home and Desk." |
| 4:10 | Scan the guest QR → replay | "Check-in credits the frozen quote once; the replay credits zero." |
| 4:40 | Guest window: checked in + toasts | "Two events, one credit — the UI reflects the event spine." |
| 5:05 | Property admin → Manage → Team → add staff | "A property admin can add staff only at their own property; the server enforces it." |
| 5:45 | Sign in as new staff | "The new account is real: wallet, property pin and check-in scope come from one transaction." |
| 6:10 | Group admin → Manage → Team → add property admin | "Only a group admin can create another admin; escalation is rejected." |
| 6:40 | Manage → Venues → create venue | "Venue creation writes the show and `show.created` together, then it appears in Book." |
| 7:10 | Guest window: new venue → book it | "The event written seconds ago is already bookable." |
| 7:40 | Admin occupancy 32 → 80 | "The boost ladder is highest-matching-band, never cumulative." |
| 8:10 | Guest window untouched: ×3 disappears | "Occupancy → outbox → Debezium → Redpanda → SSE → query invalidation." |
| 8:45 | Sign-up a new member | "Public sign-up creates a guest, an empty wallet and the account event in one transaction." |
| 9:10 | Property switch / Summit | "Wallet and limits stay group-wide; only catalog and boost are property-scoped." |
| 9:30 | APK live mode + Desk camera, then Limits biometric prompt | "The same component tree in a Capacitor shell; the camera is the real Android camera, decoded in JS, and the limit change is gated by the OS biometric prompt." |
| 10:00 | Automated proof: `smoke:pass` + `smoke:features` | "Every claim is also a command in the repo." |
| 10:30 | Close | "Ten rubric rows, one working surface." |

**Optional inserts if you have 30 extra seconds each:** after 2:35 (before crossing the cap) add a
**Wallet top-up** ($25 → cash balance, points unchanged); after 5:45 add **Edit member** (rename /
reset password; role change needs the group admin); after 6:40 add **Edit/delete venue** (and show
the blocked delete on a booked venue); after 9:10 add **Profile & security** (display name +
password). Do not cut the QR scan, the limit lock, or the live occupancy proof.

---

## 11. Sign-off

| Area | Pass | Notes |
| --- | --- | --- |
| Sign-in / sign-up / duplicate / suspended | ☐ | |
| Session persistence, sign-out, resume | ☐ | |
| Tabs, hash nav, responsive rail/tab bar | ☐ | |
| Account sheet, property pin/switch, theme | ☐ | |
| Profile & security: name + self password change | ☐ | |
| Home summary (points, next booking, limits) | ☐ | |
| Wallet hero, tier, perks, ledger, explainer | ☐ | |
| Perk redemption + idempotency | ☐ | |
| Book filters, seat stepper, quote, confirmation | ☐ | |
| Real QR pass, offline, legacy label | ☐ | |
| Bookings, cancel, pass cleanup | ☐ | |
| Limits adjust, timer, lock, top-up guard | ☐ | |
| Stored-value top-up + idempotency + cap block | ☐ | |
| Staff Desk: scan/capture/manual/replay/reject | ☐ | |
| Admin occupancy + ladder + live SSE | ☐ | |
| Team create/suspend/scope (property + group) | ☐ | |
| Team edit / role change / password reset | ☐ | |
| Venue create → public → book → check-in | ☐ | |
| Venue edit / capacity guard / delete guard | ☐ | |
| Cross-property matrix | ☐ | |
| Mobile bundled + live + camera + resume | ☐ | |
| Failure states | ☐ | |
| Automated suites green | ☐ | |
| Reset to seed | ☐ | |

Reset last:
```bash
pnpm db:reset && pnpm db:seed
```

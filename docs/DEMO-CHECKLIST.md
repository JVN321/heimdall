# Heimdall — Full UI Test & Recording Checklist

**Purpose:** one pass through every user-visible feature, in the order a demo should run.
Use it twice: first as a QA checklist (tick every box), then as the recording shot list
(read the narration cue while performing the step).

**Updated:** 2026-12-12 (IST) · **App:** Heimdall · **Stack:** `pnpm stack:up`

---

## 0. Reality check — what is *not* in the build

Read this first. The brief asks for a resort loyalty, booking and play-limit platform; the
prototype does **not** include account administration or event authoring. Do not promise these
on camera.

| You asked about | Status | What actually exists | Closest testable behaviour |
| --- | --- | --- | --- |
| Create a user / sign up | ⛔ **not built** | No signup mutation or route. Three accounts are seeded by `scripts/db/seed.ts`. | Sign in as a seeded demo account. |
| Create team members (staff/admins) | ⛔ **not built** | Roles `GUEST`, `STAFF`, `PROPERTY_ADMIN`, `GROUP_ADMIN` exist in the API, but there is no user-management UI or API. Only GUEST, STAFF and GROUP_ADMIN are seeded; no PROPERTY_ADMIN login exists. | Role-specific UI after logging in as guest / staff / admin. |
| Create events / venues | ⛔ **not built** | Seven venues are seeded. The UI only browses, books, cancels and checks in. | Book an existing seeded venue. |
| Scanning | 🟡 **UI exists, end-to-end caveat** | Staff check-in can open the camera and detect a barcode whose raw value is a reservation id. The app's own "pass" is a **decorative deterministic matrix, not a standards-compliant QR code**, so the app cannot scan the app's own pass. On Linux desktop Chrome, `BarcodeDetector` is usually absent, so the Scan button is hidden. | Type the reservation id (works everywhere). Optionally hold an external QR that literally contains the reservation id. |
| Top up wallet | 🟡 **guard only** | No top-up mutation. The button demonstrates the guard and says so. | Spend simulator + cap lock. |
| Edit earn rates / boost bands | ⛔ **not built** | Rules are read-only. Occupancy override is live. | Admin occupancy panel + "Test quote". |
| Mobile native biometrics / native camera / push | 🟡 **modules only** | The APK wraps the same web UI. `apps/mobile-capacitor/src/native/*` exports adapters, but no shell code imports them, so no biometric prompt or native camera capture is wired into the demo. | Same UI inside the WebView; web camera path only where supported. |
| Password reset / profile editing | ⛔ **not built** | — | — |
| Real payments | ⛔ **not built** | Bookings are reservations; no card flow. | — |

If the recording needs "user creation" or "event creation" as a feature, that is new work, not a
test of the current build.

---

## 1. Pre-flight (do once before every test run)

- [ ] **1.1** Start the whole stack:
  ```bash
  pnpm stack:up
  ```
  Expected: containers healthy, DB reset + seeded, Debezium registered, seven processes on
  3000/3001/3002/3003/4001/4002/4010.
- [ ] **1.2** Confirm state: `pnpm stack:status` — every app `running`, no port conflicts.
- [ ] **1.3** For a pristine run (tests and the smoke suite mutate bookings/limits/perks):
  ```bash
  pnpm db:reset && pnpm db:seed
  ```
- [ ] **1.4** Open **http://localhost:3000** in a clean browser profile. Keep a second
  **incognito** window free for the cross-role live test (cookies are per profile; two roles in
  one profile would replace each other's session).
- [ ] **1.5** Optional but recommended for the recording: DevTools → Network → **Disable cache**,
  zoom 110%, hide bookmarks, notifications off.

### Seeded logins (password `demo1234`)

| Label | Email | Role | What must be true on first load |
| --- | --- | --- | --- |
| Guest | `guest@demo.resort` | GUEST | Ava Chen · GOLD · **12,400 pts** · **62,000 / 75,000** tier credits (**74%**, 13,000 to PLATINUM) |
| Staff | `staff@demo.resort` | STAFF | Marina Front Desk · property **pinned** to Marina Bay |
| Admin | `admin@demo.resort` | GROUP_ADMIN | Group Admin · property **switcher** enabled |

### Seed facts the checklist asserts

| Entity | Values |
| --- | --- |
| Properties | Marina Bay **32%** (×3 Rescue) · Riverbend **55%** (×2 Push) · Summit Peaks **78%** (no boost) |
| Guest limits | Daily cap **$500**, spent **$185** (37%), session **90 min**, **not locked** |
| Group perks | Spa Day Pass **5,000 pts** · $50 Dining Credit **3,000 pts** |
| Marina perk | Neon Tide Premium Pair **8,000 pts** (Marina only) |
| Marina venues | Neon Tide Live (SHOW, $120) · Harbor Table (DINING, $220) · Skyline Pool Cabana (CABANA, $350) |
| Riverbend venues | River Jazz Sessions (SHOW, $85) · Smokehouse Supper Club (DINING, $150) |
| Summit venues | Altitude Lounge (TABLE, $100) · Starlight Deck (CABANA, $180) |

**Known expected quotes (1 seat, GOLD, 1× unless noted):** Neon Tide **270 pts**
(60 base + 30 tier + 180 boost); Harbor Table **825 pts** (220 + 55 + 550);
Skyline Cabana **787 pts** (175 + 87 + 525); River Jazz **127 pts** (42 + 21 + 64);
Smokehouse **375 pts** (150 + 37 + 188); Altitude Lounge **75 pts** (50 + 25);
Starlight Deck **135 pts** (90 + 45). Threshold bonus applies only to ROOM/DINING/SPA at
$500/$1,000/$2,500 spend — e.g. 3 Harbor Table seats ($660) adds **250** threshold points.

---

## 2. A — Guest journey (the main feature tour)

### A1. Authentication & session

- [ ] **A1.1** Load the app signed out.
  Expected: split login screen, Heimdall brand, three benefit bullets, email/password form,
  three demo-account buttons showing the password.
- [ ] **A1.2** Submit empty fields.
  Expected: inline error "Enter your email and password to continue."; no request.
- [ ] **A1.3** Enter a wrong password.
  Expected: "Invalid email or password" in the form; fields remain usable.
- [ ] **A1.4** Click the **Guest** demo button.
  Expected: button shows "Signing in…", then the shell replaces the login screen with no flash.
- [ ] **A1.5** Reload the page.
  Expected: still signed in (HttpOnly cookie), wallet loads without re-entering credentials.
- [ ] **A1.6** Click **Sign out**.
  Expected: returns to login; member-scoped caches are dropped; signing in as another account
  does not show the previous account's wallet.
  > 🎙 "The session is a server-set HttpOnly cookie; the browser never holds points."

### A2. Shell, header and role chrome

- [ ] **A2.1** Guest header check.
  Expected: brand + "Aurelia Resorts / Heimdall"; **Property** dropdown with all three
  properties and occupancy percentages; "Ava Chen"; **GUEST** role badge (the GOLD tier is on the
  wallet card, not the header); **Passes** button; **Sign out**; live indicator **LIVE** (green
  dot).
- [ ] **A2.2** Read the greeting.
  Expected: time-based "Good morning/afternoon/evening, Ava."; subtitle
  "Your points, bookings and group-wide play limits — live."; property eyebrow above the name.
- [ ] **A2.3** Confirm the guest sees three panels: **Wallet & perks**, **Shows, dining & cabanas**,
  **Play limits**. No staff/admin panel.
- [ ] **A2.4** Switch the property dropdown to Riverbend, then Summit, then back to Marina.
  Expected: venue list and earn previews change; wallet and limits **do not** (group-wide);
  any open booking confirmation clears; no stale data from the previous property.
- [ ] **A2.5** Resize to a narrow window (≈390 px).
  Expected: grids collapse to one column; header wraps without overlap; no horizontal scroll.

### A3. Loyalty wallet & tier

- [ ] **A3.1** Inspect the wallet card.
  Expected: "Loyalty wallet" + **GOLD**; **12,400 pts**; progress bar **74%**; copy
  "62,000 / 75,000 tier credits · 13,000 to PLATINUM"; "74% through the GOLD band · wallet v1".
- [ ] **A3.2** Confirm the property label above the card matches the header property.
- [ ] **A3.3** Confirm the card is read-only (no edit controls) — points are ledger-derived.
  > 🎙 "Points are not a mutable counter; they are the sum of append-only ledger rows."

### A4. Ledger

- [ ] **A4.1** Inspect **Recent activity**.
  Expected: two seed rows — GAMING **+10,000 pts** and ROOM **+2,400 pts**; dates; ROOM row shows
  money **$2,400.00**; no multiplier badge (both 1×).
- [ ] **A4.2** Confirm the two rows sum to the 12,400 balance.
- [ ] **A4.3** After later actions (redeem, book, check-in), return here.
  Expected: new rows appear with the correct source, signed amount, timestamp and a ×n badge
  only when `multiplierBps > 10000`.

### A5. Perks & redemption

- [ ] **A5.1** Inspect **Perks**.
  Expected: Spa Day Pass 5,000; $50 Dining Credit 3,000; Neon Tide Premium Pair 8,000 (marked
  Marina-only); group-wide perks labelled "Group-wide"; header shows "Balance 12,400 pts".
- [ ] **A5.2** Redeem **$50 Dining Credit**.
  Expected: "Redeeming…", then success message with new balance **9,400 pts**; wallet, ledger and
  perks refresh; ledger gains a **−3,000 DEBIT** row.
- [ ] **A5.3** Switch to **Summit** and check perks.
  Expected: the Marina-only Neon Tide perk disappears; group-wide perks remain.
- [ ] **A5.4** Try to redeem a perk costing more than the remaining balance.
  Expected: button disabled with "N pts short"; no request.
- [ ] **A5.5** Double-click a redeem button / retry the same redemption.
  Expected: only one debit; the second attempt is rejected as already redeemed (idempotency).
  > 🎙 "The redeem writes a ledger row and an outbox event in one transaction; the key makes the
  > retry a replay, not a second redemption."

### A6. Venues & the earn preview

- [ ] **A6.1** Inspect a venue card (e.g. Neon Tide Live).
  Expected: kind + start date; title; **×3** badge; "$120.00 per seat"; "37 left"; "You will earn"
  box; seats selector; live total; **Book 1 seat**.
- [ ] **A6.2** Read the earn breakdown.
  Expected: Base 60, Tier bonus 30, Boost 180, Threshold 0, **Total 270 pts**; multiplier and
  occupancy line (32%); boost label "Rescue · ×3 low-occupancy boost".
- [ ] **A6.3** Change seats 1 → 2 → 3.
  Expected: total price and all point lines scale; quote refetches; no stale value.
- [ ] **A6.4** Switch to **Riverbend** and re-check.
  Expected: ×2 Push, River Jazz 127 pts / Smokehouse 375 pts.
- [ ] **A6.5** Switch to **Summit**.
  Expected: no boost badge, occupancy 78%; cards still show a quote at 1×.
- [ ] **A6.6** Confirm gaming is never boosted: the venue catalog has no GAMING kind, and the
  admin panel states that GAMING is never boosted.
- [ ] **A6.7** Book the last seats of a low-inventory venue (Skyline Cabana has 2 left; select 2).
  Expected: after booking, card reads **Sold out**, button disabled, seat selector clamps.

### A7. Booking, confirmation and offline pass

- [ ] **A7.1** Book Neon Tide Live, 1 seat.
  Expected: **Booking…**, then a gold "Reservation confirmed" card with title, seats, price,
  short reservation id, ×3 badge, a pass matrix, and the *Earned at check-in* breakdown.
- [ ] **A7.2** Read the note under the pass.
  Expected: "Saved to Offline passes. Show the matrix — or give the full reservation id printed
  under it — at the door." The full id is selectable text.
- [ ] **A7.3** Open **Passes** in the header.
  Expected: right-hand drawer, "1 saved", the same title/property/full reservation id; Escape and
  backdrop click close it.
- [ ] **A7.4** Open the **Offline passes** section at the bottom of Shows.
  Expected: the same pass, "1 saved · synced", **Remove** button removes it from both places.
- [ ] **A7.5** Double-click **Book** quickly.
  Expected: exactly **one** reservation; the button is disabled while in flight, and the stored
  idempotency key replays rather than double-booking.
- [ ] **A7.6** Book again for the same show with a different seat count.
  Expected: a second reservation is allowed with a fresh key.
- [ ] **A7.7** Note the full reservation id — you need it for staff check-in (B3).
  > 🎙 "The quote shown here is frozen on the reservation; check-in credits that exact number
  > once, inside one transaction."

### A8. Reservations & cancellation

- [ ] **A8.1** Inspect **My reservations**.
  Expected: one row per booking, newest first; status pill **CONFIRMED**; title, seats, amount,
  "quoted N pts", ×n badge; active count.
- [ ] **A8.2** Click **Cancel booking**.
  Expected: inline "Cancel this booking?" with **Confirm cancel** / **Keep booking**; keep does
  nothing.
- [ ] **A8.3** Confirm cancel.
  Expected: "Cancelling…"; status becomes **CANCELLED** (dimmed); active count drops; the offline
  pass for that reservation is removed automatically.
- [ ] **A8.4** Check the ledger.
  Expected: no points were credited for a cancelled booking.
- [ ] **A8.5** After staff check-in (B3), return as guest.
  Expected: status **CHECKED_IN**, "earned N pts", check-in timestamp; cancel is no longer offered.

### A9. Play limits, timer and the server lock

- [ ] **A9.1** Inspect **Play limits · group-wide**.
  Expected: headline "Your play limits are active"; **ACTIVE** pill; "One member, one cap...
  property switcher is deliberately ignored"; **$185.00 of $500.00 spent today**; meter 37%.
- [ ] **A9.2** Session timer.
  Expected: "1:30:00 remaining" (or slightly less), "Limit 1:30:00 · elapsed 0:00:xx · since this
  card loaded", progress bar ticking each second.
- [ ] **A9.3** Validation: type letters in the daily cap, then `-5`, then a value above
  `1000000`; do the same with minutes (`45.5`, `2000`).
  Expected: field-level red errors, `aria-invalid`, Save disabled; no request.
- [ ] **A9.4** Set the cap to **$750** and session to **45**; click **Save limits**.
  Expected: "Saving…", success notice, form re-seeds from server, button returns to **Saved**;
  the timer restarts at 45:00.
- [ ] **A9.5** Click **Simulate gaming spend** **$100** once.
  Expected: meter rises to $285 / $750 (38%); success notice; server response drives the meter.
- [ ] **A9.6** Spend until ≥80% (e.g. two more $100 clicks → $485, **65%**; add $250 → **98%**).
  Expected: meter turns **amber** at ≥80%.
- [ ] **A9.7** Cross the cap (add $250 again, or use the seeded $500 cap and click $500 once).
  Expected: server returns `locked=true`; red **LOCKED** pill; red **Top-ups locked** banner with
  `locked=true · spentTodayCents=… · dailyCapCents=…`; a danger notice explains the transition.
- [ ] **A9.8** Click **Top up wallet** while locked / at cap.
  Expected: button disabled; the status line states the blocked reason; no wallet credit.
- [ ] **A9.9** Raise the daily cap above the spend and save.
  Expected: the cap updates but the **server lock remains**; copy says raising the cap does not
  clear the lock.
- [ ] **A9.10** Switch properties.
  Expected: limits numbers do **not** change — one cap for the whole group.
- [ ] **A9.11** Refresh the widget (Refresh button / reload).
  Expected: locked state and spend survive; the UI never recomputes from local counters.
  > 🎙 "The client shows the server's numbers. `recordSpend` sets `locked` inside the same
  > transaction that records the spend; no property filter is ever sent."

### A10. PWA and offline behaviour

- [ ] **A10.1** Application tab → Manifest.
  Expected: name **Heimdall**, installable icons, theme/background colours; service worker
  registered.
- [ ] **A10.2** DevTools → Network → **Offline**; reload.
  Expected: the shell still boots from the service worker; venue fetches show the offline banner
  "You are offline... saved passes below still render"; the app does not white-screen.
- [ ] **A10.3** Open **Passes** while offline.
  Expected: the stored pass(es) render from `localStorage`; the drawer opens automatically on an
  `offline` event.
- [ ] **A10.4** Restore **Online**.
  Expected: banner disappears; live dot reconnects; booking button becomes usable again.
- [ ] **A10.5** While offline, try to book.
  Expected: button reads **Offline** and is disabled; no request.
- [ ] **A10.6** Confirm the pass is per-device, not per-session: close the tab, reopen.
  Expected: the pass is still there until removed or its reservation is cancelled.

### A11. Live updates over SSE

- [ ] **A11.1** Confirm the header dot reads **LIVE**.
  Expected: green dot; title "Receiving live resort updates".
- [ ] **A11.2** Trigger an event (book a venue or redeem a perk) and watch the bottom-right.
  Expected: a toast with the event type, a human label (e.g. "Points redeemed", "−3,000 points")
  and it auto-expires after ~8 s; lists refresh without a manual reload.
- [ ] **A11.3** Stop the workers briefly (`pnpm stack:status` to identify; or stop the workers
  process) — optional, do it only if you want to demo degradation.
  Expected: dot turns **Live updates offline** (amber); EventSource retries on its own; the rest of
  the app stays usable. Restart workers → dot returns to **LIVE**.
- [ ] **A11.4** Note the known double toast on check-in: `wallet.credited` +
  `reservation.checked_in` both arrive. Say "both events are real" rather than hiding it.

---

## 3. B — Staff journey (check-in & scanning)

Sign out of the guest or use the incognito window, then sign in as **Staff**.

### B1. Role-scoped shell

- [ ] **B1.1** Sign in as `staff@demo.resort`.
  Expected: "Marina Front Desk"; **STAFF** badge; property shown as **PINNED** (not a dropdown);
  a gold note: "Property scoped. This session only covers Marina Bay Resort. Check-in is limited
  to reservations at that property."
- [ ] **B1.2** Confirm the layout changed.
  Expected: **no** Wallet & perks panel and **no** Play limits panel; only the Shows panel is
  mounted, with the staff check-in section at the bottom.

### B2. Venue scope

- [ ] **B2.1** Confirm only Marina venues are listed (3), not Riverbend/Summit.
- [ ] **B2.2** Confirm staff can still browse and that booking is available as a signed-in user
  (staff is authenticated); the check-in panel is the staff-specific feature.

### B3. Manual check-in (happy path)

- [ ] **B3.1** Locate **Reservation check-in** at the bottom of Shows.
  Expected: "Staff · Marina Bay Resort", reservation-id input, **Check in** button.
- [ ] **B3.2** Paste the full reservation id captured in A7.
  Expected: button enables; no format validation beyond non-empty.
- [ ] **B3.3** Click **Check in**.
  Expected: "Checking in…", then a green card "Checked in · +270 pts credited" (the frozen quote,
  not a fresh calculation), with short id, status `confirmed → checked_in`, timestamp.
- [ ] **B3.4** Check in the same id again.
  Expected: neutral (non-green) card "Already checked in"; no second credit; idempotent.
- [ ] **B3.5** Check the guest ledger (switch back to guest in the other window/profile).
  Expected: a new CREDIT row with the exact quoted points and the venue source; wallet balance
  rises by exactly that amount; SSE toast fires.
- [ ] **B3.6** Try a random uuid.
  Expected: "Reservation not found" error; no crash.
- [ ] **B3.7** Try a Riverbend reservation id (make one as guest first).
  Expected: forbidden / "This resource belongs to another property"; no credit.

### B4. Camera / QR scanning

- [ ] **B4.1** Check whether the **Scan QR pass** button appears (it requires `BarcodeDetector`
  *and* `getUserMedia`; on Linux desktop Chrome it is usually hidden).
- [ ] **B4.2** If present, click it.
  Expected: camera preview, "Point the camera at a QR code carrying the reservation id";
  a detected value fills the input and stops the camera; **Stop camera** always releases it.
- [ ] **B4.3** If absent, use the manual input and narrate honestly: "Camera scanning is
  capability-gated; this browser does not expose BarcodeDetector, so the same check-in runs on
  the typed id."
- [ ] **B4.4** Do **not** claim the app's pass matrix is scannable — it is not a real QR code. If
  you demo scanning, use an external QR that contains the reservation id text.
  > 🎙 "The pass is a deterministic visual matrix for the door; the check-in key is the
  > reservation id, typed or read from a barcode."

---

## 4. C — Admin journey (occupancy & live boost)

Sign out or use a second incognito window; sign in as **Admin**.

### C1. Admin shell

- [ ] **C1.1** Sign in as `admin@demo.resort`.
  Expected: "Group Admin"; **GROUP ADMIN** role badge plus the **ADMIN** badge; property
  **dropdown** (group-wide), not pinned.
- [ ] **C1.2** Confirm Wallet & perks and Play limits are visible, plus a **Property demand
  boost** panel inside Wallet & perks (below perks/ledger).
- [ ] **C1.3** Confirm the admin wallet is empty/new (0 pts) and the ledger says no activity.

### C2. Occupancy override & the boost ladder

- [ ] **C2.1** With Marina selected, inspect the panel.
  Expected: "Marina Bay Resort · currently 32.0% occupied"; input prefilled 32; **ACTIVE BAND**
  "Rescue · ×3"; ladder text "<35% = ×3 Rescue · <50% = ×2 Push · <70% = ×1.5 Fill · highest
  matching band wins, never cumulative"; gaming note.
- [ ] **C2.2** Type **34** (or 34.9).
  Expected: live preview stays **Rescue ×3**; Save enabled.
- [ ] **C2.3** Type **35**.
  Expected: preview **Push ×2** (boundary is `<35`).
- [ ] **C2.4** Type **49.9** → ×2; **50** → **Fill ×1.5**; **69.9** → ×1.5; **70** → "≥ 70% ·
  base rate, no boost".
- [ ] **C2.5** Type **101**, **-1**, or blank.
  Expected: Save disabled; no band preview; no request.
- [ ] **C2.6** Set **80** and click **Set occupancy**.
  Expected: "Saving…", success message "Occupancy set to 80.0% at Marina Bay Resort."; the
  property selector and panel refresh to 80%.

### C3. Test quote

- [ ] **C3.1** Click **Test quote** at 80%.
  Expected: five tiles — Base, Tier bonus, Boost, Spend threshold, Total — at the current
  occupancy and member tier; multiplier **×1**, occupancy 80%.
- [ ] **C3.2** Set occupancy back to **32**, click **Set occupancy**, then **Test quote**.
  Expected: multiplier **×3**, boost points present; totals match the same math as a venue
  preview for a $1,000 ROOM spend.
- [ ] **C3.3** Confirm the ROOM quote line says a $1,000.00 spend and that GAMING is never in the
  boost path.

### C4. The cross-window live proof (the money shot)

Setup: Window A = **guest** (Marina selected, venues visible). Window B = **admin**.
- [ ] **C4.1** In Window A, confirm Neon Tide shows **×3** and the header shows **32%**.
- [ ] **C4.2** In Window B, set Marina occupancy to **80%** and save.
- [ ] **C4.3** Watch Window A **without touching it**.
  Expected: within ~1 s, the ×3 badges disappear (queries invalidated by SSE), the header
  occupancy updates, and a toast appears: "Occupancy updated · 80% occupancy at this property".
- [ ] **C4.4** Set Marina back to **32%**.
  Expected: ×3 returns in Window A, again without a reload.
- [ ] **C4.5** Open a venue in Window A after the flip and confirm the quote now pays 1×.
  > 🎙 "No polling, no refresh: the occupancy write committed a row + outbox event, Debezium read
  > the WAL, Redpanda fanned out, the SSE consumer pushed, and the browser invalidated the query."

### C5. Admin permissions

- [ ] **C5.1** Sign out and sign in as **guest**.
  Expected: the occupancy panel is absent; the guest cannot reach it via UI.
- [ ] **C5.2** If you can issue a GraphQL call, send `setOccupancy` as the guest.
  Expected: `forbidden — Admin role required`.
- [ ] **C5.3** There is **no seeded PROPERTY_ADMIN**. Do not demo that role; it exists in the API
  but has no login and no property-admin-specific UI. (Adding one is new work.)

---

## 5. D — Cross-property matrix (one pass, tick each)

| Check | Marina Bay 32% ×3 | Riverbend 55% ×2 | Summit 78% ×1 |
| --- | --- | --- | --- |
| Header occupancy | 32% | 55% | 78% |
| Venue count | 3 | 2 | 2 |
| Boost badge on cards | ×3 | ×2 | none |
| Neon Tide 270 pts | ✅ | — | — |
| River Jazz 127 pts | — | ✅ | — |
| Altitude Lounge 75 pts | — | — | ✅ |
| Group wallet unchanged | ✅ | ✅ | ✅ |
| Limits unchanged | ✅ | ✅ | ✅ |
| Marina-only perk hidden | — | ✅ | ✅ |

- [ ] **D.1** Wallet and limits stay identical across all three properties (group-wide).
- [ ] **D.2** Booking confirmation/pass is scoped to the property where it was booked.
- [ ] **D.3** Switching property mid-booking clears confirmation and seat selection.

---

## 6. E — Mobile / Android (Capacitor)

Build (only if you need the APK on camera):
```bash
JAVA_HOME=/home/jvn/.jdks/jdk-21 ANDROID_HOME=/home/jvn/Android/Sdk \
  pnpm --filter @resort/mobile run build:android
```
APK: `apps/mobile-capacitor/android/app/build/outputs/apk/debug/app-debug.apk`

- [ ] **E.1** Install and launch the APK.
  Expected: app label **Heimdall**, not the internal `com.resort.rewards` branding.
- [ ] **E.2** Confirm the WebView loads the same shell + three remotes from the embedded `www`.
  Expected: login screen and, after login, the identical wallet/shows/limits UI.
- [ ] **E.3** Repeat the core flow on device: login → wallet → book → pass → limits.
  Expected: same behaviour; layout adapts to the phone width.
- [ ] **E.4** **Networking caveat:** the APK uses relative `/graphql`; a device/emulator needs a
  reachable API base (or `server.url`). If login fails on device, that is the known gap — say so,
  and demo the web build for the API-backed flow.
- [ ] **E.5** Do **not** claim wired native biometrics/camera/push. The adapters exist in
  `apps/mobile-capacitor/src/native/*` but nothing imports them; the in-app camera path is the
  web `getUserMedia`/`BarcodeDetector` path.
- [ ] **E.6** If asked about offline passes on device: the web layer stores them in the WebView's
  `localStorage`; the Capacitor Preferences adapter is available but not wired.

---

## 7. F — Failure and edge states (test, then reset)

- [ ] **F1. Expired/invalid session** — clear the `session` cookie in DevTools and act.
  Expected: 401-driven sign-in cards ("Sign in to view your wallet", "Sign in to book...");
  the shell does not crash.
- [ ] **F2. BFF down** — stop `bff-web` (`.run/logs/bff-web.log` tells you the process).
  Expected: boot shows the failure card with a **Retry** button (no refetch loop); if already
  loaded, panels show "Wallet unavailable"/"Venues unavailable" with Retry.
- [ ] **F3. Remote down** — stop `mfe-shows` (port 3002) and reload.
  Expected: the shell survives; the Shows slot renders the RemoteErrorBoundary skeleton +
  "unavailable" state; the other remotes still work.
- [ ] **F4. SSE down** — stop workers.
  Expected: "Live updates offline" dot; app stays usable; restart → LIVE.
- [ ] **F5. Offline** — Network → Offline (A10). Expected: PWA shell + passes survive.
- [ ] **F6. Sold out** — book the last 2 Skyline Cabana seats. Expected: card → **Sold out**,
  selector clamps to available.
- [ ] **F7. Idempotency** — double-click Book / Redeem / Save limits. Expected: one effect.
- [ ] **F8. Wrong property check-in** — staff + Riverbend id. Expected: forbidden, no credit.
- [ ] **F9. Repeat perk redemption** — redeem the same perk again (new click/key).
  Expected: "This perk has already been redeemed"; no double debit.
- [ ] **F10. Validation** — A9.3 and C2.5. Expected: client blocks before the network.
- [ ] **F11. Reset after the run** — `pnpm db:reset && pnpm db:seed` so the next recording starts
  from 12,400 pts / $185 spent / 32%.

---

## 8. G — Behind-the-scenes proof (optional narration B-roll)

Use these to answer "what is happening behind the scenes"; they are not UI features.

- [ ] **G1. GraphQL** — open http://localhost:4001/graphql (GraphiQL in non-prod). Run
  `{ me { email role } wallet { points tier } }` after login; show a structured error for an
  unauthenticated query.
- [ ] **G2. OpenAPI** — open http://localhost:4002/docs (Scalar). Expand a route, show the schema;
  show the mobile REST surface (auth, wallet, ledger, venues, limits, reservations, check-in).
- [ ] **G3. ETag** — repeat a mobile `GET /api/v1/venues?...` with `If-None-Match`; expect **304**.
- [ ] **G4. CDC** — `pnpm cdc:smoke` → 3/3 hops (Debezium → Redpanda → Mongo + Valkey).
- [ ] **G5. Redpanda Console** — http://localhost:8080; show the domain topic and a message.
- [ ] **G6. Mongo audit** — `mongosh` → `resort_event_logs` has one `_id = eventId` per event
  (replay is a no-op).
- [ ] **G7. Valkey invalidation** — the consumer deletes `wallet:{account}:*`,
  `limits:{account}:*`, `shows:list:*` on the matching event; there is **no TTL guesswork** and
  **no `x-cache` header** in this build (don't claim a cache-aside hit ratio).
- [ ] **G8. Outbox** — every state change writes an `outbox` row in the same Postgres transaction;
  the ledger debit/credit always accompanies the wallet version bump.
- [ ] **G9. SSE** — `/events` carries `id:` for Last-Event-ID resume; personal events are filtered
  client-side by `accountId`; all clients receive the global stream.

---

## 9. Recording run-of-show (≈10 minutes, Part B only)

The official brief wants the deck first, then the live demo. This is the live-demo half.

| Time | Do | Say (one line) |
| --- | --- | --- |
| 0:00 | Login screen; click Guest | "One account across three properties; the session is a server cookie, not local state." |
| 0:25 | Wallet + ledger | "12,400 points are the sum of ledger rows, not a mutable counter." |
| 0:50 | Redeem $50 Dining | "A redemption is a debit row plus an outbox event in one transaction." |
| 1:15 | Neon Tide card, seats 1→3 | "The earn preview is the same pure function used at commit: base, tier, boost, threshold." |
| 1:50 | Book 1 seat; show pass | "The quote is frozen on the reservation; the pass is a local artifact for the door." |
| 2:20 | Open Passes drawer; offline toggle | "The pass survives a dead zone; the shell is a service worker." |
| 2:45 | My reservations → cancel one | "Cancellation is a state machine, and it removes the stale pass." |
| 3:05 | Limits: set $750 / 45 min | "One group-wide cap; the property switcher is ignored here." |
| 3:35 | Simulate spend to lock | "The server sets `locked` inside the spend transaction; the meter is authoritative." |
| 4:10 | Sign out → Staff | "Same product, role-scoped shell: no wallet, no limits, just property check-in." |
| 4:35 | Paste id → check in | "Check-in credits the frozen quote exactly once, idempotently." |
| 5:05 | Guest window: ledger + toast | "Two SSE events, one credit: the UI reflects the event spine." |
| 5:30 | Admin window: 32% → 80% | "The boost ladder is highest-matching-band, never cumulative." |
| 6:00 | Guest window untouched: ×3 disappears | "No polling: occupancy → outbox → Debezium → Redpanda → SSE → query invalidation." |
| 6:40 | Property switch Riverbend/Summit | "Wallet and limits are group-wide; only catalog and boost are property-scoped." |
| 7:10 | Mobile APK (pre-recorded is fine) | "Same component tree in a Capacitor shell; the native adapters are deferred." |
| 7:45 | GraphQL + OpenAPI + CDC smoke | "Two protocols, one core; the event spine is measured, not drawn." |
| 8:45 | Close | "Every claim here is an artifact in the repo." |

**Setup for the money shot:** two Chrome profiles side by side — guest (left) and admin (right);
both on http://localhost:3000; guest property = Marina Bay; both visible in one frame.

---

## 10. Sign-off

| Area | Pass | Notes |
| --- | --- | --- |
| Auth / session / roles | ☐ | |
| Shell / property switch / responsive | ☐ | |
| Wallet / tier / ledger | ☐ | |
| Perks + idempotency | ☐ | |
| Venues / earn preview / boost ladder | ☐ | |
| Booking / pass / offline | ☐ | |
| Reservations / cancel | ☐ | |
| Limits / timer / lock / top-up guard | ☐ | |
| SSE live / degradation | ☐ | |
| Staff check-in / scan caveat | ☐ | |
| Admin occupancy / cross-window | ☐ | |
| Mobile APK / known networking gap | ☐ | |
| Failure states | ☐ | |
| Reset to seed | ☐ | |

**Do not record before this table is fully ticked.** Reset last:
```bash
pnpm db:reset && pnpm db:seed
```

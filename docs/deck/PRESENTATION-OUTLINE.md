# Heimdall — Presentation Master Outline, Architecture Guide & Demo Script

> **Status:** Finalized v3 against latest repo state (Perk Vouchers `hp1:`, Vice Noir theme, `21` tables, `438` unit tests).  
> **Target format:** Clean, minimal **light-themed** presentation + live product demo (~16 minutes total).  
> **Ground truth:** Verified against `PROGRESS.md`, `docs/state/STATUS.md`, `ARCHITECTURE.md` §8, `RUNBOOK.md`, `packages/core/src/limits/forecast.ts`, `packages/core/src/db/schema.ts`, `.swarm/plans/perk-vouchers.md`, `docs/20-VICE-NOIR-THEME.md`, and `scripts/db/seed.ts` (2026-12-13 13:20 IST).

---

## Presentation Flow Overview (18 Slides — Final)

| Slide | Section | Est. Time |
| --- | --- | --- |
| **Slide 1** | Cover Page (Project Brief #06 of 30) | 0:20 |
| **Slide 2** | Problem Statement & Solution (Brief #06) | 1:00 |
| **Slide 3 (+ Script)** | Live Product Demo + Full Recording Script | 6:45 |
| **Slide 4** | Basic App Architecture (Clean 5-Zone Colorful Diagram) | 1:15 |
| **Slide 5** | Cross-Platform Clients & Micro-Frontends (Rubric #1 & #2) | 0:45 |
| **Slide 6** | Dual BFFs & Structured API Protocols (Rubric #2 & #3) | 0:45 |
| **Slide 7** | **Polyglot Databases (Rubric #5)** *(flipped before Caching)* | 0:45 |
| **Slide 8** | **Read-Through Caching & CDC Eviction (Rubric #4)** *(flipped after Polyglot)* | 0:45 |
| **Slide 9** | Event Streaming, Outbox & CDC Spine (Rubric #6) | 0:45 |
| **Slide 10** | **Predictive Pace Forecast (`getPlayForecast`)** | 0:40 |
| **Slide 11** | **Signed One-Time QR Passes & Perk Vouchers (`hd1:` / `hp1:`)** | 0:40 |
| **Slide 12** | **Automated Security Scans & CodeRabbit Review (Rubric #7)** | 0:45 |
| **Slide 13** | **OpenTelemetry, Grafana Dashboards & Live Alerts (Rubric #8)** | 0:50 |
| **Slide 14** | **Legacy Mainframe & Future Resort System Integration (Rubric #10)** | 0:50 |
| **Slide 15** | **Per-Component Cloud Scaling Path (Rubric #9)** | 0:50 |
| **Slide 16** | **Testing & Verified Results** | 0:45 |
| **Slide 17** | How It Was Built — Low-Cost AI Agents in T3 Code | 0:50 |
| **Slide 18** | Conclusion & Q&A | 0:30 |

**Visual Style (for the final light-theme deck):**
- **Palette:** Warm light paper (`#FAF8F5`), crisp white cards (`#FFFFFF`), thin stone borders (`#E4DFD5`), charcoal text (`#14110D`), muted stone (`#57534E`), and **zone-matched color accents** from Slide 4:
  - 🟠 Clients (`#D9480F` / `#FFF3EA`)
  - 🔵 MFE + BFF Edge (`#1D4ED8` / `#EEF3FF`)
  - 🟢 Core, Data & Cache (`#0F766E` / `#EAF6F2`)
  - 🟣 Event Spine & Predictive Intelligence (`#7C3AED` / `#F5F0FF`)
  - ⚪ Ops, Security, Scaling & Legacy (`#3F3F46` / `#F4F4F5`)

---

## Slide 1 — Cover Page

### Visual Layout
- Centered editorial cover on warm light paper (`#FAF8F5`) with the Heimdall `H` mark.
- Pill bar featuring `Project Brief #06 of 30 · Casinos & Entertainment Resorts`.
- Rounded **Problem Statement** card right below the pills quoting Brief #06 verbatim.

### On-Slide Content
- **Title:** **Heimdall**
- **Subtitle:** Resort loyalty rewards, show & dining reservations, and real-time play limits — unified across web and mobile.
- **Project Brief:** `Project Brief #06 of 30 · Casinos & Entertainment Resorts`
- **Problem Statement:** Guests at large casino resorts often do not know how many loyalty points they have earned or what free dining, show tickets, or room upgrades they qualify for—while operators also need easy tools for guests to set personal spending and time limits. Build a Web and Mobile resort app that tracks live loyalty rewards, lets guests redeem perks, and enforces self-set budget limits.

### Speaker Notes
> "Hi everyone. This is **Heimdall**, our solution for **Project Brief #06 of 30 — Casinos & Entertainment Resorts**. It solves the brief's problem statement by unifying live loyalty points and configurable tiers, resort show and dining bookings with signed QR passes, and real-time responsible play-limit enforcement across an entire resort group."

### How It Works (Abstract Guide for You)
- **The big idea in plain English:** Casino resorts usually run loyalty points, restaurant/show bookings, and responsible-gaming spend limits as separate silos. Heimdall puts all three into one shared app where every money move, point earned, and spending lock shares a single source of truth so numbers can never go out of sync.

---

## Slide 2 — Problem Statement & Domain Framing

### Visual Layout
- Single big headline, followed by a full-width rounded **Project Brief #06 of 30 — Problem Statement** banner.
- Clean two-column split: **Core Pain Points (Brief #06)** on the left and **What Heimdall Delivers** on the right.
- Bottom **Aurelia Resorts (INR)** domain-loop diagram (`1. Live Wallet & Rates` → `2. Book or Redeem` → `3. Signed QR Pass` → `4. Group-Wide Limits`).

### On-Slide Content
- **Headline:** Solving guest blindness & fragmented play limits
- **Project Brief #06 of 30 — Problem Statement:** Guests at large casino resorts often do not know how many loyalty points they have earned or what free dining, show tickets, or room upgrades they qualify for—while operators also need easy tools for guests to set personal spending and time limits. Build a Web and Mobile resort app that tracks live loyalty rewards, lets guests redeem perks, and enforces self-set budget limits.
- **Core Pain Points (Brief #06):**
  1. **Unclear Rewards:** Guests rarely know their live points, tier progress, or claimable perks.
  2. **Disconnected Bookings:** Shows, dining, and cabanas sit apart from loyalty earning and check-in.
  3. **Bypassable Limits:** Operators need personal caps that lock top-ups across every resort in the group.
- **What Heimdall Delivers:**
  - **Live Wallet & Tiers:** Real-time points, configurable tier ladder (`Silver → Chairman`), cash balance & perk vouchers.
  - **Event Hub & QR Passes:** Itemized point previews before booking + signed on-demand passes (`hd1:` 24h / `hp1:` 7d).
  - **Group-Wide Play Limits:** Automatic server lock at the cap (`₹500` / `90 min`) + predictive Pace Forecast.
  - **Occupancy-Driven Multi-Property Boosts:** *Palm Cove Goa* (`32%` occ → **3× Boost**), *Godavari Grand Hyderabad* (`55%` → **2× Boost**), *Himalayan Crest Manali* (`78%` → **Low Rev**).

### Speaker Notes
> "Brief #06 gives us two intertwined problems: guests have no live visibility into their loyalty rewards and bookings, while operators need responsible-play limits that actually enforce hard stops across all properties. Heimdall connects all three—loyalty wallet, show booking, and group-wide play limits—and adds occupancy-based point boosts and a predictive Pace Forecast so guests see the impact of their spending pace before they hit the wall."

### How It Works (Abstract Guide for You)
- **Why multi-property matters:** A guest might eat lunch in Goa and play tables in Hyderabad on the same day. Because **play limits** have *no property ID* (they belong to the guest across the whole resort group), switching resorts never resets your daily spending limit. Meanwhile, **boost rules** *do* belong to each property, so quieter resorts automatically offer 2× or 3× non-gaming points to draw guests there.

---

## Slide 3 — Live Product Demo (Anchor Slide + Full Script)

### Visual Layout
- Left: 6 numbered scene pills showing the live demo arc (`1. Guest & Wallet` → `2. Book & View Pass` → `3. Limits, Lock & Pace Forecast` → `4. Staff Desk & Unlock` → `5. Admin Tiers & Live SSE` → `6. Legacy Cage & Proofs`).
- Right: Clean 4-role isolation table (`GUEST`, `STAFF`, `PROPERTY_ADMIN`, `GROUP_ADMIN`) with demo credentials (`demo1234`).

### On-Slide Content
- **Headline:** Live Demo — Four Role Workspaces, One Event Spine
- **Demo Accounts (`demo1234`):**
  - **Guest (`guest@demo.resort` — Aarav Sharma):** Home · Wallet · Book/Passes · Limits (`12,400 pts`, `GOLD`, `₹5,000` cash, `₹500` cap / `₹185` spent)
  - **Staff (`staff@demo.resort` — Palm Cove Desk):** Desk (Camera/Upload QR Scan for `hd1:` passes & `hp1:` perk vouchers + Member Locks Unlock) · Events (Host/Edit + Check-In)
  - **Property Admin (`padmin@demo.resort`):** Dashboard (Revenue + Occupancy Override) · Team CRUD · Events CRUD · Audit Logs
  - **Group Admin (`admin@demo.resort`):** Overview (Low-Revenue Flag + Boost Coins/₹1) · Properties CRUD · Team · Tiers (Configurable Ladder) · Group Logs

---

### Complete Live Demo Script (≈6:45 — Ready for Recording)

> **Pre-Flight Before Recording:**
> ```bash
> pnpm db:reset && pnpm db:seed        # Clean INR seed (₹5,000 cash, ₹500 cap, 12,400 pts)
> OBSERVE=1 pnpm stack:up              # Boots Docker infra + 7 host apps + Grafana :3005
> pnpm legacy:cage                     # Optional: starts Legacy Cage UI on :8095
> ```
> Open two browser windows: **Window A (Guest / Staff)** and **Window B (Property / Group Admin)** at `http://localhost:3000` (110% zoom). Keep terminal ready.

#### Scene 1 — Guest Entry, Property Switcher & Wallet (0:50)
1. **Login / Quick Access:** Point out the **Vice Noir** theme (`#0C0D1B` / `#FFF1DC` / `#F76685` + Archivo typography, plus **Vice Daylight** light mode), public **Sign up**, and the 9-account grouped **Quick access** dropdown. Select **Aarav Sharma (`guest@demo.resort`)**.
2. **Home Tab:** Show **GOLD · 12,400 pts**, tier progress toward **PLATINUM (75,000 credits)**, stored cash (**₹5,000**), next booking, and limits strip (`₹185 / ₹500`).
3. **Property Pill (Top Bar):** Open switcher to compare **Palm Cove Goa** (`32% · 3×`), **Godavari Grand Hyderabad** (`55% · 2×`), and **Himalayan Crest Manali** (`78% · 1×`) with each property's `coins / ₹1` rate.
4. **Wallet Tab & Perk Vouchers:** Show append-only ledger and **Perks** → redeem **Dining Credit** (`3,000 pts`). This atomically debits points, writes `perk.voucher_issued`, and mints a 7-day signed `hp1:` voucher in **Passes → Perk vouchers**. *(Mention Android APK gates redemption with `BiometricPrompt`.)*
- **Say:** *"The points, cash balance, and property rates are read live from Postgres. Notice how quieter resorts surface 2× or 3× boosts directly in the picker."*

#### Scene 2 — Booking, On-Demand QR Pass Viewer & Offline Drawer (1:10)
1. **Book Tab:** Open **Sunset Ragas** (`₹120/seat`, Palm Cove Goa), pick seats, and show the **itemized earn quote** (base + Gold bonus + 3× boost).
2. **Confirm Booking:** Click **Book seats**. Stored cash (`₹5,000`) is debited inside the exact same Postgres transaction as the reservation and outbox row.
3. **New On-Demand Pass Viewer:** Point out that **Bookings** and **Passes** stay clean without cluttering the page with raw QR grids. Click **View pass** → a centered dialog opens showing the real QR code, `Valid` badge, expiry time, full signed `hd1:` HMAC-SHA256 token, and a **Copy token** button (plus **Preview expired** toggle inside offline passes).
4. **Offline & Refund Proof:** Toggle DevTools **Offline** → open **Passes → View pass** → still renders offline (`localStorage`). Reconnect, cancel a test booking → stored cash refunds because a matching `booking:<id>:cash` debit exists.
- **Say:** *"The booking debits stored value and freezes the earn quote atomically. Passes stay tucked behind a centered View pass modal with one-tap token copy and offline persistence, while tamper, expiry, and cross-property scans are rejected server-side."*

#### Scene 3 — Limits, Top-Up, Pace Forecast & Server Lock (1:10)
1. **Limits Tab:** Point out the **Balances** card (`₹5,000` cash, `12,400` pts), **Pace forecast** card, `₹500` daily cap (`₹185` spent), and `90 min` timer.
2. **Top-Up:** Add **₹25** via **Wallet top-up** → cash balance updates immediately (`wallet_topups` + `wallet_cash_entries`).
3. **Spend Simulator + Live Pace Forecast:** Record a **₹250** floor spend → two things happen live:
   - Stored cash debits and `spentToday` rises (`₹435 / ₹500`).
   - **Pace forecast** updates immediately using the last-hour spend rate: *"At your current pace… you'll reach your ₹500 daily limit around HH:MM — estimated loyalty points by then +65 · GOLD · N visits to PLATINUM."*
4. **Trigger Server Lock:** Record another **₹250** spend → crossing `₹500` causes the server transaction to set `locked = true`. The red lock banner appears, **Pace forecast** switches cleanly to *"Your daily limit is reached. Staff can unlock the account"*, and top-ups disable. Raising the cap does **not** clear the lock.
- **Say:** *"Play limits are group-wide with no property ID. Notice how the Pace Forecast watches only floor spends over the last hour—never inflating from hotel bookings—and once the cap trips, the lock is enforced server-side inside the spend transaction."*

#### Scene 4 — Staff Workspace: Camera/Upload Desk & Member Unlock (1:00)
1. **Sign in as `staff@demo.resort`:** Show strict role isolation—only **Desk** and **Events** tabs exist.
2. **Desk Check-In & Perk Vouchers:** Point out the two explicit pass actions: **Scan with camera** (Android native bridge or browser `BarcodeDetector`) and **Upload image** (gallery/file picker), plus manual ID/token check-in.
   - Check in the guest's `hd1:` reservation pass → credits the frozen quote **once**. Replay immediately → rejected (`alreadyCheckedIn`).
   - Also validate the guest's `hp1:` **Dining Credit** voucher → Desk auto-detects `hp1:`, marks `ISSUED → REDEEMED`, and rejects replay (`Voucher already used`).
3. **Member Locks Support:** In the **Member locks** card, see Aarav Sharma listed as locked (`₹685 / ₹500`). Click **Unlock** → clears lock & resets today's spend, writing `limit.unlocked` to the audit log and SSE stream.
4. **Events Tab:** Briefly show staff can host/edit property events and check in attendees.
- **Say:** *"Staff only see operational tools—camera or image-upload QR check-in with one-time crediting, and a Member Locks console to unlock guests after support review."*

#### Scene 5 — Property & Group Admin: Configurable Tiers & Live CDC/SSE (1:15)
1. **Window B — `padmin@demo.resort` (Property Admin):**
   - **Dashboard:** KPI tiles, revenue by venue, and **Occupancy Override**.
   - **Team / Events / Logs:** Briefly show Team CRUD, Venue CRUD (guarded against deleting booked venues), and Mongo-backed Audit Logs.
2. **Live CDC → SSE Side-by-Side Proof:**
   - Keep Window A (Guest on **Palm Cove Goa**, showing **3× boost**) beside Window B.
   - Change Palm Cove occupancy from `32%` → `80%` in Window B.
   - Within ~500 ms, Window A updates live over **SSE (`:4010`)** and the **3× pill disappears** with zero reload.
3. **Group Admin (`admin@demo.resort`):**
   - **Overview:** **Himalayan Crest Manali** is flagged **Low Revenue** (`₹180` vs `₹1,510`). Click **Boost Coins / ₹1** + offer headline → guest property picker reflects the new effective rate immediately.
   - **Tiers Tab (Group-Admin Only):** Show the group-configurable tier ladder (`SILVER 0`, `GOLD 25,000`, `PLATINUM 75,000`, `CHAIRMAN 200,000`) with live member counts—editing thresholds reclassifies all group wallets in SQL and emits `domain.tier.v1`.
- **Say:** *"Occupancy changes don't use polling. Postgres writes the metric and an outbox row in one transaction; Debezium and Redpanda fan out to our workers to clear Valkey, log to Mongo, and push an SSE event to the guest browser in half a second."*

#### Scene 6 — Legacy Cage, Android APK & Terminal Proofs (1:00)
1. **Legacy Cage (`http://localhost:8095`):** Post a `₹500` Blackjack play for `vip@demo.resort` → returns live `points`, `gamesPlayed`, `spentTodayCents`, `remainingCents`, `locked`. Hit **Replay last** → byte-identical `eventId`, zero double credit.
2. **Android APK (`13.6 MB`, v1.3):** Show emulator/screenshot running the shared React UI over Bearer auth with native camera, biometric step-up, Pace forecast, and Pass viewer.
3. **Quick Terminal / Grafana Flash (`:3005`):** Mention/show `pnpm test:cache`, `pnpm cdc:smoke` (`527 ms`), `pnpm security:scan` (`0` blocking), and Grafana RED/Business dashboards + Tempo traces.

### How It Works (Abstract Guide for You)
- **Why the demo flows in this order:** Scenes 1–3 show the **write & read path** from a guest's perspective (seeing rates, locking in a booking quote, hitting a cap). Scenes 4–5 show **role boundaries & real-time propagation** (how staff and admin actions instantly flow back to guests). Scene 6 proves the **invisible engineering** (legacy cage, mobile native, cache, CDC, and telemetry).

---

## Slide 4 — Basic App Architecture (Clean, Simple, Colorful Diagram)

### Visual Layout
- **Full-screen architecture map** using 5 distinct, soft-tinted color zones so the audience can follow data left-to-right in 10 seconds before you zoom into each zone on Slides 5–12.

### Diagram (Mermaid Source — Clean Presentation Version)

```mermaid
flowchart LR
  subgraph Z1["1. CLIENTS (Orange)"]
    direction TB
    WEB["Web / PWA<br/>(Desktop & Mobile)"]
    APK["Android APK (13.6 MB)<br/>(Camera + Biometrics)"]
    IOS["iOS Target<br/>(Generated Xcode)"]
  end

  subgraph Z2["2. MFE SHELL & BFF EDGE (Blue)"]
    direction TB
    SHELL["web-shell :3000<br/>(MF 2.0 Host + Role Tabs)"]
    MFES["3 Independent Remotes<br/>Loyalty :3001 · Shows :3002 · Limits :3003"]
    BFFW["bff-web :4001<br/>(GraphQL Yoga/Pothos + Cookies)"]
    BFFM["bff-mobile :4002<br/>(REST OpenAPI + Bearer + Cage Ingress)"]
    SHELL --> MFES
    SHELL --> BFFW
  end

  subgraph Z3["3. CORE, POLYGLOT DBs, CACHE & FORECAST (Teal)"]
    direction TB
    CORE["packages/core<br/>(Invariants · Earn · Tiers · Pace Forecast)"]
    PG[("PostgreSQL 18<br/>21 Tables · Money · Limits · Outbox")]
    MONGO[("MongoDB 8 rs0<br/>Append-Only Audit & Event Logs")]
    VALKEY["Valkey 9<br/>(Read-Through Cache, 20–30s TTL)"]
    CORE --> PG
    VALKEY -. "Miss → Load" .-> PG
  end

  subgraph Z4["4. EVENT SPINE & CDC WORKERS (Purple)"]
    direction TB
    DBZ["Debezium 3<br/>(Postgres WAL)"]
    RP["Redpanda Broker<br/>(domain.*.v1 + DLQ)"]
    WRK["5 Workers (:4010)<br/>Cache Invalidator · Mongo Projector<br/>SSE Fan-out · Legacy Settler · Metrics"]
    DBZ --> RP --> WRK
  end

  subgraph Z5["5. OPS, SECURITY & LEGACY (Slate)"]
    direction TB
    OBS["Grafana / OTel :3005<br/>(Tempo Traces · Prometheus · 2 Alerts)"]
    SEC["Security CI<br/>(Semgrep · Gitleaks · Trivy · zizmor)"]
    LEG["Legacy Bridge<br/>(Cage UI :8095 + SOAP Stub :8090)"]
  end

  WEB --> SHELL
  APK --> SHELL
  IOS --> SHELL
  APK --> BFFM

  BFFW --> CORE
  BFFW -. "Read-Through" .-> VALKEY
  BFFM --> CORE

  PG -- "Outbox WAL" --> DBZ
  WRK -. "UNLINK Keys" .-> VALKEY
  WRK -. "Upsert Logs" .-> MONGO
  WRK -- "SSE :4010 Live Push" --> WEB
  WRK -. "Async Comp SOAP" .-> LEG
  LEG -. "POST /legacy/game-play" .-> BFFM
  BFFW -. "OTLP :4318" .-> OBS
  BFFM -. "OTLP :4318" .-> OBS
  WRK -. "OTLP :4318" .-> OBS

  style Z1 fill:#FFF3EA,stroke:#D9480F,stroke-width:2px,color:#14110D
  style Z2 fill:#EEF3FF,stroke:#1D4ED8,stroke-width:2px,color:#14110D
  style Z3 fill:#EAF6F2,stroke:#0F766E,stroke-width:2px,color:#14110D
  style Z4 fill:#F5F0FF,stroke:#7C3AED,stroke-width:2px,color:#14110D
  style Z5 fill:#F4F4F5,stroke:#3F3F46,stroke-width:2px,color:#14110D
```

### Speaker Notes
> "Now let's zoom out and look at how the whole platform fits together in five color-coded zones:
> - **Orange (Clients):** One shared UI across Web/PWA, Android APK, and a generated iOS project.
> - **Blue (Edge):** A Module Federation shell loading three micro-frontends, talking to two specialized BFFs—GraphQL for web, REST for mobile and legacy terminals.
> - **Teal (Data, Cache & Forecast):** Core business logic backed by Postgres for money and limits, MongoDB for audit logs, Valkey for read-through caching, plus our Pace Forecast calculator.
> - **Purple (Event Spine):** Postgres commits an outbox row; Debezium and Redpanda fan out events to five independent workers including cache invalidation and live SSE push.
> - **Slate (Ops & Legacy):** OpenTelemetry and Grafana alerting, 5-tool security scans, and the legacy cage/SOAP bridge.
>
> Next, we'll step through every section of this diagram against the hackathon requirements."

### How It Works (Abstract Guide for You)
- **Think of the system like a modern restaurant:**
  - **Zone 1 (Clients)** are the dining rooms (web browser, Android app, iOS app)—different doors, same menu design.
  - **Zone 2 (MFEs + BFFs)** are the specialized waiters—one waiter speaks GraphQL for rich web dashboards; the other speaks lean REST for phones and legacy terminals.
  - **Zone 3 (Core + DBs + Cache)** is the kitchen + vault—Postgres is the locked safe for money and reservations, Valkey is the warm counter holding frequently ordered dishes, and MongoDB is the receipt archive.
  - **Zone 4 (Outbox + Debezium + Redpanda + Workers)** is the kitchen bell—whenever the safe closes on a transaction, five assistants react automatically without slowing down the guest.
  - **Zone 5 (Ops, Security & Legacy)** are the health inspector, security guard, and the loading dock connecting to the old mainframe next door.

---

## Slide 5 — Zone 1 & 2A: Cross-Platform Front End & Micro-Frontends (Rubric #1 & #2)

### Visual Layout
- Top zone badge: 🟠 **Zone 1 (Clients)** + 🔵 **Zone 2 (MFE Shell)**.
- Two side-by-side comparison cards:
  - **Left (Cross-Platform #1):** Shared `packages/ui` & `packages/domain` → Web/PWA, Android APK (`13.6 MB`), iOS Xcode target + transport resolver (`cookie` vs `Bearer`).
  - **Right (Micro-Frontends #2):** `web-shell :3000` dynamically loading 3 MF2 `remoteEntry.js` bundles (`:3001`, `:3002`, `:3003`) with error boundaries.

### On-Slide Content
- **Requirement #1 — Cross-Platform Front End:**
  - **One Codebase:** React 19 + TypeScript strict + `packages/ui` (shadcn/ui tokens) + `packages/domain` (pure earn/limit rules).
  - **Web / PWA:** Manifest + `sw.js` (network-only for `/graphql`, `/events`, `remoteEntry.js`).
  - **Android APK (`13.6 MB`, v1.3):** Capacitor 9 wrapper; wires native `HeimdallNative` camera QR scan, gallery image upload, and OS `BiometricPrompt` step-up.
  - **Transport Resolver (`getApiBase()`):** Browser uses same-origin `/graphql` + `HttpOnly` cookie; bundled APK resolves `http://10.0.2.2:4001` (or physical LAN IP) + `Authorization: Bearer` (`verify:wiring` **19/19**).
  - **Mobile Layout Proof:** `verify:mobile` **64/64** passing checks at both `390×844` and `360×800`.
  - **iOS Target:** Xcode project (`cap:sync:ios`) generated and synced for macOS builds.
- **Requirement #2 — Micro-Frontends (Module Federation 2.0):**
  - `web-shell :3000` loads 3 independent remotes at runtime: `mfe-loyalty :3001`, `mfe-shows :3002`, `mfe-limits :3003`.
  - Error boundary isolates a dead remote so the shell stays responsive; Semgrep forbids cross-MFE imports. *(Production bundle serves remotes same-origin; independent ports are dev-server.)*

### Speaker Notes
> "Starting in Zones 1 and 2: requirement #1 asks for Web and Mobile from one codebase. Our shared UI and domain packages power the PWA, our verified 13.6 MB Android APK with native camera and biometric prompts, and a generated Capacitor iOS Xcode project—though iOS compile itself needs macOS.
>
> For requirement #2, the web app isn't a monolith: `web-shell` pulls three independent Module Federation 2.0 remotes at runtime (`mfe-loyalty`, `mfe-shows`, `mfe-limits`). If one remote goes down, an error boundary catches it without crashing the other tabs."

### How It Works (Abstract Guide for You)
- **How Module Federation 2.0 works:** Instead of gluing all React code into one giant JavaScript bundle at build time, `web-shell` acts like an empty frame with three slots. When you click the **Wallet**, **Book**, or **Limits** tab, the browser fetches a tiny manifest (`remoteEntry.js`) from ports `3001–3003` and mounts that team's feature live in memory.
- **How Capacitor connects Android to the backend:** A bundled Android WebView runs on `http://localhost` inside the phone, so relative `/graphql` calls wouldn't reach your laptop. Our runtime resolver checks `localStorage` → native bridge → emulator default (`http://10.0.2.2:4001`, Android's special tunnel to the host machine) and automatically switches auth from browser cookies (which WebViews block cross-origin) to `Authorization: Bearer` tokens.

---

## Slide 6 — Zone 2B: Dual BFFs & Structured API Protocols (Rubric #2 & #3)

### Visual Layout
- Top zone badge: 🔵 **Zone 2 (BFF Edge)**.
- Visual fork diagram: `Web Shell → bff-web (:4001 GraphQL)` vs `Android / Legacy Cage → bff-mobile (:4002 REST)` → both converge into `packages/core`.

### On-Slide Content
- **Requirement #2 & #3 — Two Client-Tailored BFFs (Not One Generic API):**
  - **`bff-web :4001` (GraphQL Yoga 6 + Pothos 4):**
    - Built for web & rich admin consoles: `HttpOnly` session cookies (plus Bearer fallback for APK), **DataLoader** batching to eliminate N+1 queries, persisted-query plugin (`4` ops registered; strict mode off for demo), and typed GraphQL error extensions (`sold_out`, `insufficient_funds`, `pass_invalid`, `pass_expired`).
  - **`bff-mobile :4002` (Hono REST + OpenAPI 3.1 + Scalar `/docs`):**
    - Built for mobile & external terminals: Bearer auth, **Zod** request/response contracts, **HTTP `ETag` / `304 Not Modified`** on catalog reads, `/api/v1/staff/*` routes, and `POST /api/v1/legacy/game-play`.
- **Verified:** `bff-web` **90 tests** · `bff-mobile` **18 tests** · `verify:wiring` **19/19** across all 9 seeded accounts.

### Speaker Notes
> "Why two BFFs instead of one shared API? Web dashboards need nested analytics and multi-entity rollups, which GraphQL with Pothos and DataLoader serves in a single round-trip without N+1 queries. Mobile devices and external cage terminals prefer predictable REST endpoints with OpenAPI 3.1 contracts, ETag bandwidth savings, and Bearer tokens. Both validate strictly with Zod and share `packages/core`."

### How It Works (Abstract Guide for You)
- **What a BFF (Backend-for-Frontend) actually does:** A general API forces either the web app to make 6 separate calls to assemble a dashboard, or the mobile app to download huge payloads it doesn't need. A BFF sits right behind each client type to shape responses specifically for that screen, enforce role permissions (Guest vs Staff vs Admin) from Postgres on every call, and translate internal errors into clean UI codes.

---

## Slide 7 — Zone 3A: Polyglot Persistence Strategy (Rubric #5) *(Flipped before Caching)*

### Visual Layout
- Top zone badge: 🟢 **Zone 3 (PostgreSQL 18 + MongoDB 8)**.
- Two-pillar architectural comparison with a clear **"NO DUAL WRITES"** wall between them, connected only via the Outbox → Debezium → Mongo Projector path.

### On-Slide Content
- **Requirement #5 — Two Databases, Two Clear Reasons:**
  - **PostgreSQL 18 (`21` tables — Transactional System of Record):**
    - Stores `accounts`, `loyalty_wallets`, `loyalty_tiers`, append-only `loyalty_ledger` & `wallet_cash_entries`, `perk_redemptions`, `reservations` (with frozen earn quote), `play_limits` (group-wide, **no `property_id`**), `idempotency_keys`, and `outbox`.
    - Enforces hard DB invariants: `points >= 0`, `cash_balance_cents >= 0`, unique idempotency keys, and atomic debit+reservation+outbox commits.
  - **MongoDB 8 (`rs0` — Append-Only Document Store):**
    - Stores `resort_event_logs` (variable-shape domain event documents).
    - Powers Property & Group Admin **Audit Logs** queries without scanning transactional Postgres tables.
  - **Consistency Rule:** **Zero dual-writes.** BFFs never write to Mongo directly; Mongo is updated asynchronously by `mongo-projector` (idempotent on `_id = eventId`).

### Speaker Notes
> "Moving into Zone 3—before talking about caching, let's look at where the data actually lives. We use two databases for two distinct jobs: PostgreSQL 18 owns money, points, reservations, and spending limits where ACID transactions and check constraints guarantee a balance can never go negative. MongoDB 8 owns variable-shape audit and event logs so admin log screens never contend with transactional traffic. Most importantly, our services never dual-write to both—Postgres commits state plus an outbox row, and Mongo is projected safely from the event stream."

### How It Works (Abstract Guide for You)
- **Why not put everything in Postgres or everything in Mongo?** Relational Postgres shines when money and seat inventory must stay strictly consistent (e.g., if 2 guests grab the last seat at the same millisecond, Postgres row locks let one succeed and reject the other). Document-oriented MongoDB shines when every event type (`wallet.credited`, `limit.locked`, `tier.config_updated`) has different payload fields and you want fast, flexible timeline filtering for admin audit logs.
- **Why "no dual-write" is a big deal:** If code tried to write to Postgres and then write to Mongo in the next line, a crash in between would make them disagree forever. Writing only to Postgres + an `outbox` table guarantees 100% agreement once the projector catches up.

---

## Slide 8 — Zone 3B: Read-Through Caching & CDC Invalidation (Rubric #4) *(Flipped after Polyglot)*

### Visual Layout
- Top zone badge: 🟢 **Zone 3 (Valkey 9)** + 🟣 **Zone 4 (CDC Invalidator)**.
- Left: **6 Cached Surfaces vs Never-Cached Financial Data** table.
- Right: Measured **Miss → Hit → CDC UNLINK → Refresh Miss** timeline from `pnpm test:cache`.

### On-Slide Content
- **Requirement #4 — Real Read-Through Cache Layer (Not Just HTTP Headers):**
  - **Engine (`packages/core/src/cache/index.ts`):** Valkey 9 with `v1:` versioned keys, **singleflight** stampede protection (concurrent misses share one DB load), and **fail-open** fallback (if Valkey stops, reads fall through cleanly to Postgres).
  - **6 Cached Surfaces:**
    - *Catalog (`30s` TTL):* `properties` (`:live` vs `:all`), `shows(propertyId)`, `perks(propertyId)`, `earnPreview(...)` (keyed by tier)
    - *Analytics (`20s` TTL):* `propertyEarnings(propertyId)`, `groupDashboard`
  - **Safety Rule — Never Cached:** `wallet`, `ledger`, `limits`, `reservations`, `passTokens`, and sessions always hit Postgres directly.
  - **CDC Invalidation:** Updating a property or booking triggers Debezium → Redpanda → `valkey-invalidator`, which runs `SCAN` + `UNLINK` automatically.
- **Measured Proof (`pnpm test:cache`):**
  - `properties` ×10 & `groupDashboard` ×10: **2 misses + 18 hits** (`properties` hit p50 `~4.6–5.0 ms`; `groupDashboard` miss `23.4 ms` → hit p50 `~6.8–9.3 ms`).
  - CDC invalidation verified in **358 ms** (recent runs `358–756 ms`), forcing the next read to cleanly miss and reload, while emitting `cache_hit_total` / `cache_miss_total` metrics to Prometheus.

### Speaker Notes
> "Sitting right in front of Postgres is Valkey 9—our read-through cache for high-traffic catalog and analytics queries. Catalog reads cache for 30 seconds and dashboard rollups for 20 seconds, protected by singleflight so a burst of traffic only hits Postgres once, and fail-open handling so a cache outage never takes down the app. Money, limits, and QR passes bypass the cache completely. And rather than guessing stale TTLs, our CDC invalidator worker deletes affected keys within a few hundred milliseconds whenever a property or booking changes."

### How It Works (Abstract Guide for You)
- **Read-Through + Singleflight in plain English:** When a user opens the booking screen, the BFF asks Valkey first. On a **miss**, it reads Postgres, saves a JSON copy in Valkey for 30 seconds, and returns it. If 50 users open the page at the exact same millisecond while it's empty, **singleflight** makes 49 of them wait for the 1st user's Postgres query instead of hammering the database 50 times.
- **Fail-Open + CDC UNLINK:** If Valkey crashes, the cache wrapper catches the error immediately (`1s` timeout, no command queue) and reads Postgres normally—slower, never broken. And when an admin boosts a property's coins/₹1 rate, the CDC worker unlinks the `v1:properties:*` key in ~358 ms so nobody waits 30 seconds for old rates to expire.

---

## Slide 9 — Zone 4: Event Streaming, Transactional Outbox & CDC Spine (Rubric #6)

### Visual Layout
- Top zone badge: 🟣 **Zone 4 (Event Spine)**.
- Clean 4-stage pipeline diagram: `1 Atomic Postgres Tx (Business Row + Outbox)` → `Debezium 3 (WAL pgoutput)` → `Redpanda (8 domain.*.v1 topics + DLQ)` → `5 Independent Workers`.

### On-Slide Content
- **Requirement #6 — Event Streaming & Change Data Capture:**
  - **Atomic Outbox:** Every write inserts an `outbox` row inside the same SQL transaction as the wallet/booking/limit/tier mutation.
  - **Debezium 3 → Redpanda:** Tails Postgres WAL (`pgoutput` + `EventRouter`) and publishes typed topics (`wallet`, `reservation`, `limit`, `property`, `show`, `account`, `cage`, `tier` + `domain.dlq.v1`).
  - **5 Idempotent Consumer Groups (`apps/workers`):**
    1. `valkey-invalidator` — Cache eviction + deleted-account catalog revocation
    2. `mongo-projector` — Upserts `resort_event_logs` (`_id = eventId`)
    3. `sse-fanout (:4010)` — Live browser push for occupancy, wallet, lock, tier, and cage events
    4. `legacy-settler` — Async SOAP comp settlement with 30s circuit breaker + DLQ
    5. `metrics` — Side-effect-free OTel business counters
- **Measured Proof (`pnpm cdc:smoke`):** **3/3 hops** (Debezium → Redpanda → Mongo + Valkey) in **527 ms**.

### Speaker Notes
> "Zone 4 is the nervous system of Heimdall. Instead of having our BFFs manually publish Kafka messages—which risks database writes succeeding while Kafka fails—every write stores an outbox row inside the Postgres transaction itself. Debezium reads the database log and streams events into Redpanda, where five independent worker groups handle cache eviction, Mongo projection, live browser SSE updates, legacy SOAP settlement, and metrics. End-to-end across all three hops, our smoke test proves 527 milliseconds."

### How It Works (Abstract Guide for You)
- **Why WAL + Outbox instead of `kafka.send()` in the API:** Think of Postgres's Write-Ahead Log (WAL) as a flight black box that records every committed change. Debezium silently watches that log and pushes new `outbox` rows into Redpanda (our Kafka-compatible message broker). Because each of the 5 workers has its own consumer group and checks `eventId` before acting, we can restart or replay messages safely without ever crediting points twice or duplicating audit logs.

---

## Slide 10 — Predictive Pace Forecast (`getPlayForecast`)

### Visual Layout
- Top zone badge: 🟣 **Predictive Intelligence (`mfe-limits` + `packages/core`)**.
- Two feature cards (**Signal Isolation & Guardrails** vs **Cap-Day Forecast & Tier Runway**) + full-width 4-stage pipeline diagram: `1. Filtered Inputs (Postgres)` → `2. getPlayForecast Engine` → `3. Pace Card (mfe-limits)` → `4. Live Refresh Loop`.

### On-Slide Content
- **Headline:** Predictive Pace Forecast for responsible play
- **Signal Isolation & Guardrails (`packages/core/src/limits/forecast.ts`):**
  1. **Floor-Only Burn Rate:** Queries only `wallet_cash_entries` with `ref_type = 'simulate_spend'` in the last `60 min`—hotel bookings and top-ups never distort pace.
  2. **Strict Zero & Null Guards:** Returns `null` cleanly when idle, uncapped, locked, or already at the top tier—never fabricates fake projections.
- **Cap-Day Forecast & Tier Runway:**
  1. **Time & Clock to Cap:** Computes live burn rate (`₹/hr`), `minutesToCap`, and local `projectedCapAt` clock (`HH:MM`) from remaining daily cap.
  2. **Cap-Day Points & Tier:** Computes `additionalPointsAtCap` (`1 pt / ₹1` gaming rule) and re-evaluates `projectedTier` against the live group tier ladder.
  3. **Visits to Next Tier:** Divides points remaining to the next tier by the guest's **180-day UTC** gaming visit average (`loyalty_ledger`).
  4. **Live Refresh Loop:** Updates automatically on `simulateSpend`, `setPlayLimits`, `topUp`, or legacy game plays via GraphQL + SSE `limit.updated`.

### Speaker Notes
> "On the Play Limits screen, our **Pace Forecast** gives guests an explainable prediction before they hit their cap. It isolates only floor spend debits over the last 60 minutes, projects the exact wall-clock time they'll reach their daily limit, shows the points and tier they'll reach by then, and uses their 180-day UTC gaming average to estimate how many visits remain to the next tier—running directly in TypeScript with zero external ML runtime overhead."

### How It Works (Abstract Guide for You)
- **Think of Pace Forecast like a car's "Miles to Empty" gauge:** Instead of guessing with a black-box neural network, it looks at your *actual speed over the last 60 minutes* (`₹/hour` of floor spends only, ignoring room/show bookings) and divides your remaining daily budget by that speed. Then it checks your last 180 days of resort visits to estimate *"at your usual visit average, you need ~N more visits for Platinum."* Because it's deterministic math over live Postgres data, it has zero cold-start delay and updates live on every spend.

---

## Slide 11 — Signed One-Time QR Passes & Perk Vouchers (`hd1:` / `hp1:`)

### Visual Layout
- Top zone badge: 🟢 **Pass Security & Staff Desk (`mfe-shows` + `bff-web`)**.
- Two feature cards (**Cryptographic Pass & Voucher Tokens** vs **Offline Drawer & Staff Desk Verification**) + full-width 4-stage lifecycle diagram: `1. Mint Token (bff-web)` → `2. Pass Modal & Offline` → `3. Staff Desk Capture` → `4. Atomic Server Verify`.

### On-Slide Content
- **Headline:** Signed one-time QR passes & perk vouchers
- **Cryptographic Pass & Voucher Tokens:**
  - **Two Token Families:** Show & dining passes (`hd1:<resId>:<exp>:<mac>`, **24h** TTL) and perk vouchers (`hp1:<rdmId>:<exp>:<mac>`, **7d** TTL).
  - **HMAC-SHA256 Binding:** Signatures bind `id`, `memberId`, `propertyId`, and `expEpoch` server-side—preventing forgery or cross-resort reuse.
- **Offline Drawer & Staff Desk Verification (`PassDetails.tsx`, `PerkVouchers.tsx`):**
  - **Centered Pass Modal:** Lists stay uncluttered; **View pass** renders a real Model-2 QR matrix, one-tap **Copy token**, **Preview expired** toggle, and local offline storage so passes work with zero network.
  - **Atomic Desk Check-In:** Staff scan via live camera (`BarcodeDetector`), image upload (`jsQR`), Android native camera bridge, or token paste; server transitions `CONFIRMED → CHECKED_IN` (crediting frozen points once) or `ISSUED → REDEEMED`, blocking replay, tamper, and expiry (`test:pass` **18/18**, `smoke:pass` **16/16**).

### Speaker Notes
> "Next, every show reservation and perk redemption issues a cryptographically signed one-time token: `hd1:` for 24-hour booking passes and `hp1:` for 7-day perk vouchers, each bound with HMAC-SHA256 to the member and resort. Tapping **View pass** opens a centered Model-2 QR modal backed by an offline cache so it works even with zero signal. At the Staff Desk, scanning via live camera, image upload, or the Android native bridge routes automatically and commits check-in atomically—blocking replay, tampering, and expired passes."

---

## Slide 12 — Automated Security Scans & CodeRabbit AI Review (Rubric #7)

### On-Slide Content
- **Headline:** Automated security scans & AI code review gates
- **5 Automated Security Scanners:** Semgrep (`p/security-audit` + 10 custom Heimdall rules blocking SQL interpolation, `any`, client secrets, cross-MFE imports, `eval`), Gitleaks (`220` commits), Trivy (`fs` + `config`), zizmor (SHA-pinned Actions), and CodeQL (GitHub CI).
- **CodeRabbit AI Review (`.coderabbit.yaml`):** Assertive auto-review enforcing lane file ownership, Zod boundary parsing, no dual-writes, auth/CORS integrity, and doc sync in every PR.
- **Local Blocked Proof:** `pnpm security:scan` exits `0` locally; branch `security-demo/sql-injection` proves Semgrep catches SQLi before merge.

---

## Slide 13 — OpenTelemetry, Grafana Dashboards & Alerting (Rubric #8)

### On-Slide Content
- **Headline:** OpenTelemetry traces, Grafana dashboards & live alerts
- **2 Provisioned Grafana Dashboards (`:3005`):**
  - **`heimdall-red` (9 panels):** Requests/min, p95 latency, 5xx ratio, route rate, Kafka consume rate & event age.
  - **`heimdall-business` (10 panels):** Points credited, reservations, limit locks, Valkey cache hit/miss & active SSE clients.
- **End-to-End Traces & 2 Firing Alert Rules (`30s` eval, `2m` hold):**
  - BFF emits `x-trace-id`; Postgres outbox injects `traceparent` so Tempo attaches **producer links** back from Kafka workers.
  - Alert 1 (`HTTP p95 > 800 ms`, `noDataState: OK`) & Alert 2 (`Zero SSE listeners or Kafka lag > 60s`), wired to `heimdall-demo` webhook policy—both verified firing via `observe-drill.mjs` (`observe-check.mjs` **34 PASS / 0 WARN**).

---

## Slide 14 — Legacy System Integration & Connecting More Resort Systems (Rubric #10)

### On-Slide Content
- **Headline:** Connecting to legacy mainframes & future resort systems
- **1. Inbound — Cage Simulator (`:8095 → :4002`):** Standalone casino cage simulator sends floor game plays into our authenticated, idempotent Mobile BFF REST endpoint (`POST /api/v1/legacy/game-play`), committing spend, 1:1 gaming points, daily cap check, and outbox event in one transaction.
- **2. Outbound — Async SOAP (`:8090`):** Guests never wait on slow legacy XML services during perk checkout; `legacy-settler` delivers comp settlements asynchronously behind a 30s circuit breaker and Dead-Letter Queue.
- **3. Connecting More Systems (Reservation / PMS / Dining POS / Spa):** Uses the exact same **Anti-Corruption Bridge**: authenticated inbound webhooks/REST with idempotency keys feed the core earn engine, while outbound event-driven workers (and target JSON⇄SOAP / MCP adapters) push updates without coupling core apps.

### Speaker Notes
> "Before scaling, let's look closely at how Heimdall connects to legacy mainframes—and how we can plug in external reservation or POS systems tomorrow. Today we have both directions working: inbound, our cage simulator posts idempotent game plays into the Mobile BFF; outbound, perk redemptions settle asynchronously to a Java SOAP stub through a 30-second circuit breaker and Dead-Letter Queue. Extending this to a hotel PMS or third-party reservation engine follows the exact same anti-corruption bridge—external charges enter via idempotent REST endpoints, and outbound sync runs safely in async workers."

---

## Slide 15 — Per-Component Cloud Scaling & Local Boot (Rubric #9)

### On-Slide Content
- **Headline:** How each component scales independently
- **Right Metric Per Workload (Not One CPU Rule):**
  - **Request-Bound (BFFs):** Stateless pods scale on **RPS + p95 latency** behind a Load Balancer.
  - **Queue & Connection Bound:** Workers scale on **Kafka consumer lag** (KEDA); SSE scales on **active connections**.
- **Local Boot & Measured Baseline:**
  - **Local 1-Command Stack (`pnpm stack:up`):** Docker runs stateful infra; 7 host apps hot-reload cleanly.
  - **k6 Read Smoke:** Measured **272 ms p95** across 390 requests (10 VUs) with **0% failed**; cloud sizing is target design.
- **4-Column Per-Component Scaling Diagram:**
  1. **Edge Layer:** CDN + WAF (Static Shell & 3 MFEs, Edge-cached 0 pods) + Regional LB (routes `/graphql`, `/api` & sticky `/events` SSE).
  2. **Compute Scaling (HPA):** `bff-web` (HPA: 3 → 20 pods on RPS + p95 latency, 30s up), `bff-mobile` (HPA: 2 → 12 pods on Mobile + Cage RPS, 30s up), `sse-fanout` (HPA: 2 → 10 pods on active SSE connections).
  3. **Data & Cache Tier:** Valkey Cluster + Replicas (sharded keys absorb catalog spikes), Aurora PG Primary + Replicas (1 writer ACID · N read replicas), MongoDB Atlas Replica Set (audit reads routed to secondaries).
  4. **Stream & KEDA Workers:** Redpanda (RF=3 · Partitioned; buffers spikes & unlocks parallel consumer groups), Workers (KEDA: 0 → 30 pods on 15s Kafka consumer lag for Projector, Invalidator, Settler; scales to zero when idle).

---

## Slide 16 — Testing & Verified Results

### On-Slide Content
- **Headline:** Comprehensive testing & measured results
- **438+** Unit & integration tests across 12 packages
- **52 / 40** HTTP feature E2E & headless Chrome UI E2E across all 4 roles
- **19 / 64** Transport wiring checks & mobile layout checks at `390px` & `360px`
- **18 / 16** QR pixel decode unit & pass end-to-end checks
- **Live Proofs:** `358 ms` Valkey CDC eviction (`2 miss + 18 hit`), `527 ms` 3-hop CDC smoke, `272 ms` k6 p95, `34 PASS` observability check (2 firing alerts), `0` blocking security findings locally, `13.6 MB` Android APK (v1.3) emulator-verified.

---

## Slide 17 — How It Was Built: Low-Cost Multi-Agent Engineering

### On-Slide Content
- **Headline:** Built with low-cost AI agents orchestrated in T3 Code
- **1. T3 Code (Orchestrator):** Coordinated parallel threads, worktrees, and one-writer-per-lane handoffs.
- **2. Antigravity (Plan & QA):** Turned complex features into 5-line packets and ran visual & rubric verification.
- **3. OpenCode + DeepSeek:** Executed parallel coding lanes cleanly at low token cost, gated by `AGENTS.md` contracts and automated tests.

---

## Slide 18 — Conclusion & Q&A

### On-Slide Content
- **Headline:** Heimdall — unified resort loyalty & real-time play limits
- **For Guests:** Live points, configurable tiers, itemized reward previews, predictive Pace Forecast, and one-tap signed QR passes across web and Android.
- **For Resort Teams:** Role-isolated workspaces for Front Desk check-in & member unlocks, Property KPIs & occupancy overrides, and Group-wide boost offers.
- **Built to Scale:** 3 runtime micro-frontends, dual GraphQL & REST BFFs, Postgres + Mongo + Valkey caching, Debezium/Redpanda CDC, Grafana alerts & security scans.
- **Closing:** Thank you — Questions? (`One codebase · Event-driven core · Orchestrated in T3 Code with low-cost AI agents.`)

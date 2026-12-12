# R7 — Role Architecture Redesign, React Bits Grainient+Pattern & shadcn/ui Standardization

> **Manager:** Gemini 4 Hydrogen (this thread)
> **Workers:** DeepSeek V4 Pro (`opencode-go/deepseek-v4-pro`, `variant: "max"`)
> **Date:** 2026-12-12 IST

## Wave 1 (Parallel: B1 + U1)

### B1 — Core Schema, Migration, Property CRUD, Analytics, Logs & Staff Delete
- **TOUCH:** `packages/core/**`, `drizzle/**`, `packages/contracts/**`, `scripts/db/seed.ts`
- **TASK:**
  1. Add `offerTitle` (`text`, nullable) to `properties` in `packages/core/src/db/schema.ts` and generate a clean Drizzle migration (`pnpm db:generate`).
  2. In `packages/core/src/account/service.ts`: add `deleteTeamMember` (soft-delete: `status = 'DELETED'`, `deletedAt = now()`, rename email `${email}#deleted-${id.slice(0,8)}` to free unique email, write `account.deleted` to `outbox`, forbid self / `GROUP_ADMIN` / cross-property for `PROPERTY_ADMIN`). Filter `ne(accounts.status, 'DELETED')` in `listTeam`.
  3. Add `packages/core/src/property/service.ts`:
     - `listPropertiesWithRates(db, options?)`: returns properties joined with `property_metrics`, active `earn_rules` (`ROOM` / `DINING` / `SHOW` base rate → `baseCoinsPerDollar`), and active `boost_bands` (`boostMultiplier`, `effectiveCoinsPerDollar`).
     - `createProperty`, `updateProperty`, `deleteProperty` (safe guard if reservations/ledger exist; otherwise cascade & emit `property.deleted`).
     - `setPropertyCoinsOffer(db, { propertyId, coinsPerDollar, boostMultiplier?, offerTitle? })`: updates non-gaming `earn_rules` (`ROOM`, `DINING`, `SPA`, `SHOW`, `TABLE`) `baseRateBps`, optionally updates/upserts an active promo `boost_bands` row (up to `30_000` = 3×), sets `properties.offerTitle`, bumps `property_metrics.version`, writes `property.offer_updated` to `outbox`.
  4. Add `packages/core/src/analytics/service.ts`:
     - `getPropertyEarnings(db, { groupId, propertyId })`: real Postgres aggregates (`reservations`, `loyalty_ledger`, `shows`, `accounts`) for gross revenue, booking revenue, checked-in count, total bookings, points issued, points redeemed, active staff count, upcoming events count, revenue by venue kind, occupancy %, coins-per-$1 ratio.
     - `getGroupDashboard(db, { groupId })`: total group earnings + per-property breakdown + `isLowRevenue` flag (`revenueCents < averageRevenueCents * 0.75 || occupancyPct < 50`).
     - `listAuditLogs(db, { groupId, propertyId?, limit? })`: reads MongoDB `resort_event_logs` (using `MONGO_URL`/`MONGO_DB` with graceful fallback/merge from Postgres `outbox` so logs work even when workers are idle or in Vitest), filtered strictly by `propertyId` when provided.
     - `listPropertyReservations(db, { propertyId, showId? })`: lists reservations joined with `accounts` and `shows` for staff/admin event check-in.
  5. Update `scripts/db/seed.ts`: add confirmed/checked-in reservations and ledger entries across properties so Summit (`78%` or low booking revenue) / Riverbend vs Marina Bay show realistic earnings and low-revenue detection immediately.
  6. Export all new functions/types from `packages/core/src/index.ts` and add thorough Vitest unit/DB tests.
- **DONE WHEN:** `pnpm --filter @resort/contracts typecheck && pnpm --filter @resort/core typecheck && pnpm --filter @resort/core test` exits 0.
- **DO NOT:** Touch `apps/**` or `packages/ui/**`. Do not commit.

### U1 — React Bits GrainientPattern + Dark White/Orange Frosted Glass + shadcn/ui Standardization
- **TOUCH:** `packages/ui/**`, `apps/web-shell/public/icon.svg`, `apps/web-shell/public/logo.svg`, `apps/web-shell/public/manifest.webmanifest`, `apps/web-shell/index.html`
- **TASK:**
  1. Create `packages/ui/src/backgrounds/GrainientPattern.tsx`:
     - React Bits Grainient default colors `['#120f17', '#2a0f0a', '#9a3412', '#f97316', '#fed7aa']`.
     - Combines drifting Grainient shader/canvas gradient + film grain with Pattern Waves' geometric halftone dot/plus grid **without waves** (flat architectural grid, subtle cursor illumination, pauses when hidden, respects `prefers-reduced-motion`).
  2. Update `packages/ui/src/tokens.ts` & `packages/ui/src/theme.tsx`:
     - Dark-first obsidian `#120f17`, crisp white `#ffffff`/`#fafafa`, vibrant orange `#f97316` / `#fed7aa` / `#9a3412`, frosted glass (`blur(22px) saturate(150%)`, `rgba(255,255,255,0.05)`).
     - Standard shadcn/ui CSS variables (`--background`, `--foreground`, `--card`, `--card-foreground`, `--primary`, `--primary-foreground`, `--secondary`, `--muted`, `--accent`, `--destructive`, `--border`, `--input`, `--ring`, `--radius`) alongside `--hd-*` compatibility variables.
     - Remove any nightmode/demo explanation text from `ThemeToggle`.
  3. Create `packages/ui/src/lib/utils.ts` (`cn`) and standardized shadcn/ui primitives in `packages/ui/src/components/ui/`: `button.tsx`, `card.tsx`, `badge.tsx`, `input.tsx`, `label.tsx`, `select.tsx`, `tabs.tsx`, `dialog.tsx`, `progress.tsx`, `separator.tsx`, `alert.tsx`, `table.tsx` using `class-variance-authority` + `clsx` + `tailwind-merge`, plus CSS rules in `tokens.ts`.
  4. Re-export all shadcn components and backwards-compatible aliases (`Button`, `Card`, `Pill`, `Segmented`, `Sheet`, `ProgressBar`) from `packages/ui/src/index.ts`.
  5. Update `BrandMark.tsx`, `icon.svg`, `logo.svg`, `manifest.webmanifest` to dark `#120f17` + white + `#f97316` orange.
- **DONE WHEN:** `pnpm --filter @resort/ui typecheck && pnpm --filter @resort/ui lint && pnpm --filter @resort/ui test` exits 0.
- **DO NOT:** Touch `packages/core/**`, `apps/bff-*`, or `apps/*/src/**`. Do not commit.

## Wave 2 (After Wave 1: B2)

### B2 — BFF GraphQL + Mobile REST + Workers Wiring
- **TOUCH:** `apps/bff-web/**`, `apps/bff-mobile/**`, `apps/workers/**`
- **TASK:**
  1. Update `apps/bff-web/src/graphql/context.ts` & `schema.ts`:
     - Enrich `PropertyType` with `timezone`, `currency`, `status`, `offerTitle`, `baseCoinsPerDollar`, `boostMultiplier`, `effectiveCoinsPerDollar`.
     - Add queries: `propertyEarnings(propertyId)`, `groupDashboard`, `auditLogs(propertyId?, limit?)`, `propertyReservations(propertyId?, showId?)`.
     - Add mutations: `deleteTeamMember(accountId)`, `createProperty(...)`, `updateProperty(...)`, `deleteProperty(propertyId)`, `setPropertyCoinsOffer(...)`.
     - Allow `STAFF` (pinned to own `account.propertyId`) on `createVenue` and `updateVenue` while keeping `deleteVenue` admin-only.
  2. Update `apps/bff-mobile/src/api/` (`routes/catalog.ts`, `routes/reservations.ts`, `schemas.ts`, `dto.ts`) so `/api/v1/properties` returns the coins-per-dollar & offer fields and staff endpoints support hosting/listing property events & attendees.
  3. Verify `apps/workers/src/consumers/valkey-invalidator.ts` & `sse-fanout.ts` handle `property.*`, `show.*`, and `account.deleted`.
  4. Add integration tests in `apps/bff-web/src/account.test.ts` and `apps/bff-mobile/src/app.test.ts`.
- **DONE WHEN:** `pnpm --filter @resort/bff-web typecheck && pnpm --filter @resort/bff-web test && pnpm --filter @resort/bff-mobile typecheck && pnpm --filter @resort/bff-mobile test && pnpm --filter @resort/workers typecheck && pnpm --filter @resort/workers test` exits 0.
- **DO NOT:** Touch `packages/core/**`, `packages/ui/**`, or frontend `apps/`. Do not commit.

## Wave 3 (Parallel: F1 + F2 + F3 + F4)

### F1 — `apps/web-shell`: Role Navigation, Property Selection w/ Coins/$1, Property & Group Dashboards
- **TOUCH:** `apps/web-shell/src/**`
- **DONE WHEN:** `pnpm --filter @resort/web-shell typecheck && pnpm --filter @resort/web-shell lint && pnpm --filter @resort/web-shell build` exits 0.

### F2 — `apps/mfe-loyalty`: Guest Wallet, Perks & Ledger (shadcn + White/Orange Frosted Glass)
- **TOUCH:** `apps/mfe-loyalty/**`
- **DONE WHEN:** `pnpm --filter @resort/mfe-loyalty typecheck && pnpm --filter @resort/mfe-loyalty lint && pnpm --filter @resort/mfe-loyalty test && pnpm --filter @resort/mfe-loyalty build` exits 0.

### F3 — `apps/mfe-shows`: Guest Booking/Passes + Staff QR Desk & Host Events Workspace
- **TOUCH:** `apps/mfe-shows/**`
- **DONE WHEN:** `pnpm --filter @resort/mfe-shows typecheck && pnpm --filter @resort/mfe-shows lint && pnpm --filter @resort/mfe-shows test && pnpm --filter @resort/mfe-shows build` exits 0.

### F4 — `apps/mfe-limits`: Play Limits & Top-Up (shadcn + White/Orange Frosted Glass, Production Copy)
- **TOUCH:** `apps/mfe-limits/**`
- **DONE WHEN:** `pnpm --filter @resort/mfe-limits typecheck && pnpm --filter @resort/mfe-limits lint && pnpm --filter @resort/mfe-limits test && pnpm --filter @resort/mfe-limits build` exits 0.

## Wave 4 — Mobile APK, E2E Suites, Docs, Excalidraw & Independent Verification Subagent
- Update `scripts/e2e-ui.mjs`, `scripts/e2e-admin.mjs`, `scripts/verify-wiring.mjs`, `scripts/gen-architecture-diagram.mjs`.
- Rebuild `apps/mobile-capacitor` `www` + debug APK.
- Run `pnpm typecheck && pnpm lint && pnpm test`, `pnpm db:reset && pnpm db:seed`, `pnpm verify:wiring`, `pnpm smoke:api`, `pnpm smoke:ui`, `pnpm smoke:admin`.
- Update `ARCHITECTURE.md`, `PROGRESS.md`, `README.md`, `RUNBOOK.md`, `docs/state/LOGBOOK.md`, `docs/17-ROLE-AND-SHADCN-REDESIGN.md`.
- Run independent verification subagent (`opencode-go/deepseek-v4-pro`, `variant: "max"`).

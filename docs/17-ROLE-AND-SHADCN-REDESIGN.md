# 17 — Role-Based Workspaces, Grainient & shadcn/ui Redesign

> **Status:** complete. **Updated:** 2026-12-13 IST.
> **ADR:** [`docs/adr/0002-shadcn-and-reactbits-ui.md`](./adr/0002-shadcn-and-reactbits-ui.md)
>
> **Palette & type superseded (2026-12-13):** obsidian `#08080A` + orange `#F97316` + Sora are
> replaced by **Vice Noir** — night abyss `#0C0D1B`, cream `#FFF1DC`, one coral accent
> `#F76685`, sunset gradient tokens, Archivo display. See
> [`20-VICE-NOIR-THEME.md`](./20-VICE-NOIR-THEME.md) and `ADR-0003`. Everything else in this
> file (roles, features, shadcn contracts, backgrounds) still stands; the ambient layer is now
> `AmbientBackground` (CSS-only), not the WebGL shader.

---

## 1. Visual System & Component Standardization

| Item | Status | Notes |
| --- | --- | --- |
| React Bits background | ✅ | `GrainientPattern` in `packages/ui/src/backgrounds/GrainientPattern.tsx` — clean WebGL2 flowing gradient + procedural film-grain shader (`#120f17` → `#2a0f0a` → `#9a3412` → `#f97316` → `#fed7aa`), no grid/dot mesh; grain `0.018`, DPR-capped and throttled (30 fps active / 15 fps idle, offscreen pause) |
| Palette & glass | ✅ | Dark obsidian (`#120f17`), white (`#ffffff`) and orange (`#f97316`) frosted glass (`var(--hd-glass)` + `backdrop-filter`) across shell, login, and all three MFEs |
| Typography | ✅ | `Sora` display + `Manrope` body, zero italic styles |
| shadcn/ui primitives | ✅ | `cn` (`clsx` + `tailwind-merge`), `class-variance-authority`, semantic CSS variables, and standardized components under `packages/ui/src/components/ui/` |
| Production copy rule | ✅ | Added to `AGENTS.md`: removed filler prototype/nightmode hints. Quick access is a grouped dropdown with 9 seeded accounts across all three properties |
| Branding & PWA assets | ✅ | Updated `BrandMark`, `apps/web-shell/public/{icon,logo}.svg`, `manifest.webmanifest`, and shell title |
| Phone fit & spacing | ✅ | Login/sign-up centred vertically with balanced padding; 390×844 primary screens fit; cards carry `min-width: 0`; overlays are centred modals, not bottom sheets; `pnpm verify:mobile` proves it |

---

## 2. Role-Based Architecture & Features

### Guest (`GUEST`)
- **Tabs:** `Home`, `Wallet`, `Book`, `Limits`
- **Property Selection Ratio:** `PropertyPicker` and `AccountSheet` display each casino's **coins / $1** rate (`effectiveCoinsPerDollar`), base rate vs boost multiplier, and active offer headline (`offerTitle`).
- **Core flows:** Live points/tier progress, perk redemption, show/dining/cabana booking with earn preview and signed `hd1:` QR pass, group-wide daily cap, session timer, stored-value top-up.

### Staff (`STAFF`)
- **Tabs:** `Desk`, `Events` (guest `Wallet`, `Book`, `Limits`, personal points, and spending caps are hidden and unreachable)
- **Desk (`StaffCheckIn`):** Camera QR scanner + manual check-in + property arrivals roster (`propertyReservations`) showing checked-in state and point credits.
- **Events (`StaffEventsPanel`):** Host new events (`createVenue`), edit assigned property venues (`updateVenue`), and view/check in attendees (`deleteVenue` remains admin-only; cross-property writes rejected with `forbidden`).

### Property Admin (`PROPERTY_ADMIN`)
- **Tabs:** `Dashboard`, `Team`, `Events`, `Logs`
- **Dashboard (`PropertyDashboardScreen`):** Property gross revenue, checked-in revenue, booking count, points issued, active staff/events KPIs, revenue breakdown by venue type, occupancy override (`setOccupancy`), and recent arrivals.
- **Team (`TeamPanel`):** Property-scoped staff directory with create (`createTeamMember`), edit (`updateTeamMember`), suspend/reactivate (`setTeamMemberActive`), and delete (`deleteTeamMember`, soft-delete to `DELETED` + session revocation + `account.deleted` outbox).
- **Events (`EventsPanel`):** Property-scoped create, edit, and delete venues/events (deletion guarded when reservations exist).
- **Logs (`LogsPanel`):** Property-scoped audit trail via `auditLogs`.

### Group Admin (`GROUP_ADMIN`)
- **Tabs:** `Overview`, `Properties`, `Team`, `Logs`
- **Overview (`GroupDashboardScreen`):** Total group revenue, average per-property revenue, total bookings/points issued, automatic **Low Revenue** flag for underperforming properties (`< 50%` of group average), and 1-click **Boost Coins / $1** inline form (`setPropertyCoinsOffer`).
- **Properties (`PropertiesPanel`):** Create, edit, pause/archive, or delete resort properties and manage base coins-per-$1 ratios, boost multipliers, and offer headlines shown on the guest casino selector.
- **Team & Logs:** Cross-property team administration and filterable group/property audit logs.

---

## 3. Backend, CDC, Mobile & Diagram Checklist

| Layer | Deliverable | Status |
| --- | --- | --- |
| Schema & Migration | `properties.offerTitle` (`drizzle/migrations/0002_slow_post.sql`), seeded `vip@demo.resort`, Riverbend/Summit staff + property admins, differentiated property revenues ($1,510 Marina / $640 Riverbend / $180 Summit) | ✅ |
| Core Modules | `packages/core/src/property/service.ts`, `packages/core/src/analytics/service.ts`, `deleteTeamMember` in `team/service.ts` | ✅ |
| `bff-web` GraphQL | Enriched `Property` fields, `propertyEarnings`, `groupDashboard`, `auditLogs`, `propertyReservations`, `deleteTeamMember`, property CRUD + boost mutations, `STAFF` scoped venue mutations | ✅ |
| `bff-mobile` REST | Updated `/api/v1/properties` rates/offers + `apps/bff-mobile/src/routes/staff.ts` (`/api/v1/staff/reservations`, `/api/v1/staff/events`) | ✅ |
| `workers` | `domain.show.v1` + `account.deleted` invalidation/projection handling | ✅ |
| Mobile Android APK | Bundled `www` (shell + 3 MF2 remotes) + `app-debug.apk` built cleanly (`BUILD SUCCESSFUL`) | ✅ |
| Architecture Diagram | Updated palette & role flows regenerated into `docs/diagrams/heimdall-architecture.{excalidraw,svg}` | ✅ |

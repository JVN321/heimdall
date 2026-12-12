# Lane log — Packet B2 (bff-web analytics/property/mutations, bff-mobile staff, workers show topic)

- Date: 2026-12-12 (IST)

## Execution note

Two agents executed this packet concurrently in the shared working tree (the
dispatcher and this sub-agent). The final state was reconciled in-tree: the
GraphQL schema, mobile routes and worker consumers were written by the
parallel execution, and this agent contributed the propertyEarnings
optional-`propertyId` deviation fix, the `account.deleted` cache-invalidation
pattern, the bff-mobile `app.test.ts` enrichment/staff tests, and the final
gate runs. No commits were made per the packet constraints.

## What changed

- `apps/bff-web/src/graphql/context.ts` — `PropertyRecord` is now
  `PropertyWithRates`; `createPropertyLoader` batches
  `readPropertyWithRates` per id.
- `apps/bff-web/src/graphql/schema.ts` —
  - `PropertyType` exposes timezone, currency, status (`PropertyStatus`
    enum), offerTitle, occupancyPct, baseCoinsPerDollar, boostMultiplier,
    effectiveCoinsPerDollar.
  - `properties(includeArchived)` gated to GROUP_ADMIN.
  - New queries: `propertyEarnings` (PROPERTY_ADMIN pinned, GROUP_ADMIN
    default-first), `groupDashboard` (GROUP_ADMIN only, `isLowRevenue`,
    `revenueSharePct`), `auditLogs` (property isolation, outbox+Mongo merge),
    `propertyReservations` (STAFF/PROPERTY_ADMIN pinned, GROUP_ADMIN
    default-first).
  - New mutations: `deleteTeamMember`, `createProperty`, `updateProperty`,
    `deleteProperty`, `setPropertyCoinsOffer`.
  - STAFF may now create/update venues at their own property; `deleteVenue`
    stays admin-only; GUEST forbidden on all venue mutations.
  - `setOccupancy` returns the full rates record via `readPropertyWithRates`.
- `apps/bff-mobile/src/api/schemas.ts` — enriched `PropertySummary`
  (status/offerTitle/rates), staff reservation/venue-request schemas.
- `apps/bff-mobile/src/api/dto.ts` — `toPropertySummaryDto`,
  `toPropertyReservationDto`.
- `apps/bff-mobile/src/api/routes/catalog.ts` — `GET /api/v1/properties`
  via `listPropertiesWithRates`.
- `apps/bff-mobile/src/api/routes/staff.ts` (new) — `GET
  /api/v1/staff/reservations`, `POST /api/v1/staff/events` with property
  scope resolved from the account row; registered in `app.ts` OpenAPI 3.1.
- `apps/workers/src/consumers/{valkey-invalidator,sse-fanout,mongo-projector}.ts`
  — subscribe to `domain.show.v1`; valkey invalidates `shows:list:*`/`show:*`
  on `show.*`, `property:*`/`earn:*`/`shows:list:*` on `property.*`, and adds
  `property:*`/`earn:*`/`shows:list:*` on `account.deleted`.
- `apps/workers/src/env.ts` + `index.ts` — `domain.show.v1` in topic lists.

## Gate results (all exit 0)

- `@resort/bff-web`: typecheck ✓, lint ✓, 83 tests ✓ (account.test.ts + app.test.ts).
- `@resort/bff-mobile`: typecheck ✓, lint ✓, 9 tests ✓.
- `@resort/workers`: typecheck ✓, lint ✓, 4 tests ✓.

## Next step

Manager: commit per lane and tag the phase (B2 done when committed and
`PROGRESS.md`/`LOGBOOK.md` updated — outside this worker's scope).

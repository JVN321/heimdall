# L-ROLE-QA — backend role matrix verification

- **Date:** 2026-12-13 01:32 IST (run window 01:20–01:32 IST)
- **Lane:** L-ROLE-QA (read-only for source; API/DB mutations for testing only)
- **Commit:** `1e793bc` (working tree also contained other lanes' doc edits; none touched here)
- **Stack:** bff-web `:4001` (GraphQL), bff-mobile `:4002` (REST), postgres/valkey/mongo/redpanda/debezium up
- **Harness (scratch, not committed):** `/tmp/opencode/lrole-qa.mjs` (167 checks), `/tmp/opencode/lrole-post.mjs` (7 checks), `/tmp/opencode/lrole-extra.mjs` (6 checks)
- **Result:** **180/180 checks passed, 0 failed.** No authorization hole found in the required matrix; two advisory observations at the end.
- **Final state:** re-seeded (`pnpm db:reset && pnpm db:seed`) — 9 accounts, 3 properties, 7 venues, 0 outbox rows, guest wallet 12,400/GOLD.

## Verdict

| # | Requirement | Result |
| --- | --- | --- |
| 1 | Seed = 9 accounts, 3 properties, 7 venues; guest wallet 12,400/GOLD | **PASS** |
| 2 | All 9 accounts log in through bff-web (cookie + bearer) with the right role/scope | **PASS** |
| 3 | Staff pinned to own property; own reservations only; no property/group admin mutations; no guest wallet/limits | **PASS** |
| 4 | Padmin pinned to own property for earnings/team/audit; Marina matches seed; R/S non-zero and distinct; no foreign edit, no group admin creation, no group totals | **PASS** |
| 5 | Group dashboard total = sum of 3 property revenues; all rollups; create/edit/delete property + add/suspend/delete staff with expected outbox rows | **PASS** |
| 6 | Guest cannot read team/audit, cannot create properties, cannot address another wallet; limits group-wide | **PASS** |
| 7 | `pnpm smoke:api` and `node scripts/verify-wiring.mjs` | **PASS** — 11/11 and 19/19 |
| 8 | Re-seed at end | **PASS** |

Property/account UUIDs rotate on every `db:reset`; ids quoted below are from the verification run **before** the final re-seed. Slugs, roles, counts and money values are stable.

---

## 1. Seed

```console
$ pnpm db:reset && pnpm db:seed
› dropping schemas
› applying migrations
› re-arming CDC publication
✔ database reset and migrated
$ tsx scripts/db/seed.ts
✔ seeded 3 properties, 9 accounts, 7 venues, 3 perks, 7 ledger rows, 6 reservations
```

DB cross-check (`psql`): `9 accounts, 3 properties, 7 venues`; guest wallet `12400/GOLD`; vip `4145/SILVER`.

Placements: Marina Bay = `staff@` + `padmin@`; Riverbend = `staff.riverbend@` + `padmin.riverbend@`; Summit = `staff.summit@` + `padmin.summit@`; `admin@` is group-wide (no property); both guests are group-wide.

## 2. Login matrix (web BFF)

Method: `login` (HttpOnly `session` cookie) then `me`, and `loginWithToken` (bearer) then `me`. Every account returned the seeded role and property — 36 checks (18 sign-ins + 18 `me`) across the cookie and bearer paths:

```graphql
mutation Login($email:String!,$password:String!){ login(email:$email,password:$password){ id email displayName role propertyId } }
```

| Account | Role | propertyId | Cookie | Bearer |
| --- | --- | --- | --- | --- |
| guest@demo.resort | GUEST | null | PASS | PASS |
| vip@demo.resort | GUEST | null | PASS | PASS |
| staff@demo.resort | STAFF | Marina Bay | PASS | PASS |
| staff.riverbend@demo.resort | STAFF | Riverbend | PASS | PASS |
| staff.summit@demo.resort | STAFF | Summit | PASS | PASS |
| padmin@demo.resort | PROPERTY_ADMIN | Marina Bay | PASS | PASS |
| padmin.riverbend@demo.resort | PROPERTY_ADMIN | Riverbend | PASS | PASS |
| padmin.summit@demo.resort | PROPERTY_ADMIN | Summit | PASS | PASS |
| admin@demo.resort | GROUP_ADMIN | null | PASS | PASS |

Exact response (staff):

```json
{"login":{"id":"e1adf9b4-…","email":"staff@demo.resort","displayName":"Marina Front Desk","role":"STAFF","propertyId":"7b9732a5-29de-4195-ac9a-db891d057fd0"}}
```

`loginWithToken` for `admin@` issued a token and `{ role: "GROUP_ADMIN", propertyId: null }`; bearer `me` resolved for all nine.

## 3. Staff scope

- `me` for each staff account returns `role=STAFF` and its own `propertyId` (Marina/Riverbend/Summit), verified twice (fresh login and post-mutation).
- `propertyReservations` (no argument) — each staff sees only its property:

| Staff | Rows | Venues returned |
| --- | --- | --- |
| staff@ (Marina) | 3 | Harbor Table, Neon Tide, Skyline Cabana |
| staff.riverbend@ | 2 | River Jazz, Smokehouse |
| staff.summit@ | 1 | Starlight Deck |

```json
{"propertyReservations":[
 {"propertyId":"7b9732a5-…","showTitle":"Harbor Table — Chef's Counter","status":"CONFIRMED","seats":2,"amountCents":44000},
 {"propertyId":"7b9732a5-…","showTitle":"Neon Tide Live","status":"CHECKED_IN","seats":6,"amountCents":72000},
 {"propertyId":"7b9732a5-…","showTitle":"Skyline Pool Cabana","status":"CHECKED_IN","seats":1,"amountCents":35000}]}
```

- Passing a foreign `propertyId` is rejected: `errors[0].extensions.code="forbidden"`, message `Staff may only view their own property`.
- Denied mutations/queries for all three staff (each returned `forbidden`): `createProperty`, `updateProperty`, `deleteProperty`, `setPropertyCoinsOffer`, `createTeamMember`, `setTeamMemberActive`, `groupDashboard`, `team`, `auditLogs`, `propertyEarnings`.
- Wallet/limits stay own-account only: `{ wallet { points tier } }` → `{"points":0,"tier":"SILVER"}` (never Ava's 12,400). Addressing another member is impossible at the schema level — introspection shows `wallet` and `limits` have **no arguments**, and a probe with `wallet(accountId: …)` / `limits(accountId: …)` fails validation:

```text
Unknown argument "accountId" on field "Query.wallet".
Unknown argument "accountId" on field "Query.limits".
```

No error path returned guest limits (`18500` spent) to a staff session.

## 4. Property admin scope

### Earnings (own property, no argument)

| Property | gross | checked-in | bookings | pointsIssued | staff | events |
| --- | --- | --- | --- | --- | --- | --- |
| Marina Bay (seed-match) | 151,000 | 107,000 | 3 / 2 | 16,005 | 1 | 3 |
| Riverbend | 64,000 | 30,000 | 2 / 1 | 450 | 1 | 2 |
| Summit | 18,000 | 18,000 | 1 / 1 | 90 | 1 | 2 |

Marina is exactly the seed: $1,510 gross ($720 Neon Tide checked-in + $440 Harbor Table confirmed + $350 Skyline Cabana checked-in), $1,070 checked-in, 2 checked-in of 3, 16,005 ledger credits (14,400 gaming + 1,605 show), 1 STAFF, 3 upcoming venues. Riverbend/Summit are non-zero and different.

Representative response:

```json
{"propertyEarnings":{"property":{"slug":"marina-bay","name":"Marina Bay Resort"},"grossRevenueCents":151000,"checkedInRevenueCents":107000,"totalBookings":3,"checkedInCount":2,"pointsIssued":16005,"pointsRedeemed":0,"activeStaffCount":1,"upcomingEventsCount":3,…}}
```

Foreign scope (`propertyEarnings(propertyId: <other>)`) → `forbidden` for all three.

### Team / audit

- `team` (no argument) returns exactly 2 members per property (own `PROPERTY_ADMIN` + own `STAFF`); `team(propertyId: <other>)` → `forbidden`.
- `auditLogs` (no argument) is pinned to own property. Immediately after seed there are **0** rows (the seed writes no outbox rows). After the group-admin staff lifecycle in §5, Marina returned **5** rows, all `propertyId = Marina`; Riverbend and Summit returned **0**; those rows are `account.created`, `account.status_changed` ×2, `account.updated`, `account.deleted`. `auditLogs(propertyId: <other>)` → `forbidden`.

### Admin boundaries (all three padmins, all `forbidden`)

`createProperty`; `updateProperty` on **own** and on another property; `deleteProperty` on another property; `createTeamMember` with `role: GROUP_ADMIN`; with `role: PROPERTY_ADMIN`; with `role: STAFF` at another property; `groupDashboard` (message `Group admin role required`).

## 5. Group admin

### Dashboard

```json
{"groupDashboard":{"totalRevenueCents":233000,"totalBookings":6,"totalPointsIssued":16545,"totalActiveProperties":3,"averageRevenueCents":77666.67,
 "properties":[
  {"property":{"slug":"marina-bay"},"revenueCents":151000,"checkedInRevenueCents":107000,"bookings":3,"checkedInCount":2,"pointsIssued":16005,"activeStaffCount":1,"upcomingEventsCount":3,"revenueSharePct":64.81,"isLowRevenue":true},
  {"property":{"slug":"riverbend"},"revenueCents":64000,"checkedInRevenueCents":30000,"bookings":2,"checkedInCount":1,"pointsIssued":450,"activeStaffCount":1,"upcomingEventsCount":2,"revenueSharePct":27.47,"isLowRevenue":false},
  {"property":{"slug":"summit"},"revenueCents":18000,"checkedInRevenueCents":18000,"bookings":1,"checkedInCount":1,"pointsIssued":90,"activeStaffCount":1,"upcomingEventsCount":2,"revenueSharePct":7.73,"isLowRevenue":true}]}}
```

`151,000 + 64,000 + 18,000 = 233,000` = `totalRevenueCents`; 3/3 rollups present; `totalActiveProperties=3`. Group admin cannot create a second `GROUP_ADMIN` (`forbidden`, message `Only STAFF and PROPERTY_ADMIN accounts can be created`).

### Property lifecycle + outbox

1. `createProperty(name:"QA Ridge Resort", slug:"qa-ridge", occupancyPct:41, baseCoinsPerDollar:3)` → `{"id":"6465b2bd-…","slug":"qa-ridge","status":"ACTIVE","baseCoinsPerDollar":3}`; outbox: `property.created|property`.
2. `updateProperty(propertyId, name:"QA Ridge Resort & Spa", occupancyPct:62, offerTitle:"Summer Triple")` → name/occupancy updated; outbox: `property.updated|property`.
3. `createTeamMember(email:"qa.staff@demo.resort", role:STAFF, propertyId:Marina)` → `{"role":"STAFF","status":"ACTIVE"}`; outbox: `account.created|account`.
4. `setTeamMemberActive(accountId, false)` → `SUSPENDED`; then `(true)` → `ACTIVE`; outbox: `account.status_changed|account` **×2**.
5. `updateTeamMember(displayName:"QA Staff Renamed")` → renamed; outbox: `account.updated|account`.
6. `deleteTeamMember(accountId)` → `true`; outbox: `account.deleted|account`.
7. `deleteProperty(propertyId)` → `true`; outbox: `property.deleted|property`.

Full outbox trails read back from Postgres:

```text
property 6465b2bd-…: property.created; property.updated; property.deleted
account  5d37e842-…: account.created; account.status_changed; account.status_changed; account.updated; account.deleted
```

Group-wide `auditLogs(limit:200)` after the run returned 8 rows spanning 2 property ids and the 7 event types above — the merged outbox view includes both the new property and Marina.

## 6. Guest

- `team`, `auditLogs`, `propertyEarnings`, `groupDashboard`, `createProperty`, `updateProperty`, `deleteProperty`, `createTeamMember`, `setTeamMemberActive`, `setPropertyCoinsOffer` → all `forbidden`.
- Wallet is own only: `{"wallet":{"points":12400,"tier":"GOLD"}}`; vip session returns `{"points":4145,"tier":"SILVER"}`; `wallet(accountId: <vip>)` is a validation error (`Unknown argument "accountId"`), so there is no cross-member wallet switch.
- Limits: `{"dailyCapCents":50000,"spentTodayCents":18500,"sessionLimitMinutes":90,"locked":false}`. `play_limits` columns are `account_id, daily_cap_cents, spent_today_cents, session_limit_minutes, locked, locked_at, updated_at` — **no `property_id`**; the `limits` field takes no arguments. Limits remain group-wide, unchanged after admin mutations.

## 7. Smoke and wiring

```console
$ pnpm smoke:api
Heimdall API smoke
  ✔ bff-web health            ✔ bff-mobile health
  ✔ web shell responds        ✔ shell title is Heimdall
  ✔ PWA manifest              ✔ service worker
  ✔ GraphQL login (cookie)    ✔ wallet 12,400 / GOLD
  ✔ properties seeded (marina-bay 32%)
  ✔ mobile bearer login       ✔ SSE stream opens
  11 passed, 0 failed
```

```console
$ node scripts/verify-wiring.mjs
PASS  bff-web healthy (0.1.0)
PASS  CORS preflight reflects https://localhost
PASS  CORS allows the Authorization header
PASS  browser login sets the HttpOnly session cookie
PASS  browser session resolves `me`
PASS  bearer session works for guest@demo.resort (GUEST)
PASS  bearer session works for vip@demo.resort (GUEST)
PASS  bearer session works for staff@demo.resort (STAFF)
PASS  bearer session works for staff.riverbend@demo.resort (STAFF)
PASS  bearer session works for staff.summit@demo.resort (STAFF)
PASS  bearer session works for padmin@demo.resort (PROPERTY_ADMIN)
PASS  bearer session works for padmin.riverbend@demo.resort (PROPERTY_ADMIN)
PASS  bearer session works for padmin.summit@demo.resort (PROPERTY_ADMIN)
PASS  bearer session works for admin@demo.resort (GROUP_ADMIN)
PASS  SSE fan-out healthy (1 clients)
PASS  web shell served
PASS  remote loyalty served
PASS  remote shows served
PASS  remote limits served
ALL WIRING CHECKS PASSED
```

**11/11** API smoke, **19/19** wiring checks (matches the updated AGENTS.md count).

## 8. Re-seed

```console
$ pnpm db:reset && pnpm db:seed
✔ database reset and migrated
✔ seeded 3 properties, 9 accounts, 7 venues, 3 perks, 7 ledger rows, 6 reservations
```

Post-reseed psql: `9/3/7/0` (accounts/properties/venues/outbox), guest `12400|GOLD`, vip `4145|SILVER`. Live spot-check: guest login → wallet 12,400/GOLD; staff@ → STAFF/Marina; padmin.summit@ → PROPERTY_ADMIN/Summit; admin@ → GROUP_ADMIN; dashboard total 233,000 (151,000 + 64,000 + 18,000). Group admin resolves to the group scope (no property).

## Authorization findings

No role-separation failure was found. Two advisories, neither a cross-tenant escalation with the seeded data:

1. **A PROPERTY_ADMIN can rename/reset the password of a peer PROPERTY_ADMIN at the same property.** The resolver allows `updateTeamMember` on `STAFF`/`PROPERTY_ADMIN` targets in scope while forbidding role assignment; it blocks delete but not credential reset. Repro: group admin creates a second `PROPERTY_ADMIN` at Marina, `padmin@` calls `updateTeamMember(accountId: peer, password:"peer-reset-1")`, and the peer then signs in with that password. This matches the resolver's documented behavior ("PROPERTY_ADMIN may only edit name/password for its own property") rather than a scope bug, but it is account takeover of a peer within the same property — worth an explicit product decision or a "never edit another PROPERTY_ADMIN" guard.
2. **Public catalog queries are not group-scoped.** `properties`, `shows(propertyId)` and `perks` resolve without `groupId` (`listPropertiesWithRates` only filters when a groupId option is supplied), and `properties` is callable anonymously. With the single seeded group this leaks nothing, but adding a second resort group would expose its property/venue catalog to every caller. If multi-group is in scope, these resolvers should pass the caller's group (or accept only public/active catalogs deliberately).

Not bugs, confirmed by design: staff may cancel/check in reservations at their own property; audit entries for a property include account events whose `payload` is exposed (no wallet point values in the observed rows); the seed writes no outbox rows, so audit logs are legitimately empty immediately after `db:seed`.

## Method and hygiene

- Every check above was a real HTTP request to `http://localhost:4001/graphql` (cookie and `Authorization: Bearer`), plus `psql`/`information_schema` for outbox and DDL assertions. No source, test, config or doc file was edited; nothing was committed.
- The only file written in the repo is this log. Harness scripts and raw results live in `/tmp/opencode/lrole-{qa,post,extra}.mjs` and `/tmp/opencode/lrole-{results,post,extra}.json`.

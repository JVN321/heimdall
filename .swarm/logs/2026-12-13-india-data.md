# Lane log — U4 (India data: INR, Indian names, venues, demo accounts)

- Date: 2026-12-13 (IST)
- Plan: `docs/18-UI-IOS-INDIA-LEGACY-PLAN.md` §3/§4 → lane U4
- Worker: DeepSeek V4.1 Flash (implementation sub-agent). **No commits made.**
- Contract: every `amountCents` stays a numeric historical value and is now read as
  **paise** (`₹1 = 100`). No money values were multiplied; only currency/locale/display
  names changed. Points, tier credits, multipliers, caps and quote values are untouched.

## What changed

### `scripts/db/seed.ts`
- Group stays `Aurelia Resorts` (see notes).
- Properties now INR + `Asia/Kolkata`; slugs stay `marina-bay`, `riverbend`, `summit`:
  - `marina-bay` → **Palm Cove Goa** (32%, 3× boost)
  - `riverbend` → **Godavari Grand Hyderabad** (55%, 2× boost)
  - `summit` → **Himalayan Crest Manali** (78%, base rate)
- Guest identities (emails, passwords, cage IDs, points, tiers unchanged):
  - `guest@demo.resort` → **Aarav Sharma** (GOLD, 12,400)
  - `vip@demo.resort` → **Meera Iyer** (SILVER, 4,145)
  - Staff → **Palm Cove Front Desk**, **Godavari Front Desk**, **Himalayan Front Desk**
  - Property admins → **Palm Cove Property Admin**, **Godavari Property Admin**,
    **Himalayan Property Admin**
  - `admin@demo.resort` → **Group Admin** (unchanged)
- Venues (titles only; slugs and prices/capacity/remaining unchanged):
  **Sunset Ragas**, **Spice Route — Chef's Counter**, **Poolside Cabana**,
  **River Ragas Sessions**, **Tandoor House Supper Club**, **Sky Lounge**,
  **Starlight Terrace**.
- Perks: **Spa Day Pass**, **Dining Credit**, **Sunset Ragas Premium Pair**
  (point costs 5,000 / 3,000 / 8,000 unchanged).
- Outbox demo events updated to the new guest/staff/venue/property names.
- Header comments document the stable internal slugs and the paise contract.
- Seed banner now says `properties (INR)`.

### `apps/web-shell/src/lib/auth.ts`
- `demoAccounts` labels/details localised to the identities/properties above; emails
  and group ordering unchanged.

### `apps/web-shell/src/screens/shared.tsx`
- `pointsFormat` / `moneyFormat` / `ratioFormat` → `en-IN`.
- `moneyLabel` → `INR` (`Intl` currency, 0 fraction digits).
- `coinsPerDollarLabel` keeps its name and renders `N coins / ₹1`.

### MFE formatters
- `apps/mfe-loyalty/src/lib/format.ts` — `en-IN`; `formatMoney` renders paise as INR
  (`₹1,080`, `₹1,080.50`, `₹1,50,000`); `formatCoins` comment now `₹1`;
  `formatDateTime` → `en-IN`.
- `apps/mfe-shows/src/lib/format.ts` — `INR` whole rupees / two-digit paise,
  `en-IN` points and multipliers; `formatCoinsPerDollar` → `N coins / ₹1`.
- `apps/mfe-limits/src/lib/format.ts` — `formatCents` → INR (`₹500.00`, `₹185.50`);
  `centsToDollarInput` keeps its name for existing callers, comment says Rupees.
- `apps/mfe-loyalty/src/lib/format.test.ts` — added one `formatMoney` case asserting
  `₹`, Indian lakh grouping and paise. Points math tests untouched.

## Format evidence (tsx, en-IN)

```text
loyalty money 108000: ₹1,080
loyalty money 108050: ₹1,080.50
loyalty points 12400: 12,400
shows money 12000: ₹120 | 12050: ₹120.50
shows coins/rupee 3: 3 coins / ₹1 | 1.5: 1.5 coins / ₹1
limits cents 50000: ₹500.00 | 18550: ₹185.50
shared money 151000: ₹1,510
shared coins/₹1 1.5: 1.5 coins / ₹1
shared money 15000000: ₹1,50,000
```

## Re-seed

```text
$ pnpm db:reset
› dropping schemas
› applying migrations
› re-arming CDC publication
› cleared Mongo event log
✔ database reset and migrated

$ pnpm db:seed
✔ seeded 3 properties (INR), 9 accounts, 7 venues, 3 perks, 7 ledger rows, 6 reservations
```

## API check (GraphQL against the live bff-web on :4001, post-reseed)

Login:

```text
{"data": {"login": {"email": "guest@demo.resort", "displayName": "Aarav Sharma", "role": "GUEST"}}}
```

Wallet + properties:

```text
{"data": {"wallet": {"points": 12400, "tier": "GOLD", "tierCredits": 62000},
 "properties": [
  {"slug":"marina-bay","name":"Palm Cove Goa","timezone":"Asia/Kolkata","currency":"INR","occupancyPct":32,"effectiveCoinsPerDollar":3},
  {"slug":"riverbend","name":"Godavari Grand Hyderabad","timezone":"Asia/Kolkata","currency":"INR","occupancyPct":55,"effectiveCoinsPerDollar":1.5},
  {"slug":"summit","name":"Himalayan Crest Manali","timezone":"Asia/Kolkata","currency":"INR","occupancyPct":78,"effectiveCoinsPerDollar":1}]}}
```

Every demo identity resolved through the same mutation (emails/passwords unchanged):

```text
vip@demo.resort             → Meera Iyer (GUEST)
staff@demo.resort           → Palm Cove Front Desk (STAFF, marina-bay)
padmin@demo.resort          → Palm Cove Property Admin (PROPERTY_ADMIN, marina-bay)
staff.riverbend@demo.resort → Godavari Front Desk (STAFF, riverbend)
padmin.riverbend@demo.resort→ Godavari Property Admin (PROPERTY_ADMIN, riverbend)
staff.summit@demo.resort    → Himalayan Front Desk (STAFF, summit)
padmin.summit@demo.resort   → Himalayan Property Admin (PROPERTY_ADMIN, summit)
```

Venues and perks resolved through the same session:

```text
marina-bay: Spice Route — Chef's Counter (DINING, 22000), Sunset Ragas (SHOW, 12000), Poolside Cabana (CABANA, 35000)
riverbend:  Tandoor House Supper Club (DINING, 15000), River Ragas Sessions (SHOW, 8500)
summit:     Sky Lounge (TABLE, 10000), Starlight Terrace (CABANA, 18000)
perks:      Dining Credit 3000, Spa Day Pass 5000, Sunset Ragas Premium Pair 8000
```

Full-stack smoke (`pnpm smoke:api`): **11 passed, 0 failed**, including
`wallet 12,400 / GOLD` and `properties seeded (marina-bay 32%)`.

## Gates (exit 0)

```text
pnpm --filter @resort/web-shell typecheck    # tsc --noEmit, clean
pnpm --filter @resort/mfe-loyalty typecheck  # tsc --noEmit, clean
pnpm --filter @resort/mfe-shows typecheck    # tsc --noEmit, clean
pnpm --filter @resort/mfe-limits typecheck   # tsc --noEmit, clean

pnpm --filter @resort/web-shell test         # 1 file, 4 tests passed
pnpm --filter @resort/mfe-loyalty test       # 2 files, 12 tests passed
pnpm --filter @resort/mfe-shows test         # 1 file, 6 tests passed
pnpm --filter @resort/mfe-limits test        # 1 file, 6 tests passed

pnpm typecheck:scripts                       # seed.ts under tsconfig.scripts.json, clean
pnpm exec eslint <7 changed files>           # clean
```

Prettier check lists only pre-existing formatting drift in lines this lane did not touch
(`boostBands` array, `auth.ts` import/`changePassword`, `Kpi` div); untouched code was not
reformatted.

## Notes for the manager (out-of-lane leftovers, not touched)

- `apps/web-shell/src/lib/events.ts:167` still builds `` `${coins} coins / $1` `` for the
  live event ticker. Not in U4's file list — needs a one-line lane edit (`/ ₹1`).
- `apps/web-shell/src/lib/offlinePasses.test.ts` and
  `apps/mfe-shows/src/lib/passes.test.ts` use old US names as arbitrary fixtures; they
  assert parse/round-trip behaviour, not demo copy. Left unchanged (green).
- `Aurelia Resorts` remains the group name in the seed because
  `LoginScreen.tsx` / `bff-mobile` still hard-code that brand; renaming the group alone
  would make the group admin header disagree with the login chrome. Flag for U2 if the
  brand should change.
- `apps/bff-mobile/src/app.test.ts:118` still passes `currency: "USD"` in its own
  property fixture (test-only, not seed). `apps/bff-web/src/app.test.ts` comments still
  say `$1,000`/Marina Bay; both are outside U4 ownership.
- Running dev BFF shells on `:3000`/`:4001` are pre-U1 processes serving already-built
  assets; the reseed is what the live GraphQL queries above read. A stack restart /
  build is needed for the localized UI bundles.
- No files outside the U4 ownership list were edited (this log only).

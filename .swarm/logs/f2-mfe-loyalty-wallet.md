# Lane log — Packet F2 (`apps/mfe-loyalty`: wallet, perks, ledger, manage)

- Date: 2026-12-12 (IST)
- Plan: `.swarm/plans/r7-roles-grainient-shadcn.md` → Wave 3 F2
- Worker: DeepSeek V4.1 Flash Free (implementation sub-agent). No commits made.

## What changed

- `src/theme.ts` — slim facade over `@resort/ui` obsidian/orange tokens. Drops
  the bespoke glass card/input/badge CSS in favour of the shadcn primitives;
  keeps `rootStyle`, `fieldStyle`, `fieldErrorStyle`, semantic colour aliases.
  Every surface is `font-style: normal`.
- `src/lib/api.ts` —
  - `Property` now mirrors the BFF `Property` type: `timezone`, `currency`,
    `status`, `offerTitle`, `occupancyPct`, `baseCoinsPerDollar`,
    `boostMultiplier`, `effectiveCoinsPerDollar`.
  - `PROPERTIES_QUERY` selects the full earn ladder.
  - `setOccupancy` returns `PropertyOccupancy` (the mutation only echoes the
    profile).
  - New `deleteTeamMember(accountId)` + GraphQL mutation.
- `src/lib/format.ts` — `formatCoins` for earn rates (`2.5`, no trailing zeros),
  covered by two new `format.test.ts` cases.
- `src/components/WalletCard.tsx` — `ShadcnCard tone="orange"` hero: `GOLD`
  tier Badge, balance + `pts`, orange **`X coins / $1`** Badge from
  `effectiveCoinsPerDollar`, `×N` Badge when `boostMultiplier > 1`, quiet Badge
  for `offerTitle`, `Progress` tier bar with percentage Badge.
- `src/Widget.tsx` — production copy: removed the "How points work" tutorial
  sheet and wallet-version prose. Property list now always queried so the earn
  rate resolves even when the shell passes a `propertyId`. Admin-only Manage
  (GUEST/STAFF never see it). Sign-in, error and loading states moved to
  `ShadcnCard` + `Alert`/`Notice` + `ShadcnButton`.
- `src/components/PerksPanel.tsx` — tiles on `ShadcnCard`, cost on `Badge`
  (orange when affordable, quiet when short), `ShadcnButton` primary/secondary.
- `src/components/LedgerList.tsx` — `ShadcnCard` + `CardHeader`/`CardTitle`,
  `Badge` count/multiplier, `Separator`, quiet full-width "View all", `Sheet`
  full ledger.
- `src/components/ManageSheet.tsx` — `Tabs`/`TabsList`/`TabsTrigger`/
  `TabsContent` replace `Segmented`; a tab mounts only when active.
- `src/components/TeamSection.tsx` — `Input`/`Label`/`Select`/`Badge`/
  `ShadcnButton`; rows as flat `ShadcnCard`s with status Badge and inline
  edit/suspend forms. Adds `deleteTeamMember` with confirm step: hidden for
  self and `GROUP_ADMIN`, and for `PROPERTY_ADMIN` peers when the caller is a
  property admin (server parity).
- `src/components/VenuesSection.tsx` / `OccupancySection.tsx` — same primitive
  migration; occupancy gets an `Input` + band Badge + `Progress` + `Separator`,
  quote stats render as flat `ShadcnCard`s. Ladder line compressed; GAMING
  never-boosted Alert kept.
- `src/components/Notice.tsx` — rebuilt on shadcn `Alert`/`AlertDescription`
  with a semantic tint wash and icon per tone.

## Gates (run by the worker, exit 0)

```text
pnpm --filter @resort/mfe-loyalty typecheck   # tsc --noEmit
pnpm --filter @resort/mfe-loyalty lint        # eslint src (no warnings)
pnpm --filter @resort/mfe-loyalty test        # 2 files, 11 tests passed
pnpm --filter @resort/mfe-loyalty build       # tsc + rspack, compiled successfully
```

## Notes for the manager

- Running BFF on `:4001` is the pre-B2 process: a live `properties { ... }` probe
  still rejects the new fields. Restart `stack:up`/BFF before `smoke:ui` so the
  earn-rate badge can resolve.
- Earn rate is shown as `effectiveCoinsPerDollar` with a separate `×N` badge, so
  a boosted property reads `6 coins / $1` + `×3` rather than a multiplied label.
- No files outside `apps/mfe-loyalty/**` were touched (this log only).

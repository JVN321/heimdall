# Plan — play forecast + pass viewer (2026-12-13)

Two user-visible changes:

1. Play Limits gains a **Pace forecast**: at the last hour's recorded floor-spend rate, when the
   daily cap is reached, how many loyalty points that adds, which tier that lands on, and how many
   recent-rate visits remain to the next tier.
2. Bookings and Passes no longer print every QR. Each row gets **View pass**, which opens a
   centered pass dialog with the QR, the signed `hd1:` token and a **Copy** action.

## Lane ownership

| Lane | TOUCH | Agent |
| --- | --- | --- |
| S server | `packages/core/src/limits/forecast.ts` (new), `packages/core/src/index.ts`, `apps/bff-web/src/graphql/schema.ts`, `apps/bff-web/src/app.test.ts`, `packages/core/src/limits/forecast.test.ts` | forecast-server |
| U limits UI | `apps/mfe-limits/src/**` | forecast-ui |
| P passes UI | `apps/mfe-shows/src/components/OfflinePasses.tsx`, `ReservationsPanel.tsx`, `PassDetails.tsx` (new), `apps/mfe-shows/src/Widget.tsx`, `apps/mfe-shows/src/lib/passView.ts` (new), colocated tests | passes-ui |

Manager owns `scripts/smoke-features.mjs`, docs, gates, APK.

## Server contract (fixed)

`packages/core/src/limits/forecast.ts`:

```ts
export type PlayForecast = {
  spendRateCentsPerHour: number;   // sum of simulator DEBITs in the last 60 min
  rateWindowMinutes: number;       // 60
  spentTodayCents: number;
  dailyCapCents: number | null;
  remainingCents: number | null;
  minutesToCap: number | null;     // 0 when reached/locked; null without cap/rate
  projectedCapAt: Date | null;
  additionalPointsAtCap: number | null;
  projectedPoints: number | null;
  projectedTier: string | null;
  currentTier: string;             // classified from tier credits + group ladder
  nextTier: string | null;
  pointsToNextTier: number;        // 0 at the top
  averageVisitPoints: number;      // 0 when there is no history
  estimatedVisitsToNextTier: number | null;
};
export async function getPlayForecast(db: Db, accountId: string, now?: Date): Promise<PlayForecast>;
```

Rules:
- Rate only counts `wallet_cash_entries` with `entry_type = 'DEBIT'`, `ref_type = 'simulate_spend'`,
  `created_at >= now - 1 hour`; sum the paise. Bookings/top-ups/cage do not inflate the play rate.
- Points at cap use the GAMING rate: `1 point per whole ₹1` of remaining cap, i.e.
  `Math.max(0, Math.floor(remainingCents / 100))`; mirror
  `GAME_PLAY_POINTS_PER_100_CENTS = 1` rather than importing games (cycle).
- Projected tier = `tierForTierCredits(wallet.tierCredits + additionalPointsAtCap, ladder)`.
- Current tier is re-derived from `tierCredits`, not the stored label.
- Next rung = first configured threshold strictly above `tierCredits`.
- Average visit points = mean points per UTC day from the last 180 days of `loyalty_ledger`
  CREDIT rows, preferring `source = 'GAMING'`; fall back to all credits, else 0.
- `estimatedVisitsToNextTier = Math.ceil(pointsToNextTier / averageVisitPoints)` when both exist.
- No cap, no rate, or already reached/locked must return the null/0 shape above, never NaN.
- No schema migration.

GraphQL (`bff-web`):

```graphql
type PlayForecast {
  spendRateCentsPerHour: Int!
  rateWindowMinutes: Int!
  spentTodayCents: Int!
  dailyCapCents: Int
  remainingCents: Int
  minutesToCap: Int
  projectedCapAt: DateTime
  additionalPointsAtCap: Int
  projectedPoints: Int
  projectedTier: String
  currentTier: String!
  nextTier: String
  pointsToNextTier: Int!
  averageVisitPoints: Int!
  estimatedVisitsToNextTier: Int
}

playForecast: PlayForecast!   # requireAccount
```

## Limits UI (mfe-limits)

- `lib/forecast.ts`: `Forecast` type, `parseForecast`, `fetchPlayForecast`, `forecastQueryKey`
  under the existing `["limits", accountId]` prefix so spend/save invalidation also refreshes it.
- `components/ForecastCard.tsx`: flat card titled **Pace forecast**, eyebrow **Predictive**.
  - Rate + cap: "At your current pace (₹312 spent · ₹41/hour) you'll reach your ₹500 daily limit
    around 21:40 — about 2h 10m from now."
  - Points: "Estimated loyalty points by then: **+188** (≈ **12,588** total) · **Gold**."
  - Next tier: "You need **13,000** more points for **Platinum**. At your recent play rate that is
    roughly **2 visits**."
  - No rate: "Record a floor spend to see your pace."
  - No cap: "Set a daily cap to forecast when you'd reach it."
  - Locked/reached: "Your daily limit is reached. Staff can unlock the account."
  - Hint: "Estimates use recorded spend from the last hour and your recent earning history."
  - Must wrap at 390px, no horizontal overflow; format money/points en-IN; clock local HH:MM,
    duration `2h 10m` (omit zero minutes).
- Widget: fetch forecast when limits load, render above `SpendMeter`, and refetch after a spend or
  cap save. A failed forecast query degrades to the hint copy, never blocks limits.

## Passes UI (mfe-shows)

- New `lib/passView.ts`: `PassViewData` + `passTokenLabel` (token, else reservation id) and
  `copyPassToken` (clipboard, hidden-textarea fallback, returns boolean).
- New `components/PassDetails.tsx`: `PassMatrix` + full token in a wrapped monospace block +
  **Copy token** with "Copied" state + expiry/status. May be mounted only inside a `Dialog`.
- `ReservationsPanel`: each non-cancelled booking gets **View pass**; it opens a centered `Dialog`
  with `PassDetails` built from `reservation.id`, `titleFor(reservation)`, `passToken`,
  `passExpiresAt`. Cancelled bookings have no pass button.
- `OfflinePasses`: remove always-on QR rendering (and compact thumbnails). Cards list title,
  property, status, saved time, **View pass**, **Remove**. `View pass` opens the same dialog;
  the QR and token exist only while the dialog is open. Keep the expired-preview affordance for
  passes with `expiredPassToken` inside the dialog (toggle live/expired).
- Both surfaces work at 390px and desktop; dialogs are centered, never bottom-docked.

## Acceptance

- Core + BFF tests for the forecast shape, rate window, cap projection, tier projection, visits,
  no-cap/no-rate/locked/NaN guards, auth.
- UI lanes: package typecheck/lint/test; forecast card fits 390; pass token copies.
- `pnpm smoke:features` extended with a forecast assertion after a spend.
- No commits by agents; no stack/DB commands.
